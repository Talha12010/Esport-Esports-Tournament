<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\DisputeResource;
use App\Http\Resources\MatchResource;
use App\Http\Resources\MatchResultResource;
use App\Models\GameMatch;
use App\Models\MatchEvidence;
use App\Models\MatchResult;
use App\Models\TournamentParticipant;
use App\Models\User;
use App\Services\MatchService;
use App\Services\MediaService;
use App\Services\ResultService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class MatchController extends Controller
{
    public function __construct(
        private readonly MatchService $matches,
        private readonly ResultService $results,
        private readonly MediaService $media,
    ) {
    }

    public function index(Request $request)
    {
        $query = GameMatch::query()
            ->with([
                'tournament.game',
                'participants.tournamentParticipant.team',
                'participants.tournamentParticipant.user',
                'latestResult',
                'referee',
            ])
            ->whereHas('tournament', fn ($builder) => $builder->whereNotIn('status', ['draft', 'private']));

        if ($request->filled('tournament')) {
            $tournament = $request->input('tournament');
            $query->whereHas('tournament', fn ($builder) => is_numeric($tournament)
                ? $builder->where('id', (int) $tournament)
                : $builder->where('slug', $tournament));
        }

        if ($request->filled('game')) {
            $game = $request->input('game');
            $query->whereHas('tournament.game', fn ($builder) => is_numeric($game)
                ? $builder->where('id', (int) $game)
                : $builder->where('slug', $game));
        }

        if ($request->filled('status')) {
            $statuses = explode(',', $request->string('status')->toString());
            $query->whereIn('status', array_filter($statuses));
        }

        if ($request->filled('team')) {
            $teamId = (int) $request->input('team');
            $query->whereHas('participants.tournamentParticipant', fn ($builder) => $builder->where('team_id', $teamId));
        }

        if ($request->filled('date')) {
            $query->whereDate('scheduled_at', $request->date('date'));
        }

        if ($request->boolean('live')) {
            $query->where('status', 'live');
        }

        if ($request->boolean('upcoming')) {
            $query->whereIn('status', ['scheduled', 'ready'])->where('scheduled_at', '>=', now());
        }

        return MatchResource::collection(
            $query->orderByDesc('scheduled_at')->paginate(30)->withQueryString()
        );
    }

    public function live()
    {
        $matches = GameMatch::with([
            'tournament.game',
            'participants.tournamentParticipant.team',
            'participants.tournamentParticipant.user',
            'latestResult',
        ])
            ->where('status', 'live')
            ->latest('started_at')
            ->get();

        return $this->ok(MatchResource::collection($matches));
    }

    public function myMatches(Request $request)
    {
        $user = $request->user();

        $participantIds = TournamentParticipant::where('user_id', $user->id)
            ->orWhereHas('team.activeMembers', fn ($query) => $query->where('user_id', $user->id))
            ->pluck('id');

        $matches = GameMatch::with([
            'tournament.game',
            'participants.tournamentParticipant.team',
            'participants.tournamentParticipant.user',
            'latestResult',
            'referee',
        ])
            ->where(fn ($query) => $query
                ->whereHas('participants', fn ($participants) => $participants
                    ->whereIn('tournament_participant_id', $participantIds))
                ->orWhere('referee_id', $user->id)
                ->orWhereHas('referees', fn ($referees) => $referees->where('user_id', $user->id)))
            ->when($request->filled('status'), fn ($query) => $query->where('status', $request->string('status')))
            ->orderByRaw("CASE WHEN status = 'live' THEN 0 WHEN status IN ('scheduled','ready') THEN 1 ELSE 2 END")
            ->orderBy('scheduled_at')
            ->paginate(30);

        return MatchResource::collection($matches);
    }

    public function show(GameMatch $match)
    {
        if (! $this->canViewTournament($match->tournament)) {
            abort(404);
        }

        $match->load([
            'tournament.game',
            'tournament.organizer',
            'participants.tournamentParticipant.team',
            'participants.tournamentParticipant.user.profile',
            'participants.scores',
            'rounds',
            'scores',
            'latestResult.submitter',
            'latestResult.winner',
            'results',
            'referee',
            'referees.user',
            'winner',
            'messages.user',
            'events',
        ]);

        return $this->ok(new MatchResource($match));
    }

    public function update(Request $request, GameMatch $match)
    {
        $data = $request->validate([
            'scheduled_at' => ['nullable', 'date'],
            'timezone' => ['nullable', 'timezone'],
            'location' => ['nullable', 'string', 'max:255'],
            'format' => ['nullable', 'string', 'max:10'],
            'best_of' => ['nullable', 'integer', 'min:1', 'max:15'],
            'status' => ['nullable', Rule::in(['scheduled', 'ready', 'live', 'postponed'])],
            'referee_id' => ['nullable', 'exists:users,id'],
        ]);

        $updated = $this->matches->update($match, $request->user(), $data);

        if (! empty($data['referee_id'])) {
            $referee = User::findOrFail($data['referee_id']);
            $updated = $this->matches->assignReferee($updated, $request->user(), $referee);
        }

        return $this->ok(new MatchResource($updated->load('participants.tournamentParticipant.team', 'referee')), 'Match updated.');
    }

    public function reschedule(Request $request, GameMatch $match)
    {
        $data = $request->validate([
            'scheduled_at' => ['required', 'date'],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $updated = $this->matches->reschedule($match, $request->user(), $data['scheduled_at'], $data['reason'] ?? null);

        return $this->ok(new MatchResource($updated), 'Match rescheduled.');
    }

    public function assignReferee(Request $request, GameMatch $match)
    {
        $data = $request->validate(['referee_id' => ['required', 'exists:users,id']]);

        $updated = $this->matches->assignReferee($match, $request->user(), User::findOrFail($data['referee_id']));

        return $this->ok(new MatchResource($updated->load('referee')), 'Referee assigned.');
    }

    public function publishRoom(Request $request, GameMatch $match)
    {
        $data = $request->validate(['room_credentials' => ['required', 'string', 'max:2000']]);

        $updated = $this->matches->publishRoom($match, $request->user(), $data['room_credentials']);

        return $this->ok(new MatchResource($updated), 'Room credentials published.');
    }

    public function start(GameMatch $match)
    {
        $updated = $this->matches->start($match, request()->user());

        return $this->ok(new MatchResource($updated), 'Match started.');
    }

    public function cancel(Request $request, GameMatch $match)
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:1000']]);

        $updated = $this->matches->cancel($match, $request->user(), $data['reason']);

        return $this->ok(new MatchResource($updated), 'Match cancelled.');
    }

    public function submitResult(Request $request, GameMatch $match)
    {
        $data = $request->validate([
            'participants' => ['required', 'array', 'min:1'],
            'participants.*.participant_id' => ['required', 'integer'],
            'participants.*.score' => ['nullable', 'integer'],
            'participants.*.placement' => ['nullable', 'integer', 'min:1'],
            'participants.*.eliminations' => ['nullable', 'integer', 'min:0'],
            'participants.*.metadata' => ['nullable', 'array'],
            'rounds' => ['nullable', 'array'],
            'winner_participant_id' => ['nullable', 'integer'],
            'is_draw' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $result = $this->results->submit($match, $request->user(), $data);

        return $this->ok(new MatchResultResource($result->load('submitter')), 'Result submitted.', 201);
    }

    public function acceptResult(MatchResult $result)
    {
        $updated = $this->results->accept($result, request()->user());

        return $this->ok(new MatchResultResource($updated), 'Result accepted.');
    }

    public function verifyResult(MatchResult $result)
    {
        $updated = $this->results->verify($result, request()->user(), request('notes'));

        return $this->ok(new MatchResultResource($updated), 'Result verified.');
    }

    public function rejectResult(Request $request, MatchResult $result)
    {
        $data = $request->validate(['notes' => ['required', 'string', 'max:2000']]);

        $updated = $this->results->reject($result, $request->user(), $data['notes']);

        return $this->ok(new MatchResultResource($updated), 'Result rejected.');
    }

    public function reopenResult(Request $request, MatchResult $result)
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:1000']]);

        $updated = $this->results->reopen($result, $request->user(), $data['reason']);

        return $this->ok(new MatchResultResource($updated), 'Result reopened.');
    }

    public function disputeResult(Request $request, MatchResult $result)
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'max:2000'],
            'category' => ['nullable', 'string', 'max:40'],
        ]);

        $dispute = $this->results->dispute($result, $request->user(), $data['reason'], $data['category'] ?? 'match_result');

        return $this->ok(new DisputeResource($dispute->load(['raiser', 'match', 'tournament'])), 'Dispute filed.', 201);
    }

    public function recordForfeit(Request $request, GameMatch $match)
    {
        $data = $request->validate([
            'winner_participant_id' => ['required', 'integer'],
            'reason' => ['required', 'string', 'max:1000'],
        ]);

        $updated = $this->results->recordForfeit(
            $match,
            $request->user(),
            (int) $data['winner_participant_id'],
            $data['reason']
        );

        return $this->ok(new MatchResource($updated), 'Forfeit recorded.');
    }

    public function messages(GameMatch $match)
    {
        abort_unless($match->isParticipant(request()->user()->id) || request()->user()->isAdministrator()
            || request()->user()->isReferee() || $match->tournament->organizer_id === request()->user()->id, 403);

        return $this->ok($match->messages()->with('user.profile')->get());
    }

    public function postMessage(Request $request, GameMatch $match)
    {
        $data = $request->validate([
            'body' => ['required', 'string', 'max:2000'],
            'announcement' => ['nullable', 'boolean'],
        ]);

        $message = $this->matches->postMessage(
            $match,
            $request->user(),
            $data['body'],
            (bool) ($data['announcement'] ?? false)
        );

        return $this->ok($message, 'Message posted.', 201);
    }

    public function uploadEvidence(Request $request, GameMatch $match)
    {
        $user = $request->user();

        abort_unless($match->isParticipant($user->id)
            || $user->isAdministrator()
            || $user->isReferee()
            || $match->tournament->organizer_id === $user->id, 403);

        $request->validate([
            'file' => ['required', 'file', 'max:10240'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $evidence = $this->media->storeMatchEvidence($match, $user, $request->file('file'), $request->input('notes'));

        return $this->ok([
            'evidence' => $evidence,
            'download_url' => $this->media->evidenceSignedUrl($evidence),
        ], 'Evidence uploaded.', 201);
    }

    public function evidence(GameMatch $match)
    {
        abort_unless($match->isParticipant(request()->user()->id) || request()->user()->isAdministrator()
            || request()->user()->isReferee() || $match->tournament->organizer_id === request()->user()->id, 403);

        $evidence = $match->evidence()->with('uploader')->get()->map(fn (MatchEvidence $file) => [
            ...$file->toArray(),
            'download_url' => $this->media->evidenceSignedUrl($file),
        ]);

        return $this->ok($evidence);
    }
}

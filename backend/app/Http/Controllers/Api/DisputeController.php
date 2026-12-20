<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\DisputeResource;
use App\Models\Dispute;
use App\Models\DisputeEvidence;
use App\Models\MatchResult;
use App\Models\User;
use App\Services\DisputeService;
use App\Services\MediaService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class DisputeController extends Controller
{
    public function __construct(
        private readonly DisputeService $disputes,
        private readonly MediaService $media,
    ) {
    }

    public function index(Request $request)
    {
        $user = $request->user();

        $query = Dispute::query()
            ->with(['tournament.game', 'match', 'raiser.profile', 'against', 'assignee']);

        if (! $user->isAdministrator()) {
            $query->where(fn ($builder) => $builder
                ->where('raised_by', $user->id)
                ->orWhere('against_id', $user->id)
                ->orWhere('assigned_to', $user->id)
                ->orWhereHas('tournament', fn ($tournament) => $tournament->where('organizer_id', $user->id))
                ->orWhereHas('match', fn ($match) => $match->where('referee_id', $user->id)));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        if ($request->filled('tournament_id')) {
            $query->where('tournament_id', (int) $request->input('tournament_id'));
        }

        if ($request->filled('match_id')) {
            $query->where('match_id', (int) $request->input('match_id'));
        }

        return DisputeResource::collection($query->latest()->paginate(25)->withQueryString());
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'match_id' => ['nullable', 'exists:matches,id'],
            'tournament_id' => ['nullable', 'exists:tournaments,id'],
            'against_id' => ['nullable', 'exists:users,id'],
            'category' => ['required', 'string', 'max:40'],
            'title' => ['required', 'string', 'max:160'],
            'description' => ['required', 'string', 'max:5000'],
        ]);

        $dispute = $this->disputes->create($request->user(), $data);

        return $this->ok(new DisputeResource($dispute), 'Dispute submitted.', 201);
    }

    public function show(Request $request, Dispute $dispute)
    {
        $this->disputes->assertCanView($dispute, $request->user());

        $dispute->load([
            'tournament.game',
            'match.participants.tournamentParticipant.team',
            'match.participants.tournamentParticipant.user',
            'raiser.profile',
            'against',
            'assignee',
            'messages.user.profile',
            'evidence.uploader',
        ]);

        return $this->ok(new DisputeResource($dispute));
    }

    public function message(Request $request, Dispute $dispute)
    {
        $data = $request->validate([
            'body' => ['required', 'string', 'max:5000'],
            'internal' => ['nullable', 'boolean'],
        ]);

        $message = $this->disputes->addMessage(
            $dispute,
            $request->user(),
            $data['body'],
            (bool) ($data['internal'] ?? false)
        );

        return $this->ok($message, 'Message posted.', 201);
    }

    public function assign(Request $request, Dispute $dispute)
    {
        $data = $request->validate(['referee_id' => ['required', 'exists:users,id']]);

        $updated = $this->disputes->assign($dispute, $request->user(), User::findOrFail($data['referee_id']));

        return $this->ok(new DisputeResource($updated), 'Dispute assigned.');
    }

    public function status(Request $request, Dispute $dispute)
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(['under_review', 'waiting_for_evidence', 'escalated'])],
        ]);

        $updated = $this->disputes->updateStatus($dispute, $request->user(), $data['status']);

        return $this->ok(new DisputeResource($updated), 'Dispute status updated.');
    }

    public function resolve(Request $request, Dispute $dispute)
    {
        $data = $request->validate([
            'decision' => ['required', 'string', 'max:30'],
            'notes' => ['required', 'string', 'max:5000'],
        ]);

        $updated = $this->disputes->resolve($dispute, $request->user(), $data['decision'], $data['notes']);

        return $this->ok(new DisputeResource($updated), 'Dispute resolved.');
    }

    public function escalate(Request $request, Dispute $dispute)
    {
        $data = $request->validate(['reason' => ['nullable', 'string', 'max:1000']]);

        $updated = $this->disputes->escalate($dispute, $request->user(), $data['reason'] ?? '');

        return $this->ok(new DisputeResource($updated), 'Dispute escalated.');
    }

    public function uploadEvidence(Request $request, Dispute $dispute)
    {
        $this->disputes->assertCanView($dispute, $request->user());

        $request->validate([
            'file' => ['required', 'file', 'max:10240'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $evidence = $this->media->storeDisputeEvidence($dispute, $request->user(), $request->file('file'), $request->input('notes'));

        return $this->ok([
            'evidence' => $evidence,
            'download_url' => $this->media->evidenceSignedUrl($evidence),
        ], 'Evidence uploaded.', 201);
    }

    public function evidence(Dispute $dispute)
    {
        $this->disputes->assertCanView($dispute, request()->user());

        $files = $dispute->evidence()->with('uploader')->get()->map(fn (DisputeEvidence $evidence) => [
            ...$evidence->toArray(),
            'download_url' => $this->media->evidenceSignedUrl($evidence),
        ]);

        return $this->ok($files);
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Enums\RegistrationStatus;
use App\Enums\TournamentFormat;
use App\Enums\TournamentStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\BracketResource;
use App\Http\Resources\MatchResource;
use App\Http\Resources\TournamentParticipantResource;
use App\Http\Resources\TournamentRegistrationResource;
use App\Http\Resources\TournamentResource;
use App\Models\Bracket;
use App\Models\Team;
use App\Models\Tournament;
use App\Models\TournamentAnnouncement;
use App\Models\TournamentRegistration;
use App\Models\User;
use App\Services\BracketService;
use App\Services\NotificationService;
use App\Services\RegistrationService;
use App\Services\TournamentService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TournamentController extends Controller
{
    public function __construct(
        private readonly TournamentService $tournaments,
        private readonly RegistrationService $registrations,
        private readonly BracketService $brackets,
    ) {}

    public function index(Request $request)
    {
        $user = $request->user();
        $query = Tournament::query()
            ->with(['game', 'organizer'])
            ->withCount(['participants', 'registrations', 'matches']);

        if ($user?->isOrganizer() && $request->boolean('mine')) {
            $query->where('organizer_id', $user->id);
        } else {
            $query->whereNotIn('status', [TournamentStatus::Draft->value, TournamentStatus::Private->value]);
        }

        if ($request->filled('game')) {
            $game = $request->input('game');
            $query->whereHas('game', fn ($builder) => is_numeric($game)
                ? $builder->where('id', (int) $game)
                : $builder->where('slug', $game));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status')->toString());
        }

        if ($request->filled('format')) {
            $query->where('format', $request->string('format')->toString());
        }

        if ($request->filled('region')) {
            $query->where('region', $request->string('region')->toString());
        }

        if ($request->filled('platform')) {
            $query->where('platform', $request->string('platform')->toString());
        }

        if ($search = $request->string('q')->toString()) {
            $query->where(fn ($builder) => $builder
                ->where('title', 'like', "%{$search}%")
                ->orWhere('description', 'like', "%{$search}%"));
        }

        if ($request->boolean('featured')) {
            $query->where('is_featured', true);
        }

        if ($request->boolean('registration_open')) {
            $query->where('status', TournamentStatus::RegistrationOpen->value);
        }

        return TournamentResource::collection(
            $query->orderByDesc('is_featured')->orderByDesc('starts_at')->paginate(18)->withQueryString()
        );
    }

    public function show(Request $request, string $tournament)
    {
        $model = $this->resolveTournament($tournament);

        if (! $this->canViewTournament($model)) {
            abort(404);
        }

        $model->load([
            'game',
            'organizer',
            'rules',
            'prizeDistributions',
            'announcements.author',
            'streams',
            'sponsors.sponsor',
            'participants.team',
            'participants.user.profile',
            'stages',
            'groups',
        ]);

        $canManage = $this->canManageTournament($model);
        $myRegistration = null;

        if ($request->user()) {
            $user = $request->user();

            $myRegistration = $model->registrations()
                ->with(['team', 'user', 'entryFeePayment'])
                ->where(fn ($query) => $query
                    ->where('registered_by', $user->id)
                    ->orWhere('user_id', $user->id)
                    ->orWhereHas('team', fn ($team) => $team->where('owner_id', $user->id)->orWhere('captain_id', $user->id)))
                ->latest()
                ->first();
        }

        $standings = $model->standings()
            ->with(['participant.team', 'participant.user', 'group'])
            ->orderBy('placement')
            ->orderByDesc('points')
            ->get();

        return $this->ok([
            'tournament' => new TournamentResource($model),
            'can_manage' => $canManage,
            'my_registration' => $myRegistration ? new TournamentRegistrationResource($myRegistration) : null,
            'standings' => $standings,
        ]);
    }

    public function store(Request $request)
    {
        $this->requireOrganizer();
        $data = $this->validated($request);

        $tournament = $this->tournaments->create($request->user(), $data);

        return $this->ok(new TournamentResource($tournament), 'Tournament created.', 201);
    }

    public function update(Request $request, Tournament $tournament)
    {
        $this->assertCanManageTournament($tournament);
        $data = $this->validated($request, $tournament);

        $updated = $this->tournaments->update($tournament, $data);

        return $this->ok(new TournamentResource($updated->load('game', 'organizer')), 'Tournament updated.');
    }

    public function destroy(Tournament $tournament)
    {
        $this->assertCanManageTournament($tournament);

        if ($tournament->matches()->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'Tournaments with generated matches cannot be deleted. Cancel the tournament instead.',
            ], 422);
        }

        $tournament->delete();

        return $this->ok(null, 'Tournament deleted.');
    }

    public function publish(Request $request, Tournament $tournament)
    {
        $this->assertCanManageTournament($tournament);

        $data = $request->validate([
            'status' => ['required', Rule::in(['published', 'registration_open', 'private'])],
        ]);

        $updated = $this->tournaments->publish($tournament, $data['status']);

        return $this->ok(new TournamentResource($updated), 'Tournament publication updated.');
    }

    public function register(Request $request, Tournament $tournament)
    {
        $data = $request->validate([
            'team_id' => ['nullable', 'exists:teams,id'],
            'roster' => ['nullable', 'array'],
            'roster.*' => ['integer', 'exists:users,id'],
            'game_profile' => ['nullable', 'array'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'payment_gateway' => ['nullable', 'string', 'max:30'],
        ]);

        $registration = $this->registrations->register($tournament, $request->user(), $data);

        return $this->ok(
            new TournamentRegistrationResource($registration->load(['tournament', 'team', 'entryFeePayment'])),
            'Registration submitted.',
            201
        );
    }

    public function myRegistrations(Request $request)
    {
        $user = $request->user();

        $registrations = TournamentRegistration::with(['tournament.game', 'team', 'entryFeePayment'])
            ->where(fn ($query) => $query
                ->where('registered_by', $user->id)
                ->orWhere('user_id', $user->id)
                ->orWhereHas('team', fn ($team) => $team->where('owner_id', $user->id)->orWhere('captain_id', $user->id)))
            ->latest()
            ->paginate(20);

        return TournamentRegistrationResource::collection($registrations);
    }

    public function registrations(Request $request, Tournament $tournament)
    {
        $this->assertCanManageTournament($tournament);

        $registrations = $tournament->registrations()
            ->with(['user.profile', 'team', 'registeredBy', 'entryFeePayment'])
            ->when($request->filled('status'), fn ($query) => $query->where('status', $request->string('status')))
            ->when($request->filled('payment_status'), fn ($query) => $query->where('payment_status', $request->string('payment_status')))
            ->latest()
            ->paginate(50);

        return TournamentRegistrationResource::collection($registrations);
    }

    public function exportParticipants(Request $request, Tournament $tournament)
    {
        $this->assertCanManageTournament($tournament);

        $registrations = $tournament->registrations()
            ->with(['user', 'team'])
            ->when($request->filled('status'), fn ($query) => $query->where('status', $request->string('status')))
            ->orderBy('id')
            ->get();

        $rows = $registrations->map(fn (TournamentRegistration $registration) => [
            $registration->id,
            $registration->team_id ? 'team' : 'player',
            $registration->team?->name ?? $registration->user?->name,
            $registration->user?->email,
            $registration->team?->country ?? $registration->user?->profile?->country,
            $registration->status,
            $registration->payment_status,
            $registration->seed,
            $registration->created_at?->toDateTimeString(),
        ])->all();

        return $this->csvDownload(
            'tournament-'.$tournament->id.'-participants.csv',
            ['ID', 'Entry type', 'Name', 'Email', 'Country', 'Status', 'Payment status', 'Seed', 'Registered at'],
            $rows,
        );
    }

    public function approveRegistration(Request $request, TournamentRegistration $registration)
    {
        $this->assertCanManageTournament($registration->tournament);

        $updated = $this->registrations->approve($registration, $request->user());

        return $this->ok(new TournamentRegistrationResource($updated->load(['user', 'team'])), 'Registration approved.');
    }

    public function rejectRegistration(Request $request, TournamentRegistration $registration)
    {
        $this->assertCanManageTournament($registration->tournament);
        $data = $request->validate(['reason' => ['nullable', 'string', 'max:1000']]);

        $updated = $this->registrations->reject($registration, $request->user(), $data['reason'] ?? null);

        return $this->ok(new TournamentRegistrationResource($updated), 'Registration rejected.');
    }

    public function requestCorrection(Request $request, TournamentRegistration $registration)
    {
        $this->assertCanManageTournament($registration->tournament);
        $data = $request->validate(['message' => ['required', 'string', 'max:1000']]);

        $updated = $this->registrations->requestCorrection($registration, $request->user(), $data['message']);

        return $this->ok(new TournamentRegistrationResource($updated), 'Correction requested.');
    }

    public function withdrawRegistration(Request $request, TournamentRegistration $registration)
    {
        $user = $request->user();
        $canWithdraw = $user->isAdministrator()
            || $this->canManageTournament($registration->tournament)
            || $registration->registered_by === $user->id
            || $registration->user_id === $user->id
            || ($registration->team_id && Team::find($registration->team_id)?->canManage($user->id));

        abort_unless($canWithdraw, 403, 'You are not authorized to withdraw this registration.');

        $updated = $this->registrations->withdraw($registration, $user);

        return $this->ok(new TournamentRegistrationResource($updated), 'Registration withdrawn.');
    }

    public function lockRegistration(Tournament $tournament)
    {
        $this->assertCanManageTournament($tournament);

        $this->registrations->lockRegistration($tournament);

        return $this->ok(null, 'Registration closed.');
    }

    public function setSeed(Request $request, TournamentRegistration $registration)
    {
        $this->assertCanManageTournament($registration->tournament);
        $data = $request->validate(['seed' => ['required', 'integer', 'min:1']]);

        $this->registrations->setSeed($registration, (int) $data['seed']);

        return $this->ok(new TournamentRegistrationResource($registration->fresh()), 'Seed updated.');
    }

    public function participants(Tournament $tournament)
    {
        $participants = $tournament->participants()
            ->with(['team', 'user.profile', 'registration'])
            ->orderBy('seed')
            ->get();

        return $this->ok(TournamentParticipantResource::collection($participants));
    }

    public function standings(Tournament $tournament)
    {
        $standings = $tournament->standings()
            ->with(['participant.team', 'participant.user.profile', 'group', 'stage'])
            ->when(request()->filled('stage_id'), fn ($query) => $query->where('stage_id', (int) request()->input('stage_id')))
            ->when(request()->filled('group_id'), fn ($query) => $query->where('group_id', (int) request()->input('group_id')))
            ->orderBy('placement')
            ->orderByDesc('points')
            ->get();

        return $this->ok($standings);
    }

    public function bracket(Request $request, Tournament $tournament)
    {
        $brackets = $tournament->brackets()
            ->when($request->filled('stage_id'), fn ($query) => $query->where('stage_id', (int) $request->input('stage_id')))
            ->with([
                'nodes.match.participants.tournamentParticipant.team',
                'nodes.match.participants.tournamentParticipant.user',
                'stage',
            ])
            ->orderBy('id')
            ->get();

        return $this->ok(BracketResource::collection($brackets));
    }

    public function generateBracket(Request $request, Tournament $tournament)
    {
        $this->assertCanManageTournament($tournament);

        $data = $request->validate([
            'stage_id' => ['nullable', 'exists:tournament_stages,id'],
            'settings' => ['nullable', 'array'],
            'force' => ['nullable', 'boolean'],
        ]);

        $result = $this->brackets->generateForTournament(
            $tournament,
            $data['stage_id'] ?? null,
            $data['settings'] ?? [],
            (bool) ($data['force'] ?? false)
        );

        return $this->ok($this->bracketPayload($result), 'Bracket generated.', 201);
    }

    public function nextSwissRound(Request $request, Tournament $tournament)
    {
        $this->assertCanManageTournament($tournament);
        $data = $request->validate([
            'stage_id' => ['nullable', 'exists:tournament_stages,id'],
            'settings' => ['nullable', 'array'],
        ]);

        $matches = $this->brackets->generateNextSwissRound(
            $tournament,
            $data['stage_id'] ?? null,
            $data['settings'] ?? []
        );

        return $this->ok(['matches_created' => $matches], 'Swiss round generated.', 201);
    }

    public function groupPlayoffs(Request $request, Tournament $tournament)
    {
        $this->assertCanManageTournament($tournament);
        $data = $request->validate([
            'stage_id' => ['nullable', 'exists:tournament_stages,id'],
            'settings' => ['nullable', 'array'],
        ]);

        $bracket = $this->brackets->generateGroupPlayoffs(
            $tournament,
            $data['stage_id'] ?? null,
            $data['settings'] ?? []
        );

        return $this->ok($this->bracketPayload($bracket), 'Group playoffs generated.', 201);
    }

    public function deleteBracket(Bracket $bracket)
    {
        $this->assertCanManageTournament($bracket->tournament);

        $this->brackets->deleteBracket($bracket);

        return $this->ok(null, 'Bracket deleted.');
    }

    public function announcements(Request $request, Tournament $tournament)
    {
        if (! $this->canViewTournament($tournament)) {
            abort(404);
        }

        return $this->ok(
            $tournament->announcements()->with('author')->latest()->paginate(20)
        );
    }

    public function postAnnouncement(Request $request, Tournament $tournament)
    {
        $this->assertCanManageTournament($tournament);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'body' => ['required', 'string', 'max:5000'],
            'is_pinned' => ['nullable', 'boolean'],
            'notify' => ['nullable', 'boolean'],
        ]);

        $announcement = DB::transaction(function () use ($tournament, $request, $data) {
            $announcement = TournamentAnnouncement::create([
                'tournament_id' => $tournament->id,
                'user_id' => $request->user()->id,
                'title' => $data['title'],
                'body' => $data['body'],
                'is_pinned' => (bool) ($data['is_pinned'] ?? false),
            ]);

            if ($data['notify'] ?? true) {
                $userIds = $tournament->registrations()
                    ->whereIn('status', [RegistrationStatus::Approved->value, RegistrationStatus::Pending->value])
                    ->get()
                    ->flatMap(function (TournamentRegistration $registration) {
                        if ($registration->team_id) {
                            return Team::find($registration->team_id)?->activeMembers()->pluck('user_id') ?? collect();
                        }

                        return collect([$registration->user_id, $registration->registered_by])->filter();
                    })
                    ->unique()
                    ->values();

                $users = User::whereIn('id', $userIds)->get();

                NotificationService::notifyMany(
                    $users,
                    'tournament.announcement',
                    $tournament->title.': '.$data['title'],
                    $data['body'],
                    ['tournament_id' => $tournament->id, 'announcement_id' => $announcement->id],
                    '/tournaments/'.$tournament->slug
                );
            }

            return $announcement;
        });

        return $this->ok($announcement->load('author'), 'Announcement published.', 201);
    }

    public function matches(Request $request, Tournament $tournament)
    {
        $matches = $tournament->matches()
            ->with([
                'participants.tournamentParticipant.team',
                'participants.tournamentParticipant.user',
                'latestResult',
                'referee',
            ])
            ->when($request->filled('status'), fn ($query) => $query->where('status', $request->string('status')))
            ->when($request->filled('round'), fn ($query) => $query->where('round', (int) $request->input('round')))
            ->orderBy('round')
            ->orderBy('position')
            ->paginate(50);

        return MatchResource::collection($matches);
    }

    public function analytics(Tournament $tournament)
    {
        $this->assertCanManageTournament($tournament);

        $registrations = $tournament->registrations();
        $entryRevenue = (float) $tournament->registrations()->where('payment_status', 'paid')->count() * (float) $tournament->entry_fee;

        return $this->ok([
            'registrations_total' => (clone $registrations)->count(),
            'registrations_pending' => (clone $registrations)->where('status', RegistrationStatus::Pending->value)->count(),
            'registrations_approved' => (clone $registrations)->where('status', RegistrationStatus::Approved->value)->count(),
            'registrations_waitlisted' => (clone $registrations)->where('status', RegistrationStatus::Waitlisted->value)->count(),
            'participants' => $tournament->participants()->where('status', 'active')->count(),
            'matches_total' => $tournament->matches()->count(),
            'matches_completed' => $tournament->matches()->where('status', 'completed')->count(),
            'matches_live' => $tournament->matches()->where('status', 'live')->count(),
            'disputes_open' => $tournament->disputes()->whereNotIn('status', ['resolved', 'rejected'])->count(),
            'entry_revenue' => $entryRevenue,
            'prize_pool' => (float) $tournament->prize_pool,
            'capacity' => $tournament->max_participants,
            'fill_rate' => $tournament->max_participants > 0
                ? round($tournament->participants()->where('status', 'active')->count() / $tournament->max_participants * 100, 2)
                : 0,
            'registrations_by_status' => (clone $registrations)
                ->select('status', DB::raw('count(*) as count'))
                ->groupBy('status')
                ->pluck('count', 'status'),
        ]);
    }

    private function bracketPayload(mixed $result): mixed
    {
        if ($result instanceof Bracket) {
            return new BracketResource($result->load([
                'nodes.match.participants.tournamentParticipant.team',
                'nodes.match.participants.tournamentParticipant.user',
                'stage',
            ]));
        }

        if (is_array($result)) {
            return collect($result)->map(function ($value, $key) {
                if ($value instanceof Bracket) {
                    return new BracketResource($value->load('nodes.match'));
                }

                return $value;
            })->all();
        }

        return $result;
    }

    private function resolveTournament(string $tournament): Tournament
    {
        return Tournament::where('slug', $tournament)
            ->when(is_numeric($tournament), fn ($query) => $query->orWhere('id', (int) $tournament))
            ->firstOrFail();
    }

    private function validated(Request $request, ?Tournament $tournament = null): array
    {
        $data = $request->validate([
            'game_id' => [$tournament ? 'sometimes' : 'required', 'exists:games,id'],
            'title' => [$tournament ? 'sometimes' : 'required', 'string', 'max:160'],
            'description' => ['nullable', 'string', 'max:10000'],
            'logo_url' => ['nullable', 'url', 'max:500'],
            'banner_url' => ['nullable', 'url', 'max:500'],
            'region' => ['nullable', 'string', 'max:80'],
            'platform' => ['nullable', 'string', 'max:80'],
            'category' => ['nullable', 'string', 'max:40'],
            'participant_type' => ['nullable', Rule::in(['team', 'squad', 'duo', 'trio', 'solo', 'user'])],
            'format' => ['nullable', Rule::in(array_map(fn ($case) => $case->value, TournamentFormat::cases()))],
            'status' => ['nullable', Rule::in(array_map(fn ($case) => $case->value, TournamentStatus::cases()))],
            'max_participants' => ['nullable', 'integer', 'min:2', 'max:4096'],
            'min_participants' => ['nullable', 'integer', 'min:2', 'max:4096'],
            'reserve_slots' => ['nullable', 'integer', 'min:0', 'max:512'],
            'registration_starts_at' => ['nullable', 'date'],
            'registration_ends_at' => ['nullable', 'date', 'after_or_equal:registration_starts_at'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after_or_equal:starts_at'],
            'entry_fee' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'size:3'],
            'prize_pool' => ['nullable', 'numeric', 'min:0'],
            'prize_distribution' => ['nullable', 'array'],
            'prize_distribution.*.placement' => ['required_with:prize_distribution', 'integer', 'min:1'],
            'prize_distribution.*.label' => ['nullable', 'string', 'max:80'],
            'prize_distribution.*.amount' => ['nullable', 'numeric', 'min:0'],
            'prize_distribution.*.percentage' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'scoring_config_id' => ['nullable', 'exists:game_scoring_configs,id'],
            'settings' => ['nullable', 'array'],
            'rules_summary' => ['nullable', 'string', 'max:10000'],
            'is_featured' => ['nullable', 'boolean'],
            'rules' => ['nullable', 'array'],
            'rules.*.section' => ['nullable', 'string', 'max:60'],
            'rules.*.title' => ['required_with:rules', 'string', 'max:160'],
            'rules.*.content' => ['required_with:rules', 'string'],
        ]);

        if (isset($data['min_participants'], $data['max_participants']) && $data['min_participants'] > $data['max_participants']) {
            throw ValidationException::withMessages(['min_participants' => 'Minimum participants may not exceed the maximum.']);
        }

        return $data;
    }
}

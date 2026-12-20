<?php

namespace App\Http\Controllers\Api;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Resources\TeamResource;
use App\Models\Team;
use App\Models\TeamApplication;
use App\Models\TeamInvitation;
use App\Models\TeamMember;
use App\Models\User;
use App\Services\TeamService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TeamController extends Controller
{
    public function __construct(private readonly TeamService $teams)
    {
    }

    public function index(Request $request)
    {
        $query = Team::query()
            ->with(['game', 'captain', 'activeMembers.user.profile'])
            ->withCount('activeMembers')
            ->where('status', 'active');

        if ($request->filled('game')) {
            $game = $request->input('game');
            $query->whereHas('game', fn ($builder) => is_numeric($game)
                ? $builder->where('id', (int) $game)
                : $builder->where('slug', $game));
        }

        if ($request->filled('region')) {
            $query->where('region', $request->string('region')->toString());
        }

        if ($request->filled('country')) {
            $query->where('country', $request->string('country')->toString());
        }

        if ($search = $request->string('q')->toString()) {
            $query->where('name', 'like', "%{$search}%");
        }

        if ($request->boolean('verified_only')) {
            $query->whereHas('achievements');
        }

        return TeamResource::collection($query->latest()->paginate(24)->withQueryString());
    }

    public function myTeams(Request $request)
    {
        $user = $request->user();

        $teams = Team::query()
            ->with(['game', 'activeMembers.user', 'captain'])
            ->withCount('activeMembers')
            ->where(fn ($query) => $query
                ->where('owner_id', $user->id)
                ->orWhere('captain_id', $user->id)
                ->orWhereHas('activeMembers', fn ($members) => $members->where('user_id', $user->id)))
            ->get();

        return $this->ok(TeamResource::collection($teams));
    }

    public function show(string $team)
    {
        $model = $this->resolveTeam($team)->load([
            'game',
            'owner.profile',
            'captain',
            'activeMembers.user.profile',
            'achievements.tournament',
            'statistics.game',
            'registrations.tournament.game',
        ]);

        return $this->ok(new TeamResource($model));
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'game_id' => ['required', 'exists:games,id'],
            'name' => ['required', 'string', 'max:120'],
            'logo_url' => ['nullable', 'url', 'max:500'],
            'banner_url' => ['nullable', 'url', 'max:500'],
            'country' => ['nullable', 'string', 'max:80'],
            'region' => ['nullable', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:2000'],
            'socials' => ['nullable', 'array'],
            'contact_email' => ['nullable', 'email', 'max:255'],
            'contact_phone' => ['nullable', 'string', 'max:40'],
        ]);

        $team = $this->teams->create($request->user(), $data);
        $request->user()->assignRole(UserRole::TeamOwner->value);

        return $this->ok(new TeamResource($team), 'Team created.', 201);
    }

    public function update(Request $request, Team $team)
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'logo_url' => ['nullable', 'url', 'max:500'],
            'banner_url' => ['nullable', 'url', 'max:500'],
            'country' => ['nullable', 'string', 'max:80'],
            'region' => ['nullable', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:2000'],
            'socials' => ['nullable', 'array'],
            'contact_email' => ['nullable', 'email', 'max:255'],
            'contact_phone' => ['nullable', 'string', 'max:40'],
            'status' => ['nullable', Rule::in(['active', 'inactive', 'disbanded'])],
        ]);

        $updated = $this->teams->update($team, $request->user(), $data);

        return $this->ok(new TeamResource($updated->load('game', 'activeMembers.user')), 'Team updated.');
    }

    public function invite(Request $request, Team $team)
    {
        $data = $request->validate([
            'user_id' => ['nullable', 'exists:users,id'],
            'email' => ['nullable', 'email', 'max:255'],
            'message' => ['nullable', 'string', 'max:1000'],
        ]);

        if (empty($data['user_id']) && empty($data['email'])) {
            throw ValidationException::withMessages(['user_id' => 'A player or email is required.']);
        }

        $invitation = $this->teams->invite($team, $request->user(), $data);

        return $this->ok($invitation, 'Invitation sent.', 201);
    }

    public function invitations(Request $request)
    {
        $user = $request->user();

        $invitations = TeamInvitation::with(['team.game', 'inviter'])
            ->where('status', 'pending')
            ->where(fn ($query) => $query
                ->where('user_id', $user->id)
                ->orWhere(fn ($emailQuery) => $emailQuery
                    ->whereNull('user_id')
                    ->where('email', $user->email)))
            ->latest()
            ->get();

        return $this->ok($invitations);
    }

    public function respondToInvitation(Request $request, TeamInvitation $invitation)
    {
        $data = $request->validate(['accept' => ['required', 'boolean']]);
        $user = $request->user();

        if (! $invitation->user_id && $invitation->email !== $user->email) {
            abort(403);
        }

        $updated = $this->teams->respondToInvitation($invitation, $user, (bool) $data['accept']);

        return $this->ok($updated, $data['accept'] ? 'Invitation accepted.' : 'Invitation declined.');
    }

    public function apply(Request $request, Team $team)
    {
        $data = $request->validate(['message' => ['nullable', 'string', 'max:1000']]);

        $application = $this->teams->apply($team, $request->user(), $data['message'] ?? null);

        return $this->ok($application, 'Application submitted.', 201);
    }

    public function applications(Team $team)
    {
        $this->assertCanManageTeam($team);

        $applications = TeamApplication::with('user.profile')
            ->where('team_id', $team->id)
            ->latest()
            ->get();

        return $this->ok($applications);
    }

    public function reviewApplication(Request $request, TeamApplication $application)
    {
        $data = $request->validate(['approve' => ['required', 'boolean']]);

        $updated = $this->teams->reviewApplication($application, $request->user(), (bool) $data['approve']);

        return $this->ok($updated, $data['approve'] ? 'Application approved.' : 'Application rejected.');
    }

    public function updateMember(Request $request, Team $team, User $member)
    {
        $data = $request->validate([
            'role' => ['nullable', Rule::in(['player', 'substitute', 'coach', 'manager', 'captain'])],
            'position' => ['nullable', 'string', 'max:80'],
            'jersey_number' => ['nullable', 'string', 'max:10'],
            'is_starter' => ['nullable', 'boolean'],
            'status' => ['nullable', Rule::in(['active', 'benched', 'inactive'])],
        ]);

        $membership = $this->teams->updateMember($team, $request->user(), $member, $data);

        return $this->ok($membership, 'Team member updated.');
    }

    public function removeMember(Request $request, Team $team, User $member)
    {
        $data = $request->validate(['reason' => ['nullable', 'string', 'max:500']]);

        $this->teams->removeMember($team, $request->user(), $member, $data['reason'] ?? null);

        return $this->ok(null, 'Team member removed.');
    }

    public function setCaptain(Request $request, Team $team)
    {
        $data = $request->validate(['user_id' => ['required', 'exists:users,id']]);
        $captain = User::findOrFail($data['user_id']);

        $updated = $this->teams->setCaptain($team, $request->user(), $captain);

        return $this->ok(new TeamResource($updated), 'Captain assigned.');
    }

    public function transferOwnership(Request $request, Team $team)
    {
        $data = $request->validate(['user_id' => ['required', 'exists:users,id']]);
        $newOwner = User::findOrFail($data['user_id']);

        $updated = $this->teams->transferOwnership($team, $request->user(), $newOwner);
        $newOwner->assignRole(UserRole::TeamOwner->value);

        return $this->ok(new TeamResource($updated), 'Ownership transferred.');
    }

    public function toggleRosterLock(Request $request, Team $team)
    {
        $data = $request->validate(['locked' => ['required', 'boolean']]);

        $updated = $this->teams->toggleRosterLock($team, $request->user(), (bool) $data['locked']);

        return $this->ok(new TeamResource($updated), $data['locked'] ? 'Roster locked.' : 'Roster unlocked.');
    }

    public function messages(Team $team)
    {
        $this->assertCanManageTeam($team);

        $messages = $team->messages()->with('user.profile')->latest()->limit(100)->get()->reverse()->values();

        return $this->ok($messages);
    }

    public function postMessage(Request $request, Team $team)
    {
        $data = $request->validate(['body' => ['required', 'string', 'max:2000']]);

        $message = $this->teams->postMessage($team, $request->user(), $data['body']);

        return $this->ok($message->load('user.profile'), 'Message posted.', 201);
    }

    private function resolveTeam(string $team): Team
    {
        return Team::where('slug', $team)->when(is_numeric($team), fn ($query) => $query->orWhere('id', (int) $team))->firstOrFail();
    }
}

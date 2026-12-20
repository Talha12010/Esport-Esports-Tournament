<?php

namespace App\Http\Controllers\Api;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Resources\TeamResource;
use App\Http\Resources\TournamentResource;
use App\Http\Resources\UserResource;
use App\Models\ActivityLog;
use App\Models\AuditLog;
use App\Models\Dispute;
use App\Models\Game;
use App\Models\GameMatch;
use App\Models\PaymentTransaction;
use App\Models\PrizePayout;
use App\Models\Refund;
use App\Models\Report;
use App\Models\Sponsor;
use App\Models\SystemSetting;
use App\Models\Team;
use App\Models\Tournament;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AdminController extends Controller
{
    public function dashboard()
    {
        $this->requireAdmin();

        $revenue = (float) PaymentTransaction::where('status', 'paid')->sum('amount');
        $pendingRefundAmount = (float) Refund::whereIn('status', ['requested', 'approved'])->sum('amount');
        $pendingPayoutAmount = (float) PrizePayout::whereIn('status', ['pending', 'processing'])->sum('amount');

        $registrationsByDay = DB::table('tournament_registrations')
            ->where('created_at', '>=', now()->subDays(14))
            ->selectRaw('DATE(created_at) as day, count(*) as total')
            ->groupBy('day')
            ->orderBy('day')
            ->pluck('total', 'day');

        $matchesByDay = DB::table('matches')
            ->where('created_at', '>=', now()->subDays(14))
            ->selectRaw('DATE(created_at) as day, count(*) as total')
            ->groupBy('day')
            ->orderBy('day')
            ->pluck('total', 'day');

        $recentUsers = User::with('profile')->latest()->limit(8)->get();
        $recentTournaments = Tournament::with('game')->latest()->limit(8)->get();

        return $this->ok([
            'users' => [
                'total' => User::count(),
                'active' => User::where('status', 'active')->count(),
                'suspended' => User::where('status', 'suspended')->count(),
                'new_last_30_days' => User::where('created_at', '>=', now()->subDays(30))->count(),
            ],
            'teams' => [
                'total' => Team::count(),
                'active' => Team::where('status', 'active')->count(),
            ],
            'tournaments' => [
                'total' => Tournament::count(),
                'live' => Tournament::where('status', 'live')->count(),
                'registration_open' => Tournament::where('status', 'registration_open')->count(),
                'completed' => Tournament::where('status', 'completed')->count(),
            ],
            'matches' => [
                'total' => GameMatch::count(),
                'live' => GameMatch::where('status', 'live')->count(),
                'awaiting_result' => GameMatch::whereIn('status', ['pending_result', 'under_review'])->count(),
            ],
            'platform' => [
                'revenue_total' => $revenue,
                'pending_refunds' => Refund::whereIn('status', ['requested', 'approved'])->count(),
                'pending_refund_amount' => $pendingRefundAmount,
                'pending_payouts' => PrizePayout::whereIn('status', ['pending', 'processing'])->count(),
                'pending_payout_amount' => $pendingPayoutAmount,
                'open_disputes' => Dispute::whereNotIn('status', ['resolved', 'rejected'])->count(),
                'pending_sponsors' => Sponsor::where('status', 'pending')->count(),
                'open_reports' => Report::where('status', 'open')->count(),
            ],
            'charts' => [
                'registrations_by_day' => $registrationsByDay,
                'matches_by_day' => $matchesByDay,
            ],
            'recent_users' => UserResource::collection($recentUsers),
            'recent_tournaments' => TournamentResource::collection($recentTournaments),
        ]);
    }

    public function analytics(Request $request)
    {
        $this->requireAdmin();

        $days = min(90, max(7, (int) $request->input('days', 30)));

        $registrations = DB::table('tournament_registrations')
            ->where('created_at', '>=', now()->subDays($days))
            ->selectRaw('DATE(created_at) as day, count(*) as registrations')
            ->groupBy('day')
            ->orderBy('day')
            ->pluck('registrations', 'day');

        $newUsers = DB::table('users')
            ->where('created_at', '>=', now()->subDays($days))
            ->selectRaw('DATE(created_at) as day, count(*) as users')
            ->groupBy('day')
            ->orderBy('day')
            ->pluck('users', 'day');

        $revenue = DB::table('payment_transactions')
            ->where('status', 'paid')
            ->whereNotNull('paid_at')
            ->where('paid_at', '>=', now()->subDays($days))
            ->selectRaw('DATE(paid_at) as day, SUM(amount) as revenue')
            ->groupBy('day')
            ->orderBy('day')
            ->pluck('revenue', 'day');

        $byGame = Tournament::select('game_id', DB::raw('count(*) as tournaments'))
            ->with('game:id,name,slug')
            ->groupBy('game_id')
            ->orderByDesc('tournaments')
            ->limit(10)
            ->get();

        $topTeams = Team::withCount('participants')->orderByDesc('participants_count')->limit(10)->get(['id', 'name', 'slug', 'game_id', 'logo_url']);
        $topTournaments = Tournament::withCount('registrations')->orderByDesc('registrations_count')->limit(10)->get(['id', 'title', 'slug', 'game_id', 'status']);

        return $this->ok([
            'range_days' => $days,
            'registrations_by_day' => $registrations,
            'new_users_by_day' => $newUsers,
            'revenue_by_day' => $revenue,
            'tournaments_by_game' => $byGame,
            'top_teams' => $topTeams,
            'top_tournaments' => $topTournaments,
        ]);
    }

    public function users(Request $request)
    {
        $this->requireAdmin();

        $query = User::with(['profile', 'roles'])
            ->withCount(['ownedTeams', 'registrations']);

        if ($request->filled('q')) {
            $term = $request->string('q')->toString();
            $query->where(fn ($builder) => $builder
                ->where('name', 'like', "%{$term}%")
                ->orWhere('username', 'like', "%{$term}%")
                ->orWhere('email', 'like', "%{$term}%"));
        }

        if ($request->filled('role')) {
            $query->whereHas('roles', fn ($builder) => $builder->where('name', $request->string('role')));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        return UserResource::collection($query->latest()->paginate(30)->withQueryString());
    }

    public function showUser(User $user)
    {
        $this->requireAdmin();

        $user->load(['profile', 'roles', 'ownedTeams.game', 'registrations.tournament']);

        return $this->ok(new UserResource($user));
    }

    public function updateUser(Request $request, User $user)
    {
        $this->requireAdmin();
        $actor = $request->user();
        $data = $request->validate([
            'status' => ['nullable', Rule::in(['active', 'suspended', 'banned', 'inactive'])],
            'suspension_reason' => ['nullable', 'string', 'max:1000'],
            'roles' => ['nullable', 'array'],
            'roles.*' => ['string', 'exists:roles,name'],
        ]);

        if ($user->id === $actor->id && ($data['status'] ?? 'active') !== 'active') {
            throw ValidationException::withMessages(['status' => 'You cannot suspend your own account.']);
        }

        if (! empty($data['roles'])) {
            if (! $actor->isSuperAdmin()) {
                abort(403, 'Only super administrators can change user roles.');
            }

            if ($user->id === $actor->id && ! in_array(UserRole::SuperAdmin->value, $data['roles'], true)) {
                throw ValidationException::withMessages(['roles' => 'You cannot remove your own super administrator role.']);
            }

            $user->syncRoles($data['roles']);
        }

        $updates = collect($data)->only(['status', 'suspension_reason'])->filter(fn ($value) => $value !== null)->all();

        if (isset($updates['status'])) {
            $updates['suspended_at'] = $updates['status'] === 'suspended' ? now() : null;

            if ($updates['status'] !== 'suspended') {
                $updates['suspension_reason'] = null;
            }
        }

        $user->update($updates);
        AuditLogger::log('admin.user.updated', $user, ['fields' => array_keys($data), 'by' => $actor->id]);

        return $this->ok(new UserResource($user->fresh()->load('profile', 'roles')), 'User updated.');
    }

    public function teams(Request $request)
    {
        $this->requireAdmin();

        $query = Team::with(['game', 'owner.profile'])
            ->withCount('activeMembers');

        if ($request->filled('q')) {
            $query->where('name', 'like', '%'.$request->string('q').'%');
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        return TeamResource::collection($query->latest()->paginate(30));
    }

    public function updateTeam(Request $request, Team $team)
    {
        $this->requireAdmin();
        $data = $request->validate([
            'status' => ['required', Rule::in(['active', 'inactive', 'disbanded'])],
            'roster_locked' => ['nullable', 'boolean'],
        ]);

        $team->update($data);
        AuditLogger::log('admin.team.updated', $team, $data);

        return $this->ok(new TeamResource($team->fresh()), 'Team updated.');
    }

    public function tournaments(Request $request)
    {
        $this->requireAdmin();

        $query = Tournament::with(['game', 'organizer'])
            ->withCount(['registrations', 'participants', 'matches']);

        if ($request->filled('q')) {
            $query->where('title', 'like', '%'.$request->string('q').'%');
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        if ($request->filled('game_id')) {
            $query->where('game_id', (int) $request->input('game_id'));
        }

        return TournamentResource::collection($query->latest()->paginate(30));
    }

    public function updateTournament(Request $request, Tournament $tournament)
    {
        $this->requireAdmin();
        $data = $request->validate([
            'status' => ['required', Rule::in(array_map(fn ($case) => $case->value, \App\Enums\TournamentStatus::cases()))],
            'is_featured' => ['nullable', 'boolean'],
        ]);

        $tournament->update($data);
        AuditLogger::log('admin.tournament.updated', $tournament, $data);

        return $this->ok(new TournamentResource($tournament->fresh()), 'Tournament updated.');
    }

    public function payments(Request $request)
    {
        $this->requireAdmin();

        $payments = PaymentTransaction::with('user')
            ->when($request->filled('status'), fn ($query) => $query->where('status', $request->string('status')))
            ->latest()
            ->paginate(50);

        return $this->ok($payments);
    }

    public function reports(Request $request)
    {
        $this->requireAdmin();

        $reports = Report::with(['reporter.profile', 'handler'])
            ->when($request->filled('status'), fn ($query) => $query->where('status', $request->string('status')))
            ->latest()
            ->paginate(30);

        return $this->ok($reports);
    }

    public function storeReport(Request $request)
    {
        $data = $request->validate([
            'subject_type' => ['required', 'string', 'max:100'],
            'subject_id' => ['required', 'integer'],
            'category' => ['required', 'string', 'max:40'],
            'description' => ['required', 'string', 'max:3000'],
        ]);

        $report = Report::create([
            ...$data,
            'reporter_id' => $request->user()->id,
            'status' => 'open',
        ]);

        AuditLogger::log('report.created', $report);

        return $this->ok($report, 'Report submitted.', 201);
    }

    public function resolveReport(Request $request, Report $report)
    {
        $this->requireAdmin();
        $data = $request->validate([
            'status' => ['required', Rule::in(['resolved', 'dismissed', 'investigating'])],
            'resolution' => ['nullable', 'string', 'max:2000'],
        ]);

        $report->update([
            ...$data,
            'handled_by' => $request->user()->id,
            'resolved_at' => in_array($data['status'], ['resolved', 'dismissed'], true) ? now() : null,
        ]);

        AuditLogger::log('report.updated', $report, ['status' => $data['status']]);

        return $this->ok($report->fresh(), 'Report updated.');
    }

    public function settings()
    {
        $this->requireAdmin();

        return $this->ok(
            SystemSetting::orderBy('group')->orderBy('key')->get()->groupBy('group')
        );
    }

    public function updateSettings(Request $request)
    {
        $this->requireAdmin();
        $data = $request->validate(['settings' => ['required', 'array']]);

        foreach ($data['settings'] as $key => $value) {
            if (is_array($value) && array_key_exists('value', $value)) {
                SystemSetting::put(
                    $key,
                    $value['value'],
                    $value['type'] ?? 'string',
                    $value['group'] ?? 'general',
                    (bool) ($value['is_public'] ?? false)
                );

                continue;
            }

            $existing = SystemSetting::where('key', $key)->first();
            SystemSetting::put(
                $key,
                $value,
                $existing?->type ?? (is_bool($value) ? 'boolean' : (is_int($value) ? 'integer' : 'string')),
                $existing?->group ?? 'general',
                (bool) ($existing?->is_public ?? false)
            );
        }

        AuditLogger::log('admin.settings.updated', null, ['keys' => array_keys($data['settings'])]);

        return $this->ok(
            SystemSetting::orderBy('group')->orderBy('key')->get()->groupBy('group'),
            'Settings updated.'
        );
    }

    public function auditLogs(Request $request)
    {
        $this->requireAdmin();

        $logs = AuditLog::with('user')
            ->when($request->filled('action'), fn ($query) => $query->where('action', 'like', '%'.$request->string('action').'%'))
            ->when($request->filled('user_id'), fn ($query) => $query->where('user_id', (int) $request->input('user_id')))
            ->latest('created_at')
            ->paginate(50);

        return $this->ok($logs);
    }

    public function activityLogs(Request $request)
    {
        $this->requireAdmin();

        $logs = ActivityLog::with('user')
            ->when($request->filled('type'), fn ($query) => $query->where('type', $request->string('type')))
            ->latest()
            ->paginate(50);

        return $this->ok($logs);
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\Dispute;
use App\Models\GameMatch;
use App\Models\PaymentTransaction;
use App\Models\Tournament;
use App\Models\TournamentRegistration;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class OrganizerController extends Controller
{
    public function dashboard(Request $request)
    {
        $this->requireOrganizer();
        $user = $request->user();

        $tournamentIds = $user->isAdministrator()
            ? Tournament::pluck('id')
            : Tournament::where('organizer_id', $user->id)->pluck('id');

        $revenue = PaymentTransaction::where('status', 'paid')
            ->where('payable_type', TournamentRegistration::class)
            ->whereIn('payable_id', TournamentRegistration::whereIn('tournament_id', $tournamentIds)->pluck('id'))
            ->sum('amount');

        $upcomingMatches = GameMatch::with([
            'tournament.game',
            'participants.tournamentParticipant.team',
            'participants.tournamentParticipant.user',
            'referee',
        ])
            ->whereIn('tournament_id', $tournamentIds)
            ->whereIn('status', ['scheduled', 'ready'])
            ->orderBy('scheduled_at')
            ->limit(10)
            ->get();

        $pendingRegistrations = TournamentRegistration::with(['tournament.game', 'team', 'user.profile'])
            ->whereIn('tournament_id', $tournamentIds)
            ->where('status', 'pending')
            ->latest()
            ->limit(10)
            ->get();

        $openDisputes = Dispute::with(['tournament', 'match', 'raiser'])
            ->whereIn('tournament_id', $tournamentIds)
            ->whereNotIn('status', ['resolved', 'rejected'])
            ->latest()
            ->limit(10)
            ->get();

        $registrationsByDay = TournamentRegistration::whereIn('tournament_id', $tournamentIds)
            ->where('created_at', '>=', now()->subDays(30))
            ->selectRaw('DATE(created_at) as day, count(*) as total')
            ->groupBy('day')
            ->orderBy('day')
            ->pluck('total', 'day');

        $referees = User::role(UserRole::Referee->value)
            ->withCount(['refereedMatches as assigned_matches_count'])
            ->limit(20)
            ->get();

        return $this->ok([
            'tournaments' => [
                'total' => $tournamentIds->count(),
                'live' => Tournament::whereIn('id', $tournamentIds)->where('status', 'live')->count(),
                'registration_open' => Tournament::whereIn('id', $tournamentIds)->where('status', 'registration_open')->count(),
                'draft' => Tournament::whereIn('id', $tournamentIds)->where('status', 'draft')->count(),
                'completed' => Tournament::whereIn('id', $tournamentIds)->where('status', 'completed')->count(),
            ],
            'registrations' => [
                'pending' => TournamentRegistration::whereIn('tournament_id', $tournamentIds)->where('status', 'pending')->count(),
                'approved' => TournamentRegistration::whereIn('tournament_id', $tournamentIds)->where('status', 'approved')->count(),
                'waitlisted' => TournamentRegistration::whereIn('tournament_id', $tournamentIds)->where('status', 'waitlisted')->count(),
                'total' => TournamentRegistration::whereIn('tournament_id', $tournamentIds)->count(),
            ],
            'matches' => [
                'total' => GameMatch::whereIn('tournament_id', $tournamentIds)->count(),
                'live' => GameMatch::whereIn('tournament_id', $tournamentIds)->where('status', 'live')->count(),
                'awaiting_result' => GameMatch::whereIn('tournament_id', $tournamentIds)->whereIn('status', ['pending_result', 'under_review'])->count(),
            ],
            'revenue' => round((float) $revenue, 2),
            'open_disputes' => Dispute::whereIn('tournament_id', $tournamentIds)->whereNotIn('status', ['resolved', 'rejected'])->count(),
            'registrations_by_day' => $registrationsByDay,
            'upcoming_matches' => $upcomingMatches,
            'pending_registrations' => $pendingRegistrations,
            'recent_disputes' => $openDisputes,
            'referees' => $referees,
        ]);
    }

    public function referees(Request $request)
    {
        $this->requireOrganizer();

        $referees = User::role(UserRole::Referee->value)
            ->with(['profile'])
            ->withCount(['refereedMatches as assigned_matches_count'])
            ->when($request->filled('q'), fn ($query) => $query->where('name', 'like', '%'.$request->string('q').'%'))
            ->orderByDesc('assigned_matches_count')
            ->paginate(30);

        return UserResource::collection($referees);
    }

    public function exportAnalytics(Request $request)
    {
        $this->requireOrganizer();
        $user = $request->user();

        $tournaments = Tournament::query()
            ->when(! $user->isAdministrator(), fn ($query) => $query->where('organizer_id', $user->id))
            ->with('game')
            ->withCount(['registrations as registrations_total'])
            ->withCount(['registrations as registrations_approved' => fn ($query) => $query->where('status', 'approved')])
            ->withCount(['matches as matches_total'])
            ->withCount(['matches as matches_completed' => fn ($query) => $query->where('status', 'completed')])
            ->orderByDesc('id')
            ->get();

        $revenueByTournament = DB::table('entry_fee_payments')
            ->join('tournament_registrations', 'tournament_registrations.id', '=', 'entry_fee_payments.tournament_registration_id')
            ->where('entry_fee_payments.status', 'paid')
            ->whereIn('tournament_registrations.tournament_id', $tournaments->pluck('id'))
            ->groupBy('tournament_registrations.tournament_id')
            ->pluck(DB::raw('SUM(entry_fee_payments.amount) as total'), 'tournament_registrations.tournament_id');

        $rows = $tournaments->map(fn (Tournament $tournament) => [
            $tournament->id,
            $tournament->title,
            $tournament->game?->name,
            $tournament->status,
            $tournament->format,
            $tournament->region,
            $tournament->registrations_total,
            $tournament->registrations_approved,
            $tournament->matches_total,
            $tournament->matches_completed,
            round((float) ($revenueByTournament->get($tournament->id) ?? 0), 2),
            $tournament->prize_pool,
            $tournament->currency ?? 'USD',
            $tournament->starts_at?->toDateTimeString(),
        ])->all();

        return $this->csvDownload(
            'organizer-analytics.csv',
            ['ID', 'Tournament', 'Game', 'Status', 'Format', 'Region', 'Registrations', 'Approved', 'Matches', 'Completed', 'Entry revenue', 'Prize pool', 'Currency', 'Starts at'],
            $rows,
        );
    }
}

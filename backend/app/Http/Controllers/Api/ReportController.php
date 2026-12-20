<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GameMatch;
use App\Models\PaymentTransaction;
use App\Models\Tournament;
use App\Models\TournamentRegistration;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReportController extends Controller
{
    public function tournaments(Request $request)
    {
        $user = $request->user();
        abort_unless($user->isOrganizer(), 403);

        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'game_id' => ['nullable', 'exists:games,id'],
        ]);

        $dateFrom = $data['from'] ?? now()->subMonths(12)->toDateString();
        $dateTo = $data['to'] ?? now()->toDateString();

        $query = Tournament::with('game')
            ->whereBetween('created_at', [$dateFrom.' 00:00:00', $dateTo.' 23:59:59'])
            ->when(! $user->isAdministrator(), fn ($builder) => $builder->where('organizer_id', $user->id))
            ->when(isset($data['game_id']), fn ($builder) => $builder->where('game_id', $data['game_id']));

        $tournaments = $query->get()->map(function (Tournament $tournament) {
            $registrations = $tournament->registrations();
            $paidRegistrations = (clone $registrations)->where('payment_status', 'paid')->count();

            return [
                'id' => $tournament->id,
                'title' => $tournament->title,
                'status' => $tournament->status,
                'game' => $tournament->game?->name,
                'format' => $tournament->format,
                'participants' => $tournament->participants()->where('status', 'active')->count(),
                'registrations' => (clone $registrations)->count(),
                'approved_registrations' => (clone $registrations)->where('status', 'approved')->count(),
                'waitlisted' => (clone $registrations)->where('status', 'waitlisted')->count(),
                'matches' => $tournament->matches()->count(),
                'completed_matches' => $tournament->matches()->where('status', 'completed')->count(),
                'entry_revenue' => round($paidRegistrations * (float) $tournament->entry_fee, 2),
                'prize_pool' => (float) $tournament->prize_pool,
                'starts_at' => $tournament->starts_at,
            ];
        });

        return $this->ok([
            'range' => ['from' => $dateFrom, 'to' => $dateTo],
            'totals' => [
                'tournaments' => $tournaments->count(),
                'participants' => $tournaments->sum('participants'),
                'matches' => $tournaments->sum('matches'),
                'completed_matches' => $tournaments->sum('completed_matches'),
                'entry_revenue' => round($tournaments->sum('entry_revenue'), 2),
                'prize_pool' => round($tournaments->sum('prize_pool'), 2),
            ],
            'tournaments' => $tournaments->sortByDesc('starts_at')->values(),
        ]);
    }

    public function organizer(Request $request)
    {
        $user = $request->user();
        abort_unless($user->isOrganizer(), 403);

        $tournamentIds = $user->isAdministrator()
            ? Tournament::pluck('id')
            : Tournament::where('organizer_id', $user->id)->pluck('id');

        $revenue = PaymentTransaction::where('status', 'paid')
            ->where('payable_type', TournamentRegistration::class)
            ->whereIn('payable_id', TournamentRegistration::whereIn('tournament_id', $tournamentIds)->pluck('id'))
            ->sum('amount');

        $registrations = TournamentRegistration::whereIn('tournament_id', $tournamentIds);

        $daily = GameMatch::whereIn('tournament_id', $tournamentIds)
            ->where('created_at', '>=', now()->subDays(30))
            ->selectRaw('DATE(created_at) as day, count(*) as total')
            ->groupBy('day')
            ->orderBy('day')
            ->pluck('total', 'day');

        $topTournaments = Tournament::withCount(['registrations', 'participants'])
            ->whereIn('id', $tournamentIds)
            ->orderByDesc('registrations_count')
            ->limit(5)
            ->get(['id', 'title', 'status', 'game_id', 'prize_pool', 'starts_at']);

        return $this->ok([
            'tournaments' => [
                'total' => $tournamentIds->count(),
                'live' => Tournament::whereIn('id', $tournamentIds)->where('status', 'live')->count(),
                'registration_open' => Tournament::whereIn('id', $tournamentIds)->where('status', 'registration_open')->count(),
                'completed' => Tournament::whereIn('id', $tournamentIds)->where('status', 'completed')->count(),
            ],
            'registrations' => [
                'total' => (clone $registrations)->count(),
                'pending' => (clone $registrations)->where('status', 'pending')->count(),
                'approved' => (clone $registrations)->where('status', 'approved')->count(),
                'waitlisted' => (clone $registrations)->where('status', 'waitlisted')->count(),
            ],
            'revenue' => round((float) $revenue, 2),
            'matches' => [
                'total' => GameMatch::whereIn('tournament_id', $tournamentIds)->count(),
                'completed' => GameMatch::whereIn('tournament_id', $tournamentIds)->where('status', 'completed')->count(),
                'live' => GameMatch::whereIn('tournament_id', $tournamentIds)->where('status', 'live')->count(),
            ],
            'disputes_open' => \App\Models\Dispute::whereIn('tournament_id', $tournamentIds)
                ->whereNotIn('status', ['resolved', 'rejected'])
                ->count(),
            'matches_last_30_days' => $daily,
            'top_tournaments' => $topTournaments,
        ]);
    }
}

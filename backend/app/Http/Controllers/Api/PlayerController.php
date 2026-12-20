<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\MatchResource;
use App\Http\Resources\RankingResource;
use App\Http\Resources\TeamResource;
use App\Http\Resources\UserResource;
use App\Models\GameMatch;
use App\Models\PlayerStatistic;
use App\Models\Ranking;
use App\Models\TeamAchievement;
use App\Models\TournamentParticipant;
use App\Models\User;
use Illuminate\Http\Request;

class PlayerController extends Controller
{
    public function index(Request $request)
    {
        $query = User::query()
            ->with(['profile', 'playerStatistics.game'])
            ->whereHas('roles', fn ($builder) => $builder->whereIn('name', ['player', 'team_owner']))
            ->withSum('playerStatistics as total_points', 'points')
            ->withCount('teams');

        if ($request->filled('game')) {
            $gameId = (int) $request->input('game');
            $query->whereHas('playerStatistics', fn ($builder) => $builder->where('game_id', $gameId));
        }

        if ($request->filled('country')) {
            $country = $request->string('country')->toString();
            $query->whereHas('profile', fn ($builder) => $builder->where('country', $country));
        }

        if ($search = $request->string('q')->toString()) {
            $query->where(fn ($builder) => $builder
                ->where('name', 'like', "%{$search}%")
                ->orWhere('username', 'like', "%{$search}%")
                ->orWhereHas('profile', fn ($profile) => $profile
                    ->where('in_game_username', 'like', "%{$search}%")
                    ->orWhere('full_name', 'like', "%{$search}%")));
        }

        $query->orderByDesc('total_points')->orderBy('username');

        return UserResource::collection($query->paginate(24)->withQueryString());
    }

    public function show(Request $request, User $player)
    {
        if ($player->profile?->profile_visibility === 'private'
            && $request->user()?->id !== $player->id
            && ! $request->user()?->isAdministrator()) {
            abort(403, 'This profile is private.');
        }

        $player->load([
            'profile.preferredGame',
            'socialLinks',
            'playerStatistics.game',
            'teams.game',
            'teams.achievements.tournament',
            'teams.statistics.game',
        ]);

        $participantIds = TournamentParticipant::where('user_id', $player->id)
            ->orWhereHas('team.activeMembers', fn ($query) => $query->where('user_id', $player->id))
            ->pluck('id');

        $matches = GameMatch::with([
            'tournament.game',
            'participants.tournamentParticipant.team',
            'participants.tournamentParticipant.user',
        ])
            ->whereHas('participants', fn ($query) => $query->whereIn('tournament_participant_id', $participantIds))
            ->where('status', 'completed')
            ->latest('completed_at')
            ->limit(10)
            ->get();

        $achievements = TeamAchievement::with('tournament')
            ->whereIn('team_id', $player->teams->pluck('id'))
            ->latest('awarded_at')
            ->get();

        $rankings = Ranking::with('game')
            ->where('subject_type', 'user')
            ->where('subject_id', $player->id)
            ->orderByRaw("CASE WHEN scope = 'global' THEN 0 ELSE 1 END")
            ->limit(20)
            ->get();

        return $this->ok([
            'player' => new UserResource($player),
            'teams' => TeamResource::collection($player->teams),
            'achievements' => $achievements,
            'recent_matches' => MatchResource::collection($matches),
            'rankings' => RankingResource::collection($rankings),
            'followers_count' => $player->follows()->count(),
        ]);
    }

    public function statistics(Request $request, User $player)
    {
        $statistics = PlayerStatistic::with('game')
            ->where('user_id', $player->id)
            ->when($request->filled('game'), fn ($query) => $query->where('game_id', (int) $request->input('game')))
            ->get();

        $rankings = Ranking::with('game')
            ->where('subject_type', 'user')
            ->where('subject_id', $player->id)
            ->when($request->filled('game'), fn ($query) => $query->where('game_id', (int) $request->input('game')))
            ->get();

        return $this->ok([
            'statistics' => $statistics,
            'rankings' => RankingResource::collection($rankings),
        ]);
    }

    public function matches(Request $request, User $player)
    {
        $participantIds = TournamentParticipant::where('user_id', $player->id)
            ->orWhereHas('team.activeMembers', fn ($query) => $query->where('user_id', $player->id))
            ->pluck('id');

        $matches = GameMatch::with([
            'tournament.game',
            'participants.tournamentParticipant.team',
            'participants.tournamentParticipant.user',
            'latestResult',
        ])
            ->whereHas('participants', fn ($query) => $query->whereIn('tournament_participant_id', $participantIds))
            ->when($request->filled('status'), fn ($query) => $query->where('status', $request->string('status')))
            ->latest('scheduled_at')
            ->paginate(20);

        return MatchResource::collection($matches);
    }
}

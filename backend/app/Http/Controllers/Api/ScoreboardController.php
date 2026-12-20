<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\MatchParticipantResource;
use App\Http\Resources\MatchResource;
use App\Http\Resources\TournamentResource;
use App\Models\GameMatch;
use App\Models\Standing;
use App\Models\Tournament;
use Illuminate\Http\Request;

class ScoreboardController extends Controller
{
    public function match(Request $request, GameMatch $match)
    {
        $match->load([
            'tournament.game',
            'participants.tournamentParticipant.team',
            'participants.tournamentParticipant.user',
            'rounds',
            'scores',
            'latestResult',
            'events' => fn ($query) => $query->limit(20),
        ]);

        $this->assertVisible($request, $match->tournament);

        $config = $match->tournament?->scoringConfigData() ?? [];

        return $this->ok([
            'match' => new MatchResource($match),
            'tournament' => new TournamentResource($match->tournament),
            'scoreboard' => [
                'status' => $match->status,
                'started_at' => $match->started_at,
                'completed_at' => $match->completed_at,
                'best_of' => $match->best_of,
                'rounds' => $match->rounds->map(fn ($round) => [
                    'round_number' => $round->round_number,
                    'label' => $round->label,
                    'started_at' => $round->started_at,
                    'ended_at' => $round->ended_at,
                ]),
                'participants' => MatchParticipantResource::collection($match->participants)->resolve(),
                'scoring' => $config,
            ],
            'events' => $match->events,
        ]);
    }

    public function tournament(Request $request, Tournament $tournament)
    {
        $this->assertVisible($request, $tournament);

        $tournament->load(['game', 'streams']);

        $standings = Standing::where('tournament_id', $tournament->id)
            ->whereNull('stage_id')
            ->whereNull('group_id')
            ->with('participant')
            ->orderBy('placement')
            ->get();

        $liveMatches = $tournament->matches()
            ->with([
                'participants.tournamentParticipant.team',
                'participants.tournamentParticipant.user',
                'latestResult',
            ])
            ->whereIn('status', ['ready', 'live', 'pending_result', 'under_review', 'disputed'])
            ->orderBy('scheduled_at')
            ->get();

        $recentResults = $tournament->matches()
            ->with([
                'participants.tournamentParticipant.team',
                'participants.tournamentParticipant.user',
                'winner',
            ])
            ->where('status', 'completed')
            ->latest('completed_at')
            ->limit(10)
            ->get();

        return $this->ok([
            'tournament' => new TournamentResource($tournament),
            'standings' => $standings,
            'live_matches' => MatchResource::collection($liveMatches),
            'recent_results' => MatchResource::collection($recentResults),
            'scoring' => $tournament->scoringConfigData(),
        ]);
    }

    private function assertVisible(Request $request, ?Tournament $tournament): void
    {
        if (! $tournament) {
            abort(404);
        }

        $viewer = $request->user();
        $isPrivate = in_array($tournament->status, ['draft', 'private'], true);

        if ($isPrivate && ! ($viewer && ($viewer->isAdministrator() || $tournament->organizer_id === $viewer->id))) {
            abort(403, 'This scoreboard is not publicly available.');
        }
    }
}

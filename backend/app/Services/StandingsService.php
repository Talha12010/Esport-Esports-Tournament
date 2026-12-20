<?php

namespace App\Services;

use App\Models\MatchScore;
use App\Models\Standing;
use App\Models\Tournament;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class StandingsService
{
    public function __construct(private readonly ScoringService $scoring) {}

    public function recalculateTournament(Tournament $tournament): void
    {
        $scopes = $tournament->matches()
            ->where('status', 'completed')
            ->select('stage_id', 'group_id')
            ->distinct()
            ->get();

        if ($scopes->isEmpty()) {
            $this->recalculateScope($tournament, null, null);

            return;
        }

        foreach ($scopes as $scope) {
            $this->recalculateScope($tournament, $scope->stage_id, $scope->group_id);
        }
    }

    public function recalculateScope(Tournament $tournament, ?int $stageId, ?int $groupId): void
    {
        $settings = $tournament->settings ?? [];
        $winPoints = (float) ($settings['win_points'] ?? 3);
        $drawPoints = (float) ($settings['draw_points'] ?? 1);
        $isBr = $this->scoring->isBattleRoyale($tournament);

        $participants = $tournament->participants()
            ->where('status', '!=', 'withdrawn')
            ->when($groupId, fn ($query) => $query->where('group_id', $groupId))
            ->when($stageId && ! $groupId, function ($query) use ($stageId) {
                $query->where(function ($sub) use ($stageId) {
                    $sub->where('stage_id', $stageId)->orWhereNull('stage_id');
                });
            })
            ->get();

        $matches = $tournament->matches()
            ->with(['participants.tournamentParticipant', 'scores'])
            ->where('status', 'completed')
            ->when($stageId, fn ($query) => $query->where('stage_id', $stageId))
            ->when($groupId, fn ($query) => $query->where('group_id', $groupId))
            ->when(! $stageId && ! $groupId, fn ($query) => $query->whereNull('group_id'))
            ->get();

        $stats = [];

        foreach ($participants as $participant) {
            $stats[$participant->id] = [
                'played' => 0,
                'wins' => 0,
                'losses' => 0,
                'draws' => 0,
                'points' => 0.0,
                'score_for' => 0,
                'score_against' => 0,
                'best_placement' => null,
                'eliminations' => 0,
            ];
        }

        foreach ($matches as $match) {
            $matchScores = $match->scores->groupBy('match_participant_id');
            $isBye = (bool) ($match->metadata['bye'] ?? false);
            $isDraw = (bool) ($match->metadata['is_draw'] ?? false);

            foreach ($match->participants as $participant) {
                $tp = $participant->tournamentParticipant;

                if (! $tp || ! isset($stats[$tp->id])) {
                    continue;
                }

                $stat = &$stats[$tp->id];
                $stat['played']++;

                $scoresForParticipant = $matchScores->get($participant->id, collect());

                if ($isBr) {
                    $points = $scoresForParticipant->sum(fn (MatchScore $score) => (float) $score->points);

                    if ($scoresForParticipant->isEmpty()) {
                        $points = $this->scoring->battleRoyalePoints(
                            $tournament,
                            $participant->placement,
                            $participant->eliminations
                        );
                    }

                    $stat['points'] += $points;
                    $stat['score_for'] += (int) $scoresForParticipant->sum('eliminations');
                    $stat['eliminations'] += (int) $scoresForParticipant->sum('eliminations');

                    $bestPlacement = $scoresForParticipant->min('placement') ?? $participant->placement;
                    if ($bestPlacement) {
                        $stat['best_placement'] = $stat['best_placement'] === null
                            ? $bestPlacement
                            : min($stat['best_placement'], $bestPlacement);
                    }

                    if ($match->winner_participant_id === $tp->id || $bestPlacement === 1) {
                        $stat['wins']++;
                    } else {
                        $stat['losses']++;
                    }

                    continue;
                }

                $stat['score_for'] += (int) $participant->score;
                $opponentScores = $match->participants
                    ->where('id', '!=', $participant->id)
                    ->sum('score');
                $stat['score_against'] += (int) $opponentScores;

                if ($isDraw) {
                    $stat['draws']++;
                    $stat['points'] += $drawPoints;
                } elseif ($match->winner_participant_id === $tp->id || $isBye) {
                    $stat['wins']++;
                    $stat['points'] += $winPoints;
                } else {
                    $stat['losses']++;
                }

                unset($stat);
            }
        }

        DB::transaction(function () use ($tournament, $stageId, $groupId, $stats) {
            Standing::where('tournament_id', $tournament->id)
                ->where('stage_id', $stageId)
                ->where('group_id', $groupId)
                ->delete();

            $rows = collect($stats)->map(fn (array $stat, int $participantId) => [
                'tournament_id' => $tournament->id,
                'stage_id' => $stageId,
                'group_id' => $groupId,
                'tournament_participant_id' => $participantId,
                'played' => $stat['played'],
                'wins' => $stat['wins'],
                'losses' => $stat['losses'],
                'draws' => $stat['draws'],
                'points' => round($stat['points'], 2),
                'score_for' => $stat['score_for'],
                'score_against' => $stat['score_against'],
                'meta' => [
                    'best_placement' => $stat['best_placement'],
                    'eliminations' => $stat['eliminations'],
                ],
            ]);

            $sorted = $rows->sort(function (array $a, array $b) {
                return [$b['points'], $b['wins'], $a['meta']['best_placement'] ?? 999, $b['score_for'] - $b['score_against'], $b['score_for']]
                    <=>
                    [$a['points'], $a['wins'], $b['meta']['best_placement'] ?? 999, $a['score_for'] - $a['score_against'], $a['score_for']];
            })->values();

            foreach ($sorted as $index => $row) {
                $row['placement'] = $index + 1;
                Standing::create($row);
            }
        });
    }

    public function qualifiers(Tournament $tournament, int $stageId, int $groupId, int $count): Collection
    {
        return Standing::where('tournament_id', $tournament->id)
            ->where('stage_id', $stageId)
            ->where('group_id', $groupId)
            ->orderBy('placement')
            ->limit($count)
            ->get()
            ->map(fn (Standing $standing) => $standing->tournament_participant_id);
    }
}

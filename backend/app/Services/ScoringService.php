<?php

namespace App\Services;

use App\Models\GameMatch;
use App\Models\MatchParticipant;
use App\Models\Tournament;
use Illuminate\Validation\ValidationException;

class ScoringService
{
    public const DEFAULT_PLACEMENT_POINTS = [
        1 => 15, 2 => 12, 3 => 10, 4 => 8, 5 => 6, 6 => 4, 7 => 2, 8 => 1,
    ];

    public function placementPoints(array $config, int $placement): float
    {
        $table = $config['placement_points'] ?? self::DEFAULT_PLACEMENT_POINTS;

        if (is_array($table)) {
            if (array_key_exists((string) $placement, $table)) {
                return (float) $table[(string) $placement];
            }

            if (array_key_exists($placement - 1, $table)) {
                return (float) $table[$placement - 1];
            }
        }

        return 0.0;
    }

    public function eliminationPoints(array $config): float
    {
        return (float) ($config['elimination_points'] ?? 1);
    }

    public function battleRoyalePoints(Tournament $tournament, ?int $placement, int $eliminations): float
    {
        $config = $tournament->scoringConfigData();

        $points = 0.0;

        if ($placement) {
            $points += $this->placementPoints($config, $placement);
        }

        if ($config['elimination_points_enabled'] ?? true) {
            $points += $eliminations * $this->eliminationPoints($config);
        }

        return round($points, 2);
    }

    public function isBattleRoyale(Tournament $tournament): bool
    {
        return $tournament->format === 'battle_royale'
            || $tournament->game?->scoring_type === 'placement';
    }

    /**
     * Determine the winning tournament participant from submitted payload.
     */
    public function determineWinner(GameMatch $match, array $participants, ?int $explicitWinner = null): ?int
    {
        if ($explicitWinner) {
            $valid = $match->participants()
                ->where('tournament_participant_id', $explicitWinner)
                ->exists();

            if (! $valid) {
                throw ValidationException::withMessages([
                    'winner_participant_id' => 'The selected winner is not a participant in this match.',
                ]);
            }

            return $explicitWinner;
        }

        if ($participants === []) {
            return null;
        }

        $tournament = $match->tournament;
        $isBr = $this->isBattleRoyale($tournament);

        if ($isBr && $match->scores()->exists()) {
            $totals = $match->scores()
                ->selectRaw('match_participant_id, SUM(points) as total')
                ->groupBy('match_participant_id')
                ->orderByDesc('total')
                ->first();

            return $totals?->matchParticipant?->tournament_participant_id;
        }

        $best = collect($participants)->sort(function ($a, $b) use ($isBr) {
            if ($isBr) {
                $pa = $a['placement'] ?? 999;
                $pb = $b['placement'] ?? 999;

                return $pa <=> $pb;
            }

            return ($b['score'] ?? 0) <=> ($a['score'] ?? 0);
        })->first();

        if (! $best) {
            return null;
        }

        $participant = MatchParticipant::where('match_id', $match->id)
            ->whereHas('tournamentParticipant', function ($query) use ($best) {
                $query->where('id', $best['participant_id']);
            })
            ->first();

        return $participant?->tournamentParticipant?->id;
    }
}

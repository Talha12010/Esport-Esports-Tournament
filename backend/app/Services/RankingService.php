<?php

namespace App\Services;

use App\Models\Game;
use App\Models\GameMatch;
use App\Models\PlayerStatistic;
use App\Models\Ranking;
use App\Models\RankingHistory;
use App\Models\SystemSetting;
use App\Models\TeamStatistic;
use App\Models\Tournament;
use App\Models\TournamentParticipant;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class RankingService
{
    public function rebuildAll(): void
    {
        DB::transaction(function () {
            $games = Game::where('is_active', true)->get();
            $ratings = [];

            foreach ($games as $game) {
                $this->rebuildGameStatistics($game, $ratings);
            }

            $this->rebuildRankingRows();
        });
    }

    public function rebuildGame(Game $game): void
    {
        DB::transaction(function () use ($game) {
            $ratings = [];
            $this->rebuildGameStatistics($game, $ratings);
            $this->rebuildRankingRows();
        });
    }

    private function rebuildGameStatistics(Game $game, array &$ratings): void
    {
        $algorithm = SystemSetting::get('ranking_algorithm', 'points');
        $kFactor = (int) SystemSetting::get('ranking_elo_k', 24);

        $matches = GameMatch::with([
            'tournament',
            'participants.tournamentParticipant.team',
            'participants.tournamentParticipant.user',
            'participants.tournamentParticipant.registration',
            'scores',
        ])
            ->whereHas('tournament', fn ($query) => $query->where('game_id', $game->id))
            ->where('status', 'completed')
            ->orderBy('completed_at')
            ->orderBy('id')
            ->get();

        $playerStats = [];
        $teamStats = [];

        $tournamentIds = $matches->pluck('tournament_id')->unique();
        $championMap = [];

        foreach (Tournament::whereIn('id', $tournamentIds)->get() as $tournament) {
            $champion = $this->championParticipant($tournament);

            if ($champion) {
                $championMap[$tournament->id] = $champion->id;
            }
        }

        $participations = TournamentParticipant::with(['registration'])
            ->whereHas('tournament', fn ($query) => $query->where('game_id', $game->id))
            ->where('status', '!=', 'withdrawn')
            ->get();

        $playerTournaments = [];
        $teamTournaments = [];

        foreach ($participations as $participant) {
            if ($participant->team_id) {
                $teamTournaments[$participant->team_id][$participant->tournament_id] = true;

                foreach ($this->rosterUserIds($participant) as $userId) {
                    $playerTournaments[$userId][$participant->tournament_id] = true;
                }
            } elseif ($participant->user_id) {
                $playerTournaments[$participant->user_id][$participant->tournament_id] = true;
            }
        }

        $isPlacementGame = $game->scoring_type === 'placement';

        $eloRatings = [];

        foreach ($matches as $match) {
            $matchParticipants = $match->participants;

            foreach ($matchParticipants as $matchParticipant) {
                $tp = $matchParticipant->tournamentParticipant;

                if (! $tp) {
                    continue;
                }

                $won = $match->winner_participant_id === $tp->id;
                $draw = (bool) ($match->metadata['is_draw'] ?? false);
                $eliminations = (int) $matchParticipant->eliminations;
                $isTournamentChampion = ($championMap[$match->tournament_id] ?? null) === $tp->id;

                if ($tp->team_id) {
                    $teamStats[$tp->team_id] ??= $this->emptyStat();
                    $team = &$teamStats[$tp->team_id];
                    $team['played']++;
                    $team['eliminations'] += $eliminations;
                    $team['tournament_wins'] += $isTournamentChampion ? 1 : 0;

                    if ($draw) {
                        $team['draws']++;
                    } elseif ($won) {
                        $team['wins']++;
                    } else {
                        $team['losses']++;
                    }

                    unset($team);

                    foreach ($this->rosterUserIds($tp) as $userId) {
                        $playerStats[$userId] ??= $this->emptyStat();
                        $player = &$playerStats[$userId];
                        $player['played']++;
                        $player['tournament_wins'] += $isTournamentChampion ? 1 : 0;

                        if ($draw) {
                            $player['draws']++;
                        } elseif ($won) {
                            $player['wins']++;
                        } else {
                            $player['losses']++;
                        }

                        unset($player);
                    }
                } else {
                    $userId = (int) $tp->user_id;
                    $playerStats[$userId] ??= $this->emptyStat();
                    $player = &$playerStats[$userId];
                    $player['played']++;
                    $player['eliminations'] += $eliminations;
                    $player['tournament_wins'] += $isTournamentChampion ? 1 : 0;

                    if ($draw) {
                        $player['draws']++;
                    } elseif ($won) {
                        $player['wins']++;
                    } else {
                        $player['losses']++;
                    }

                    unset($player);
                }
            }

            if ($algorithm === 'elo' && ! $isPlacementGame && $matchParticipants->count() === 2) {
                [$a, $b] = $matchParticipants->values()->all();
                $tpA = $a->tournamentParticipant;
                $tpB = $b->tournamentParticipant;

                if (! $tpA || ! $tpB) {
                    continue;
                }

                $keyA = $tpA->team_id ? 'team:'.$tpA->team_id : 'player:'.$tpA->user_id;
                $keyB = $tpB->team_id ? 'team:'.$tpB->team_id : 'player:'.$tpB->user_id;

                $eloRatings[$keyA] ??= 1000.0;
                $eloRatings[$keyB] ??= 1000.0;

                $expectedA = 1 / (1 + 10 ** (($eloRatings[$keyB] - $eloRatings[$keyA]) / 400));
                $scoreA = $draw ? 0.5 : ($match->winner_participant_id === $tpA->id ? 1 : 0);

                $eloRatings[$keyA] += $kFactor * ($scoreA - $expectedA);
                $eloRatings[$keyB] += $kFactor * ((1 - $scoreA) - (1 - $expectedA));
            }
        }

        PlayerStatistic::where('game_id', $game->id)->delete();
        TeamStatistic::where('game_id', $game->id)->delete();

        foreach ($playerStats as $userId => $stat) {
            $tournamentsPlayed = count($playerTournaments[$userId] ?? []);
            $points = $algorithm === 'elo'
                ? (int) round($eloRatings['player:'.$userId] ?? 1000)
                : $this->pointsFromStat($stat);

            PlayerStatistic::create([
                'user_id' => $userId,
                'game_id' => $game->id,
                'matches_played' => $stat['played'],
                'wins' => $stat['wins'],
                'losses' => $stat['losses'],
                'draws' => $stat['draws'],
                'eliminations' => $stat['eliminations'],
                'tournaments_played' => $tournamentsPlayed,
                'tournament_wins' => $stat['tournament_wins'],
                'mvp_awards' => 0,
                'points' => $points,
            ]);
        }

        foreach ($teamStats as $teamId => $stat) {
            $tournamentsPlayed = count($teamTournaments[$teamId] ?? []);
            $points = $algorithm === 'elo'
                ? (int) round($eloRatings['team:'.$teamId] ?? 1000)
                : $this->pointsFromStat($stat);

            TeamStatistic::create([
                'team_id' => $teamId,
                'game_id' => $game->id,
                'matches_played' => $stat['played'],
                'wins' => $stat['wins'],
                'losses' => $stat['losses'],
                'draws' => $stat['draws'],
                'tournaments_played' => $tournamentsPlayed,
                'tournament_wins' => $stat['tournament_wins'],
                'points' => $points,
            ]);
        }

        $ratings[$game->id] = ['elo' => $eloRatings];
    }

    private function rebuildRankingRows(): void
    {
        $previous = Ranking::all()->keyBy(fn (Ranking $ranking) => implode('|', [
            $ranking->subject_type, $ranking->subject_id, $ranking->game_id ?? 'null',
            $ranking->scope, $ranking->scope_value,
        ]));

        Ranking::query()->delete();

        $playerStats = PlayerStatistic::with(['user.profile', 'game'])->get();
        $teamStats = TeamStatistic::with(['team', 'game'])->get();

        $this->insertRankings(
            $playerStats->map(fn (PlayerStatistic $stat) => [
                'subject_type' => 'user',
                'subject_id' => $stat->user_id,
                'game_id' => $stat->game_id,
                'points' => $stat->points,
                'matches_played' => $stat->matches_played,
                'wins' => $stat->wins,
                'losses' => $stat->losses,
                'country' => $stat->user?->profile?->country,
                'scope_value' => $stat->game?->name,
            ]),
            $previous
        );

        $this->insertRankings(
            $teamStats->map(fn (TeamStatistic $stat) => [
                'subject_type' => 'team',
                'subject_id' => $stat->team_id,
                'game_id' => $stat->game_id,
                'points' => $stat->points,
                'matches_played' => $stat->matches_played,
                'wins' => $stat->wins,
                'losses' => $stat->losses,
                'country' => $stat->team?->country,
                'scope_value' => $stat->game?->name,
            ]),
            $previous
        );

        $this->rebuildCrossGameRankings($previous);
    }

    private function insertRankings(Collection $rows, Collection $previous): void
    {
        foreach ($rows->groupBy(fn (array $row) => $row['subject_type'].':'.$row['game_id']) as $group) {
            $ranked = $group->sortByDesc(fn (array $row) => [$row['points'], $row['wins']])->values();

            foreach ($ranked as $index => $row) {
                $this->storeRanking([
                    ...$row,
                    'scope' => 'game',
                    'scope_value' => '',
                    'rank' => $index + 1,
                ], $previous);
            }
        }

        foreach ($rows->groupBy(fn (array $row) => $row['subject_type']) as $type => $group) {
            $countries = $group->groupBy(fn (array $row) => $row['country'] ?: 'Unknown');

            foreach ($countries as $country => $countryRows) {
                if ($country === 'Unknown') {
                    continue;
                }

                $aggregated = $countryRows
                    ->groupBy('subject_id')
                    ->map(function (Collection $rows) {
                        $first = $rows->sortByDesc('points')->first();
                        $first['matches_played'] = (int) $rows->sum('matches_played');
                        $first['wins'] = (int) $rows->sum('wins');
                        $first['losses'] = (int) $rows->sum('losses');

                        return $first;
                    })
                    ->values();

                $ranked = $aggregated->sortByDesc(fn (array $row) => [$row['points'], $row['wins']])->values();

                foreach ($ranked as $index => $row) {
                    $this->storeRanking([
                        ...$row,
                        'game_id' => null,
                        'scope' => 'country',
                        'scope_value' => $country,
                        'rank' => $index + 1,
                    ], $previous);
                }
            }
        }
    }

    private function rebuildCrossGameRankings(Collection $previous): void
    {
        $sources = [
            'user' => [PlayerStatistic::class, 'user_id'],
            'team' => [TeamStatistic::class, 'team_id'],
        ];

        foreach ($sources as $type => [$model, $idColumn]) {
            $best = $model::selectRaw($idColumn.' as id, MAX(points) as points, SUM(matches_played) as matches, SUM(wins) as wins, SUM(losses) as losses')
                ->groupBy($idColumn)
                ->get();

            $ranked = $best->sortByDesc(fn ($row) => [$row->points, $row->wins])->values();

            foreach ($ranked as $index => $row) {
                $this->storeRanking([
                    'subject_type' => $type === 'user' ? 'user' : 'team',
                    'subject_id' => $row->id,
                    'game_id' => null,
                    'points' => (int) $row->points,
                    'matches_played' => (int) $row->matches,
                    'wins' => (int) $row->wins,
                    'losses' => (int) $row->losses,
                    'scope' => 'global',
                    'scope_value' => '',
                    'rank' => $index + 1,
                ], $previous);
            }
        }
    }

    private function storeRanking(array $data, Collection $previous): void
    {
        $key = implode('|', [
            $data['subject_type'], $data['subject_id'], $data['game_id'] ?? 'null',
            $data['scope'], $data['scope_value'],
        ]);

        $old = $previous->get($key);

        $ranking = Ranking::create([
            'subject_type' => $data['subject_type'],
            'subject_id' => $data['subject_id'],
            'game_id' => $data['game_id'],
            'scope' => $data['scope'],
            'scope_value' => $data['scope_value'],
            'points' => $data['points'],
            'rank' => $data['rank'],
            'previous_rank' => $old?->rank,
            'matches_played' => $data['matches_played'],
            'wins' => $data['wins'],
            'losses' => $data['losses'],
        ]);

        if (! $old || (int) $old->points !== (int) $ranking->points || (int) $old->rank !== (int) $ranking->rank) {
            RankingHistory::create([
                'subject_type' => $ranking->subject_type,
                'subject_id' => $ranking->subject_id,
                'game_id' => $ranking->game_id,
                'scope' => $ranking->scope,
                'scope_value' => $ranking->scope_value,
                'points' => $ranking->points,
                'rank' => $ranking->rank,
                'recorded_at' => now(),
            ]);
        }
    }

    private function rosterUserIds(TournamentParticipant $participant): array
    {
        $roster = $participant->registration?->roster['users'] ?? [];

        if ($roster) {
            return array_map('intval', $roster);
        }

        return $participant->team?->activeMembers()->pluck('user_id')->map(fn ($id) => (int) $id)->all() ?? [];
    }

    private function championParticipant(Tournament $tournament): ?TournamentParticipant
    {
        $reset = $tournament->matches()->where('bracket_type', 'reset_final')->where('status', 'completed')->latest('completed_at')->first();

        if ($reset?->winner) {
            return $reset->winner;
        }

        $grand = $tournament->matches()->where('bracket_type', 'grand_final')->where('status', 'completed')->latest('completed_at')->first();

        if ($grand?->winner) {
            return $grand->winner;
        }

        $final = $tournament->matches()
            ->whereIn('bracket_type', ['main', 'winners'])
            ->where('status', 'completed')
            ->orderByDesc('round')
            ->latest('completed_at')
            ->first();

        if ($final?->winner) {
            return $final->winner;
        }

        return $tournament->standings()->orderBy('placement')->first()?->participant;
    }

    private function emptyStat(): array
    {
        return [
            'played' => 0,
            'wins' => 0,
            'losses' => 0,
            'draws' => 0,
            'eliminations' => 0,
            'tournament_wins' => 0,
        ];
    }

    private function pointsFromStat(array $stat): int
    {
        return max(0, 1000 + ($stat['wins'] * 25) - ($stat['losses'] * 15) + ($stat['draws'] * 5) + $stat['eliminations'] + ($stat['tournament_wins'] * 100));
    }
}

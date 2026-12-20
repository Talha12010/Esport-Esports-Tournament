<?php

namespace App\Services;

use App\Enums\TournamentFormat;
use App\Models\Bracket;
use App\Models\BracketNode;
use App\Models\GameMatch;
use App\Models\MatchEvent;
use App\Models\MatchParticipant;
use App\Models\Standing;
use App\Models\Tournament;
use App\Models\TournamentGroup;
use App\Models\TournamentParticipant;
use App\Models\TournamentStage;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BracketService
{
    public function __construct(
        private readonly BracketAdvancementService $advancement,
        private readonly StandingsService $standings,
    ) {}

    public function generateForTournament(Tournament $tournament, ?int $stageId = null, array $settings = [], bool $force = false): mixed
    {
        $stage = $stageId ? $tournament->stages()->findOrFail($stageId) : null;
        $format = $stage?->format ?? $tournament->format;
        $settings = array_merge($tournament->settings ?? [], $stage?->settings ?? [], $settings);

        if ($stage === null && in_array($format, [TournamentFormat::GroupStage->value, TournamentFormat::GroupPlayoffs->value], true)) {
            $stage = $tournament->stages()->where('format', 'group_stage')->first();
        }

        $this->ensureNotGenerated($tournament, $stage?->id, $force);

        return match ($format) {
            TournamentFormat::SingleElimination->value => $this->generateSingleElimination($tournament, $stage, $this->eligibleParticipants($tournament), $settings),
            TournamentFormat::DoubleElimination->value => $this->generateDoubleElimination($tournament, $stage, $this->eligibleParticipants($tournament), $settings),
            TournamentFormat::RoundRobin->value, TournamentFormat::League->value => $this->generateRoundRobin($tournament, $stage, $this->eligibleParticipants($tournament), $settings),
            TournamentFormat::Swiss->value => $this->generateSwissFirstRound($tournament, $stage, $this->eligibleParticipants($tournament), $settings),
            TournamentFormat::GroupStage->value, TournamentFormat::GroupPlayoffs->value => $this->generateGroups($tournament, $stage, $this->eligibleParticipants($tournament), $settings),
            TournamentFormat::BattleRoyale->value => $this->generateBattleRoyale($tournament, $stage, $this->eligibleParticipants($tournament), $settings),
            default => throw ValidationException::withMessages(['format' => 'This tournament format must be set up manually.']),
        };
    }

    public function generateSingleElimination(Tournament $tournament, ?TournamentStage $stage, Collection $participants, array $settings = []): Bracket
    {
        return $this->createSingleElimination($tournament, $stage, $participants, $settings);
    }

    public function generateDoubleElimination(Tournament $tournament, ?TournamentStage $stage, Collection $participants, array $settings = []): Bracket
    {
        if ($participants->count() < 4) {
            return $this->createSingleElimination($tournament, $stage, $participants, $settings, 'double_elimination');
        }

        return DB::transaction(function () use ($tournament, $stage, $participants, $settings) {
            $size = $this->nextPowerOfTwo($participants->count());
            $k = (int) round(log($size, 2));
            $bracket = $this->createBracket($tournament, $stage, 'double_elimination', $settings);

            $wMatches = [];
            $wNodes = [];

            for ($round = 1; $round <= $k; $round++) {
                $count = intdiv($size, 2 ** $round);

                for ($position = 1; $position <= $count; $position++) {
                    $match = $this->createMatch($tournament, $stage, $settings, [
                        'round' => $round,
                        'position' => $position,
                        'bracket_type' => 'winners',
                        'label' => 'Winners '.$this->roundLabel($round, $k),
                    ]);

                    $wMatches[$round][$position] = $match;
                }
            }

            for ($round = 1; $round <= $k; $round++) {
                foreach ($wMatches[$round] as $position => $match) {
                    $sourceA = $round > 1 ? ($wNodes[$round - 1][$position * 2 - 1] ?? null) : null;
                    $sourceB = $round > 1 ? ($wNodes[$round - 1][$position * 2] ?? null) : null;

                    $wNodes[$round][$position] = BracketNode::create([
                        'bracket_id' => $bracket->id,
                        'match_id' => $match->id,
                        'round' => $round,
                        'position' => $position,
                        'bracket_type' => 'winners',
                        'label' => 'Winners '.$this->roundLabel($round, $k),
                        'source_a_node_id' => $sourceA?->id,
                        'source_b_node_id' => $sourceB?->id,
                        'source_a_type' => 'winner',
                        'source_b_type' => 'winner',
                    ]);
                }
            }

            $lMatches = [];
            $lNodes = [];

            for ($j = 1; $j <= $k - 1; $j++) {
                $count = intdiv($size, 2 ** ($j + 1));

                foreach ([2 * $j - 1, 2 * $j] as $round) {
                    for ($position = 1; $position <= $count; $position++) {
                        $match = $this->createMatch($tournament, $stage, $settings, [
                            'round' => $round,
                            'position' => $position,
                            'bracket_type' => 'losers',
                            'label' => 'Losers Round '.$round,
                        ]);

                        $lMatches[$round][$position] = $match;
                    }
                }
            }

            for ($j = 1; $j <= $k - 1; $j++) {
                $count = intdiv($size, 2 ** ($j + 1));
                $oddRound = 2 * $j - 1;
                $evenRound = 2 * $j;

                for ($position = 1; $position <= $count; $position++) {
                    if ($j === 1) {
                        $sourceA = $wNodes[1][$position * 2 - 1] ?? null;
                        $sourceB = $wNodes[1][$position * 2] ?? null;
                        $typeA = 'loser';
                        $typeB = 'loser';
                    } else {
                        $sourceA = $lNodes[$oddRound - 1][$position * 2 - 1] ?? null;
                        $sourceB = $lNodes[$oddRound - 1][$position * 2] ?? null;
                        $typeA = 'winner';
                        $typeB = 'winner';
                    }

                    $lNodes[$oddRound][$position] = BracketNode::create([
                        'bracket_id' => $bracket->id,
                        'match_id' => $lMatches[$oddRound][$position]->id,
                        'round' => $oddRound,
                        'position' => $position,
                        'bracket_type' => 'losers',
                        'label' => 'Losers Round '.$oddRound,
                        'source_a_node_id' => $sourceA?->id,
                        'source_b_node_id' => $sourceB?->id,
                        'source_a_type' => $typeA,
                        'source_b_type' => $typeB,
                    ]);

                    $lNodes[$evenRound][$position] = BracketNode::create([
                        'bracket_id' => $bracket->id,
                        'match_id' => $lMatches[$evenRound][$position]->id,
                        'round' => $evenRound,
                        'position' => $position,
                        'bracket_type' => 'losers',
                        'label' => 'Losers Round '.$evenRound,
                        'source_a_node_id' => $lNodes[$oddRound][$position]->id,
                        'source_b_node_id' => $wNodes[$j + 1][$position]?->id,
                        'source_a_type' => 'winner',
                        'source_b_type' => 'loser',
                    ]);
                }
            }

            $lastLoserRound = 2 * ($k - 1);
            $grandFinal = $this->createMatch($tournament, $stage, $settings, [
                'round' => $k + 1,
                'position' => 1,
                'bracket_type' => 'grand_final',
                'label' => 'Grand Final',
            ]);

            BracketNode::create([
                'bracket_id' => $bracket->id,
                'match_id' => $grandFinal->id,
                'round' => $k + 1,
                'position' => 1,
                'bracket_type' => 'grand_final',
                'label' => 'Grand Final',
                'source_a_node_id' => $wNodes[$k][1]->id,
                'source_b_node_id' => $lNodes[$lastLoserRound][1]->id,
                'source_a_type' => 'winner',
                'source_b_type' => 'winner',
            ]);

            $this->seedFirstRound($tournament, $wMatches[1], $participants, $size);
            $bracket->update(['generated_at' => now(), 'generated_by' => auth()->id()]);
            $this->advancement->settle($bracket);

            AuditLogger::log('tournament.bracket.generated', $bracket, ['format' => 'double_elimination']);

            return $bracket->fresh(['nodes.match.participants']);
        });
    }

    public function generateRoundRobin(Tournament $tournament, ?TournamentStage $stage, Collection $participants, array $settings = []): Bracket
    {
        return DB::transaction(function () use ($tournament, $stage, $participants, $settings) {
            if ($participants->count() < 2) {
                throw ValidationException::withMessages(['participants' => 'At least two participants are required.']);
            }

            $bracket = $this->createBracket($tournament, $stage, 'round_robin', $settings);
            $double = (bool) ($settings['double_round_robin'] ?? false);

            $this->createRoundRobinMatches(
                $tournament,
                $stage,
                null,
                $participants,
                $settings,
                $double ? 2 : 1
            );

            $bracket->update(['generated_at' => now(), 'generated_by' => auth()->id()]);
            AuditLogger::log('tournament.bracket.generated', $bracket, ['format' => 'round_robin']);

            return $bracket->fresh();
        });
    }

    public function generateSwissFirstRound(Tournament $tournament, ?TournamentStage $stage, Collection $participants, array $settings = []): Bracket
    {
        $rounds = (int) ($settings['swiss_rounds'] ?? max(3, (int) ceil(log(max(2, $participants->count()), 2))));
        $settings['swiss_rounds'] = $rounds;

        return DB::transaction(function () use ($tournament, $stage, $participants, $settings) {
            $bracket = $this->createBracket($tournament, $stage, 'swiss', $settings);
            $this->pairSwissRound($tournament, $stage, $participants, 1, $settings);
            $bracket->update(['generated_at' => now(), 'generated_by' => auth()->id()]);
            AuditLogger::log('tournament.bracket.generated', $bracket, ['format' => 'swiss']);

            return $bracket->fresh();
        });
    }

    public function generateNextSwissRound(Tournament $tournament, ?int $stageId, array $settings = []): int
    {
        $stage = $stageId ? $tournament->stages()->findOrFail($stageId) : null;
        $settings = array_merge($tournament->settings ?? [], $stage?->settings ?? [], $settings);
        $rounds = (int) ($settings['swiss_rounds'] ?? 0);

        if ($rounds < 1) {
            throw ValidationException::withMessages(['format' => 'This tournament is not configured for Swiss rounds.']);
        }

        $lastRound = (int) $tournament->matches()
            ->when($stage, fn ($query) => $query->where('stage_id', $stage->id))
            ->max('round');

        if ($lastRound >= $rounds) {
            throw ValidationException::withMessages(['rounds' => 'All configured Swiss rounds have been generated.']);
        }

        $pending = $tournament->matches()
            ->when($stage, fn ($query) => $query->where('stage_id', $stage->id))
            ->where('round', $lastRound)
            ->whereNotIn('status', ['completed', 'cancelled'])
            ->count();

        if ($pending > 0) {
            throw ValidationException::withMessages(['rounds' => 'Complete all matches in the previous round first.']);
        }

        $participants = $this->eligibleParticipants($tournament);
        $this->standings->recalculateTournament($tournament);

        return DB::transaction(function () use ($tournament, $stage, $participants, $lastRound, $settings) {
            return $this->pairSwissRound($tournament, $stage, $participants, $lastRound + 1, $settings);
        });
    }

    public function generateGroups(Tournament $tournament, ?TournamentStage $stage, Collection $participants, array $settings = []): array
    {
        return DB::transaction(function () use ($tournament, $stage, $participants, $settings) {
            $count = max(1, (int) ($settings['groups'] ?? max(2, (int) ceil($participants->count() / 4))));
            $count = min($count, max(1, intdiv(max(2, $participants->count()), 2)));

            if ($participants->count() < 2) {
                throw ValidationException::withMessages(['participants' => 'At least two participants are required.']);
            }

            $stage ??= $tournament->stages()->where('format', 'like', 'group%')->first()
                ?? TournamentStage::create([
                    'tournament_id' => $tournament->id,
                    'name' => 'Group Stage',
                    'format' => TournamentFormat::GroupStage->value,
                    'sort_order' => 1,
                    'status' => 'published',
                ]);

            if ($stage->groups()->exists()) {
                throw ValidationException::withMessages(['groups' => 'Groups have already been generated for this stage.']);
            }

            $bracket = $this->createBracket($tournament, $stage, 'group_stage', $settings);
            $groups = [];

            for ($i = 0; $i < $count; $i++) {
                $groups[] = TournamentGroup::create([
                    'tournament_id' => $tournament->id,
                    'stage_id' => $stage->id,
                    'name' => 'Group '.chr(65 + $i),
                    'sort_order' => $i + 1,
                ]);
            }

            foreach ($participants->values() as $index => $participant) {
                $block = $index % ($count * 2);
                $groupIndex = $block >= $count ? ($count * 2 - 1 - $block) : $block;

                $participant->update([
                    'stage_id' => $stage->id,
                    'group_id' => $groups[$groupIndex]->id,
                ]);
            }

            $double = (bool) ($settings['double_round_robin'] ?? false);

            foreach ($groups as $group) {
                $groupParticipants = $participants->filter(
                    fn (TournamentParticipant $participant) => $participant->group_id === $group->id
                );

                $this->createRoundRobinMatches(
                    $tournament,
                    $stage,
                    $group,
                    $groupParticipants->values(),
                    $settings,
                    $double ? 2 : 1
                );
            }

            $bracket->update(['generated_at' => now(), 'generated_by' => auth()->id()]);
            AuditLogger::log('tournament.groups.generated', $bracket, ['groups' => $count]);

            return [
                'bracket' => $bracket->fresh(),
                'groups' => $groups,
                'stage' => $stage,
            ];
        });
    }

    public function generateGroupPlayoffs(Tournament $tournament, ?int $stageId = null, array $settings = []): Bracket
    {
        $settings = array_merge($tournament->settings ?? [], $settings);
        $groupStage = $stageId
            ? $tournament->stages()->whereKey($stageId)->first()
            : $tournament->stages()->where('format', 'group_stage')->first();

        if (! $groupStage) {
            throw ValidationException::withMessages(['groups' => 'Generate a group stage before creating playoffs.']);
        }

        $pendingGroupMatches = $tournament->matches()
            ->where('stage_id', $groupStage->id)
            ->whereNotIn('status', ['completed', 'cancelled'])
            ->count();

        if ($pendingGroupMatches > 0) {
            throw ValidationException::withMessages(['groups' => 'All group matches must be completed before playoffs.']);
        }

        $qualify = max(1, (int) ($settings['qualifiers_per_group'] ?? 2));
        $groups = $groupStage->groups()->orderBy('sort_order')->get();
        $qualified = [];

        foreach ($groups as $group) {
            $this->standings->recalculateScope($tournament, $groupStage->id, $group->id);
            $standings = Standing::where('tournament_id', $tournament->id)
                ->where('group_id', $group->id)
                ->orderBy('placement')
                ->limit($qualify)
                ->get();

            $qualified[] = $standings->pluck('tournament_participant_id')->all();
        }

        $seeds = [];

        for ($place = 0; $place < $qualify; $place++) {
            foreach ($qualified as $groupSeeds) {
                if (isset($groupSeeds[$place])) {
                    $seeds[] = (int) $groupSeeds[$place];
                }
            }
        }

        $playoffStage = $tournament->stages()->where('format', 'single_elimination')->first()
            ?? TournamentStage::create([
                'tournament_id' => $tournament->id,
                'name' => 'Playoffs',
                'format' => TournamentFormat::SingleElimination->value,
                'sort_order' => $groupStage->sort_order + 1,
                'status' => 'published',
            ]);

        $participants = TournamentParticipant::whereIn('id', $seeds)
            ->get()
            ->sortBy(fn (TournamentParticipant $participant) => array_search($participant->id, $seeds, true))
            ->values();

        if (Bracket::where('tournament_id', $tournament->id)->where('stage_id', $playoffStage->id)->exists()) {
            throw ValidationException::withMessages(['playoffs' => 'Playoff bracket already exists.']);
        }

        $bracket = $this->createSingleElimination($tournament, $playoffStage, $participants, $settings, 'single_elimination');

        AuditLogger::log('tournament.playoffs.generated', $bracket, ['seeds' => $seeds]);

        return $bracket;
    }

    public function generateBattleRoyale(Tournament $tournament, ?TournamentStage $stage, Collection $participants, array $settings = []): Bracket
    {
        return DB::transaction(function () use ($tournament, $stage, $participants, $settings) {
            if ($participants->count() < 2) {
                throw ValidationException::withMessages(['participants' => 'At least two participants are required.']);
            }

            $rounds = max(1, (int) ($settings['rounds'] ?? 3));
            $bracket = $this->createBracket($tournament, $stage, 'battle_royale', array_merge($settings, ['rounds' => $rounds]));

            for ($round = 1; $round <= $rounds; $round++) {
                $match = $this->createMatch($tournament, $stage, $settings, [
                    'round' => $round,
                    'position' => 1,
                    'bracket_type' => 'battle_royale',
                    'label' => 'Round '.$round,
                ]);

                foreach ($participants->values() as $index => $participant) {
                    MatchParticipant::create([
                        'match_id' => $match->id,
                        'tournament_participant_id' => $participant->id,
                        'side' => $index + 1,
                        'status' => 'active',
                    ]);
                }

                $match->update(['status' => 'ready']);
            }

            $bracket->update(['generated_at' => now(), 'generated_by' => auth()->id()]);
            AuditLogger::log('tournament.bracket.generated', $bracket, ['format' => 'battle_royale']);

            return $bracket->fresh();
        });
    }

    public function deleteBracket(Bracket $bracket): void
    {
        DB::transaction(function () use ($bracket) {
            $matchIds = $bracket->nodes()->whereNotNull('match_id')->pluck('match_id');

            if ($matchIds->isEmpty()) {
                $matchIds = GameMatch::where('tournament_id', $bracket->tournament_id)
                    ->when(
                        $bracket->stage_id,
                        fn ($query) => $query->where('stage_id', $bracket->stage_id),
                        fn ($query) => $query->whereNull('stage_id')
                    )
                    ->where('created_at', '>=', $bracket->created_at)
                    ->pluck('id');
            }

            if ($matchIds->isEmpty()) {
                throw ValidationException::withMessages([
                    'bracket' => 'No matches were generated for this bracket.',
                ]);
            }

            $hasVerified = GameMatch::whereIn('id', $matchIds)
                ->whereHas('results', fn ($query) => $query->where('status', 'verified'))
                ->exists();

            if ($hasVerified) {
                throw ValidationException::withMessages(['bracket' => 'Results have already been verified for this bracket.']);
            }

            GameMatch::whereIn('id', $matchIds)->delete();
            $bracket->nodes()->delete();
            $bracket->delete();

            AuditLogger::log('tournament.bracket.deleted', $bracket);
        });
    }

    public function ensureResetFinalIfNeeded(GameMatch $match): ?GameMatch
    {
        if ($match->bracket_type !== 'grand_final') {
            return null;
        }

        $tournament = $match->tournament;

        if ($tournament->format !== TournamentFormat::DoubleElimination->value) {
            return null;
        }

        if (($tournament->settings['reset_final'] ?? true) === false) {
            return null;
        }

        $winningSide = $match->participants()->where('tournament_participant_id', $match->winner_participant_id)->value('side');

        if ((int) $winningSide !== 2) {
            return null;
        }

        if ($tournament->matches()->where('bracket_type', 'reset_final')->exists()) {
            return null;
        }

        return DB::transaction(function () use ($match, $tournament) {
            $node = BracketNode::where('match_id', $match->id)->first();

            $reset = $this->createMatch($tournament, $match->stage, $tournament->settings ?? [], [
                'round' => $match->round + 1,
                'position' => 1,
                'bracket_type' => 'reset_final',
                'label' => 'Grand Final Reset',
                'status' => 'ready',
            ]);

            foreach ($match->participants as $participant) {
                MatchParticipant::create([
                    'match_id' => $reset->id,
                    'tournament_participant_id' => $participant->tournament_participant_id,
                    'side' => $participant->side,
                    'status' => 'active',
                ]);
            }

            BracketNode::create([
                'bracket_id' => $node->bracket_id,
                'match_id' => $reset->id,
                'round' => $reset->round,
                'position' => 1,
                'bracket_type' => 'reset_final',
                'label' => 'Grand Final Reset',
                'source_a_node_id' => $node?->id,
                'source_a_type' => 'winner',
            ]);

            AuditLogger::log('tournament.bracket.reset_final_created', $reset, ['grand_final_id' => $match->id]);

            return $reset;
        });
    }

    private function createSingleElimination(Tournament $tournament, ?TournamentStage $stage, Collection $participants, array $settings, string $format = 'single_elimination'): Bracket
    {
        return DB::transaction(function () use ($tournament, $stage, $participants, $settings, $format) {
            if ($participants->count() < 2) {
                throw ValidationException::withMessages(['participants' => 'At least two participants are required.']);
            }

            $size = $this->nextPowerOfTwo($participants->count());
            $rounds = (int) round(log($size, 2));
            $bracket = $this->createBracket($tournament, $stage, $format, $settings);

            $matches = [];
            $nodes = [];

            for ($round = 1; $round <= $rounds; $round++) {
                $count = intdiv($size, 2 ** $round);

                for ($position = 1; $position <= $count; $position++) {
                    $matches[$round][$position] = $this->createMatch($tournament, $stage, $settings, [
                        'round' => $round,
                        'position' => $position,
                        'bracket_type' => 'main',
                        'label' => $this->roundLabel($round, $rounds),
                    ]);
                }
            }

            for ($round = 1; $round <= $rounds; $round++) {
                foreach ($matches[$round] as $position => $match) {
                    $nodes[$round][$position] = BracketNode::create([
                        'bracket_id' => $bracket->id,
                        'match_id' => $match->id,
                        'round' => $round,
                        'position' => $position,
                        'bracket_type' => 'main',
                        'label' => $this->roundLabel($round, $rounds),
                        'source_a_node_id' => $round > 1 ? ($nodes[$round - 1][$position * 2 - 1] ?? null)?->id : null,
                        'source_b_node_id' => $round > 1 ? ($nodes[$round - 1][$position * 2] ?? null)?->id : null,
                        'source_a_type' => 'winner',
                        'source_b_type' => 'winner',
                    ]);
                }
            }

            if (($settings['third_place_match'] ?? false) && $rounds >= 2) {
                $thirdPlace = $this->createMatch($tournament, $stage, $settings, [
                    'round' => $rounds,
                    'position' => 2,
                    'bracket_type' => 'third_place',
                    'label' => 'Third Place Match',
                ]);

                BracketNode::create([
                    'bracket_id' => $bracket->id,
                    'match_id' => $thirdPlace->id,
                    'round' => $rounds,
                    'position' => 2,
                    'bracket_type' => 'third_place',
                    'label' => 'Third Place Match',
                    'source_a_node_id' => $nodes[$rounds - 1][1]->id,
                    'source_b_node_id' => $nodes[$rounds - 1][2]->id,
                    'source_a_type' => 'loser',
                    'source_b_type' => 'loser',
                ]);
            }

            $this->seedFirstRound($tournament, $matches[1], $participants, $size);
            $bracket->update(['generated_at' => now(), 'generated_by' => auth()->id()]);
            $this->advancement->settle($bracket);

            AuditLogger::log('tournament.bracket.generated', $bracket, ['format' => $format, 'participants' => $participants->count()]);

            return $bracket->fresh(['nodes.match.participants']);
        });
    }

    private function createRoundRobinMatches(
        Tournament $tournament,
        ?TournamentStage $stage,
        ?TournamentGroup $group,
        Collection $participants,
        array $settings,
        int $legs = 1
    ): void {
        $ids = $participants->pluck('id')->map(fn ($id) => (int) $id)->values()->all();

        if (count($ids) < 2) {
            return;
        }

        if (count($ids) % 2 === 1) {
            $ids[] = null;
        }

        $n = count($ids);
        $rotation = $ids;
        $roundCount = $n - 1;

        for ($leg = 0; $leg < $legs; $leg++) {
            $rotation = $ids;

            for ($round = 0; $round < $roundCount; $round++) {
                $matchNumber = 0;

                for ($i = 0; $i < intdiv($n, 2); $i++) {
                    $home = $rotation[$i];
                    $away = $rotation[$n - 1 - $i];

                    if ($home === null || $away === null) {
                        continue;
                    }

                    $matchNumber++;
                    $matchRound = $round + 1 + ($leg * $roundCount);

                    $match = $this->createMatch($tournament, $stage, $settings, [
                        'round' => $matchRound,
                        'position' => $matchNumber,
                        'bracket_type' => 'main',
                        'label' => ($group ? $group->name.' ' : '').'Round '.$matchRound,
                        'group_id' => $group?->id,
                    ]);

                    $side1 = $leg === 0 ? $home : $away;
                    $side2 = $leg === 0 ? $away : $home;

                    MatchParticipant::create([
                        'match_id' => $match->id,
                        'tournament_participant_id' => $side1,
                        'side' => 1,
                        'status' => 'active',
                    ]);

                    MatchParticipant::create([
                        'match_id' => $match->id,
                        'tournament_participant_id' => $side2,
                        'side' => 2,
                        'status' => 'active',
                    ]);

                    $match->update(['status' => 'ready']);
                }

                $last = array_pop($rotation);
                array_splice($rotation, 1, 0, [$last]);
            }
        }
    }

    private function pairSwissRound(
        Tournament $tournament,
        ?TournamentStage $stage,
        Collection $participants,
        int $round,
        array $settings
    ): int {
        $existing = GameMatch::where('tournament_id', $tournament->id)
            ->when($stage, fn ($query) => $query->where('stage_id', $stage->id))
            ->where('round', $round)
            ->count();

        if ($existing > 0) {
            throw ValidationException::withMessages(['rounds' => "Round {$round} has already been generated."]);
        }

        $scores = Standing::where('tournament_id', $tournament->id)
            ->when($stage, fn ($query) => $query->where('stage_id', $stage->id))
            ->get()
            ->keyBy('tournament_participant_id');

        $pool = $participants->map(function (TournamentParticipant $participant) use ($scores) {
            $standing = $scores->get($participant->id);

            return [
                'id' => $participant->id,
                'points' => $standing?->points ?? 0,
                'wins' => $standing?->wins ?? 0,
                'seed' => $participant->seed ?? 999,
            ];
        })->sort(function (array $a, array $b) {
            return [$b['points'], $b['wins'], $a['seed']] <=> [$a['points'], $a['wins'], $b['seed']];
        })->values()->all();

        $previous = [];
        $priorMatches = GameMatch::with('participants')
            ->where('tournament_id', $tournament->id)
            ->when($stage, fn ($query) => $query->where('stage_id', $stage->id))
            ->where('round', '<', $round)
            ->get();

        foreach ($priorMatches as $match) {
            $ids = $match->participants->pluck('tournament_participant_id')->map(fn ($id) => (int) $id)->all();

            if (count($ids) === 2) {
                $previous[$ids[0]][$ids[1]] = true;
                $previous[$ids[1]][$ids[0]] = true;
            }
        }

        $byeRecipients = GameMatch::where('tournament_id', $tournament->id)
            ->when($stage, fn ($query) => $query->where('stage_id', $stage->id))
            ->get()
            ->filter(fn (GameMatch $match) => (bool) ($match->metadata['bye'] ?? false))
            ->flatMap(fn (GameMatch $match) => $match->participants->pluck('tournament_participant_id'))
            ->map(fn ($id) => (int) $id)
            ->all();

        $bye = null;

        if (count($pool) % 2 === 1) {
            for ($i = count($pool) - 1; $i >= 0; $i--) {
                if (! in_array($pool[$i]['id'], $byeRecipients, true)) {
                    $bye = $pool[$i];
                    array_splice($pool, $i, 1);
                    break;
                }
            }

            if (! $bye) {
                $bye = array_pop($pool);
            }
        }

        $created = 0;

        while (count($pool) >= 2) {
            $a = array_shift($pool);
            $candidateIndex = null;
            $fallbackIndex = null;

            foreach ($pool as $index => $b) {
                if (! isset($previous[$a['id']][$b['id']])) {
                    $candidateIndex = $index;
                    break;
                }

                $fallbackIndex ??= $index;
            }

            $index = $candidateIndex ?? $fallbackIndex ?? 0;
            $b = $pool[$index];
            array_splice($pool, $index, 1);

            $match = $this->createMatch($tournament, $stage, $settings, [
                'round' => $round,
                'position' => $created + 1,
                'bracket_type' => 'swiss',
                'label' => 'Swiss Round '.$round,
                'status' => 'ready',
            ]);

            MatchParticipant::create([
                'match_id' => $match->id,
                'tournament_participant_id' => $a['id'],
                'side' => 1,
                'status' => 'active',
            ]);

            MatchParticipant::create([
                'match_id' => $match->id,
                'tournament_participant_id' => $b['id'],
                'side' => 2,
                'status' => 'active',
            ]);

            $created++;
        }

        if ($bye) {
            $match = $this->createMatch($tournament, $stage, $settings, [
                'round' => $round,
                'position' => $created + 1,
                'bracket_type' => 'swiss',
                'label' => 'Swiss Round '.$round.' (bye)',
                'status' => 'completed',
                'metadata' => ['bye' => true],
            ]);

            MatchParticipant::create([
                'match_id' => $match->id,
                'tournament_participant_id' => $bye['id'],
                'side' => 1,
                'status' => 'active',
            ]);

            $match->update([
                'winner_participant_id' => $bye['id'],
                'completed_at' => now(),
            ]);

            MatchEvent::create([
                'match_id' => $match->id,
                'type' => 'bye',
                'payload' => ['participant_id' => $bye['id']],
            ]);
        }

        return $created + ($bye ? 1 : 0);
    }

    private function seedFirstRound(Tournament $tournament, array $matches, Collection $participants, int $size): void
    {
        $order = $this->seedOrder($size);
        $seeded = $participants->values();
        usort($matches, fn (GameMatch $a, GameMatch $b) => $a->position <=> $b->position);

        foreach ($matches as $index => $match) {
            $seedA = $order[$index * 2] ?? null;
            $seedB = $order[$index * 2 + 1] ?? null;

            $participantA = $seedA ? $seeded->get($seedA - 1) : null;
            $participantB = $seedB ? $seeded->get($seedB - 1) : null;

            if ($participantA) {
                MatchParticipant::create([
                    'match_id' => $match->id,
                    'tournament_participant_id' => $participantA->id,
                    'side' => 1,
                    'status' => 'active',
                ]);
            }

            if ($participantB) {
                MatchParticipant::create([
                    'match_id' => $match->id,
                    'tournament_participant_id' => $participantB->id,
                    'side' => 2,
                    'status' => 'active',
                ]);
            }
        }
    }

    private function seedOrder(int $size): array
    {
        if ($size <= 1) {
            return [1];
        }

        $previous = $this->seedOrder(intdiv($size, 2));
        $result = [];

        foreach ($previous as $seed) {
            $result[] = $seed;
            $result[] = $size + 1 - $seed;
        }

        return $result;
    }

    private function roundLabel(int $round, int $totalRounds): string
    {
        $remaining = $totalRounds - $round;

        return match ($remaining) {
            0 => 'Final',
            1 => 'Semifinal',
            2 => 'Quarterfinal',
            default => 'Round '.$round,
        };
    }

    private function createMatch(Tournament $tournament, ?TournamentStage $stage, array $settings, array $attributes): GameMatch
    {
        $format = $attributes['format'] ?? ($settings['best_of'] ?? 'bo1');
        $bestOf = match ($format) {
            'bo3' => 3,
            'bo5' => 5,
            'bo7' => 7,
            default => 1,
        };

        return GameMatch::create(array_merge([
            'tournament_id' => $tournament->id,
            'stage_id' => $stage?->id,
            'group_id' => null,
            'round' => 1,
            'position' => 1,
            'bracket_type' => 'main',
            'format' => $format,
            'best_of' => $bestOf,
            'timezone' => $settings['timezone'] ?? 'UTC',
            'status' => 'scheduled',
        ], $attributes, [
            'tournament_id' => $tournament->id,
            'stage_id' => $stage?->id,
        ]));
    }

    private function createBracket(Tournament $tournament, ?TournamentStage $stage, string $format, array $settings): Bracket
    {
        return Bracket::create([
            'tournament_id' => $tournament->id,
            'stage_id' => $stage?->id,
            'format' => $format,
            'settings' => $settings,
        ]);
    }

    private function eligibleParticipants(Tournament $tournament): Collection
    {
        return $tournament->participants()
            ->where('status', 'active')
            ->get()
            ->sortBy(fn (TournamentParticipant $participant) => $participant->seed ?? PHP_INT_MAX)
            ->values();
    }

    private function ensureNotGenerated(Tournament $tournament, ?int $stageId, bool $force): void
    {
        $bracket = Bracket::where('tournament_id', $tournament->id)
            ->where('stage_id', $stageId)
            ->first();

        if (! $bracket) {
            return;
        }

        if (! $force) {
            throw ValidationException::withMessages([
                'bracket' => 'A competition has already been generated for this stage.',
            ]);
        }

        $this->deleteBracket($bracket);
    }

    private function nextPowerOfTwo(int $count): int
    {
        $power = 1;

        while ($power < max(2, $count)) {
            $power *= 2;
        }

        return $power;
    }
}

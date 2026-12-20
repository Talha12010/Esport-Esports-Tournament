<?php

namespace Tests\Feature;

use App\Models\Bracket;
use App\Models\Game;
use App\Models\GameMatch;
use App\Models\MatchParticipant;
use App\Models\Tournament;
use App\Models\TournamentParticipant;
use App\Models\TournamentStage;
use App\Models\User;
use App\Services\BracketAdvancementService;
use App\Services\BracketService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class BracketEngineTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array{0: Tournament, 1: User}
     */
    private function makeTournament(string $format, int $participantCount, array $settings = []): array
    {
        $organizer = User::factory()->organizer()->create();
        $game = Game::factory()->create();

        $tournament = Tournament::factory()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
            'format' => $format,
            'participant_type' => 'solo',
            'settings' => array_merge(['best_of' => 'bo1'], $settings),
        ]);

        TournamentParticipant::factory()
            ->count($participantCount)
            ->solo()
            ->create(['tournament_id' => $tournament->id]);

        return [$tournament->fresh(), $organizer];
    }

    private function service(): BracketService
    {
        return app(BracketService::class);
    }

    public function test_single_elimination_bracket_for_eight_players(): void
    {
        [$tournament] = $this->makeTournament('single_elimination', 8);

        $bracket = $this->service()->generateForTournament($tournament);

        $this->assertInstanceOf(Bracket::class, $bracket);
        $this->assertSame(7, $tournament->matches()->count());
        $this->assertSame(4, $tournament->matches()->where('round', 1)->count());
        $this->assertSame(2, $tournament->matches()->where('round', 2)->count());
        $this->assertSame(1, $tournament->matches()->where('round', 3)->count());

        foreach ($tournament->matches()->where('round', 1)->with('participants')->get() as $match) {
            $this->assertCount(2, $match->participants);
        }
    }

    public function test_double_elimination_bracket_includes_losers_and_grand_final(): void
    {
        [$tournament] = $this->makeTournament('double_elimination', 8);

        $bracket = $this->service()->generateForTournament($tournament);

        $this->assertInstanceOf(Bracket::class, $bracket);
        $this->assertGreaterThanOrEqual(14, $tournament->matches()->count());
        $this->assertSame(7, $tournament->matches()->where('bracket_type', 'winners')->count());
        $this->assertTrue($tournament->matches()->where('bracket_type', 'losers')->exists());
        $this->assertTrue($tournament->matches()->where('bracket_type', 'grand_final')->exists());
    }

    public function test_round_robin_generates_every_pairing(): void
    {
        [$tournament] = $this->makeTournament('round_robin', 6);

        $this->service()->generateForTournament($tournament);

        $this->assertSame(15, $tournament->matches()->count());
    }

    public function test_swiss_rounds_pair_winners_after_first_round(): void
    {
        [$tournament] = $this->makeTournament('swiss', 8, ['swiss_rounds' => 3]);

        $this->service()->generateForTournament($tournament);

        $roundOne = $tournament->matches()->where('round', 1)->get();
        $this->assertCount(4, $roundOne);

        foreach ($roundOne as $match) {
            $winner = $match->participants()->value('tournament_participant_id');
            $match->update([
                'status' => 'completed',
                'winner_participant_id' => $winner,
                'completed_at' => now(),
            ]);
        }

        $created = $this->service()->generateNextSwissRound($tournament, null);

        $this->assertSame(4, $created);
        $this->assertSame(4, $tournament->matches()->where('round', 2)->count());
    }

    public function test_group_stage_and_playoffs_generation(): void
    {
        [$tournament] = $this->makeTournament('group_stage', 8, ['groups' => 2]);

        $this->service()->generateForTournament($tournament);

        $stage = TournamentStage::where('tournament_id', $tournament->id)->firstOrFail();
        $this->assertSame(2, $stage->groups()->count());
        $this->assertSame(12, $tournament->matches()->where('stage_id', $stage->id)->count());

        foreach ($tournament->matches()->where('stage_id', $stage->id)->with('participants')->get() as $match) {
            $winner = $match->participants()->value('tournament_participant_id');
            $match->update([
                'status' => 'completed',
                'winner_participant_id' => $winner,
                'completed_at' => now(),
            ]);
        }

        $playoffs = $this->service()->generateGroupPlayoffs($tournament, $stage->id);

        $this->assertSame('single_elimination', $playoffs->format);
        $this->assertSame(3, GameMatch::where('stage_id', $playoffs->stage_id)->count());
    }

    public function test_regenerating_bracket_requires_force_flag(): void
    {
        [$tournament] = $this->makeTournament('single_elimination', 4);

        $this->service()->generateForTournament($tournament);

        try {
            $this->service()->generateForTournament($tournament);
            $this->fail('Expected a validation exception when generating a bracket twice.');
        } catch (ValidationException) {
            $this->assertTrue(true);
        }

        $this->service()->generateForTournament($tournament, null, [], true);

        $this->assertSame(1, Bracket::where('tournament_id', $tournament->id)->count());
        $this->assertSame(3, $tournament->matches()->count());
    }

    public function test_advancement_moves_winner_into_next_round(): void
    {
        [$tournament, $organizer] = $this->makeTournament('single_elimination', 4);

        $this->service()->generateForTournament($tournament);

        $semiFinal = $tournament->matches()->where('round', 1)->orderBy('position')->firstOrFail();
        $winnerId = $semiFinal->participants()->value('tournament_participant_id');

        $this->assertNull(
            $semiFinal->bracketNode?->nextNode?->match?->participants()
                ->where('tournament_participant_id', $winnerId)->first()
        );

        app(BracketAdvancementService::class)->handleVerified(
            tap($semiFinal, fn (GameMatch $match) => $match->update([
                'status' => 'completed',
                'winner_participant_id' => $winnerId,
                'completed_at' => now(),
            ]))
        );

        $final = $tournament->matches()->where('round', 2)->firstOrFail();
        $this->assertTrue(
            MatchParticipant::where('match_id', $final->id)
                ->where('tournament_participant_id', $winnerId)
                ->exists()
        );
    }
}

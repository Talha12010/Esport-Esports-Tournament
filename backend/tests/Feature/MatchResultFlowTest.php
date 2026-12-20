<?php

namespace Tests\Feature;

use App\Models\Game;
use App\Models\GameMatch;
use App\Models\MatchParticipant;
use App\Models\MatchResult;
use App\Models\Standing;
use App\Models\Tournament;
use App\Models\TournamentParticipant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MatchResultFlowTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<string, mixed>
     */
    private function makeMatch(array $tournamentSettings = []): array
    {
        $organizer = User::factory()->organizer()->create();
        $game = Game::factory()->create();
        $playerA = User::factory()->player()->create();
        $playerB = User::factory()->player()->create();

        $tournament = Tournament::factory()->solo()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
            'format' => 'single_elimination',
            'settings' => array_merge(['best_of' => 'bo1'], $tournamentSettings),
        ]);

        $participantA = TournamentParticipant::factory()->solo()->create([
            'tournament_id' => $tournament->id,
            'user_id' => $playerA->id,
        ]);

        $participantB = TournamentParticipant::factory()->solo()->create([
            'tournament_id' => $tournament->id,
            'user_id' => $playerB->id,
        ]);

        $match = GameMatch::factory()->create([
            'tournament_id' => $tournament->id,
            'status' => 'ready',
        ]);

        MatchParticipant::factory()->create([
            'match_id' => $match->id,
            'tournament_participant_id' => $participantA->id,
            'side' => 1,
        ]);

        MatchParticipant::factory()->create([
            'match_id' => $match->id,
            'tournament_participant_id' => $participantB->id,
            'side' => 2,
        ]);

        return compact('organizer', 'tournament', 'match', 'playerA', 'playerB', 'participantA', 'participantB');
    }

    private function payload(array $context, int $scoreA, int $scoreB, bool $withWinner = true): array
    {
        return [
            'participants' => [
                ['participant_id' => $context['participantA']->id, 'score' => $scoreA],
                ['participant_id' => $context['participantB']->id, 'score' => $scoreB],
            ],
            'winner_participant_id' => $withWinner ? $context['participantA']->id : null,
        ];
    }

    public function test_submit_accept_verify_and_reopen_flow(): void
    {
        Notification::fake();
        $context = $this->makeMatch();
        $match = $context['match'];

        Sanctum::actingAs($context['playerA']);
        $submit = $this->postJson("/api/v1/matches/{$match->id}/result", $this->payload($context, 2, 1));

        $submit->assertCreated();
        $resultId = $submit->json('data.id');

        $this->assertSame('pending_result', $match->fresh()->status);
        $this->assertSame('submitted', MatchResult::find($resultId)->status);

        Sanctum::actingAs($context['playerB']);
        $this->postJson("/api/v1/results/{$resultId}/accept")->assertOk();

        $result = MatchResult::find($resultId);
        $this->assertSame('verified', $result->status);
        $this->assertSame($context['participantA']->id, $result->winner_participant_id);

        $match->refresh();
        $this->assertSame('completed', $match->status);
        $this->assertSame($context['participantA']->id, $match->winner_participant_id);

        $standing = Standing::where('tournament_id', $result->match->tournament_id)
            ->where('tournament_participant_id', $context['participantA']->id)
            ->firstOrFail();
        $this->assertSame(1, (int) $standing->placement);
        $this->assertSame(3, (int) $standing->points);

        Sanctum::actingAs($context['organizer']);

        $this->postJson("/api/v1/results/{$resultId}/reopen", ['reason' => 'Evidence review'])
            ->assertOk();

        $this->assertSame('reopened', MatchResult::find($resultId)->status);
        $this->assertSame('under_review', $match->fresh()->status);
        $this->assertNull($match->fresh()->winner_participant_id);

        $this->postJson("/api/v1/results/{$resultId}/verify")->assertOk();

        $this->assertSame('verified', MatchResult::find($resultId)->status);
        $this->assertSame('completed', $match->fresh()->status);
    }

    public function test_outside_user_cannot_submit_result(): void
    {
        $context = $this->makeMatch();
        $outsider = User::factory()->player()->create();

        Sanctum::actingAs($outsider);

        $this->postJson(
            "/api/v1/matches/{$context['match']->id}/result",
            $this->payload($context, 1, 0)
        )->assertForbidden();
    }

    public function test_result_must_include_every_participant(): void
    {
        $context = $this->makeMatch();

        Sanctum::actingAs($context['playerA']);

        $this->postJson("/api/v1/matches/{$context['match']->id}/result", [
            'participants' => [
                ['participant_id' => $context['participantA']->id, 'score' => 1],
            ],
        ])->assertUnprocessable();
    }

    public function test_winner_must_be_a_match_participant(): void
    {
        $context = $this->makeMatch();
        $outsiderParticipant = TournamentParticipant::factory()->solo()->create([
            'tournament_id' => $context['tournament']->id,
            'user_id' => User::factory()->player()->create()->id,
        ]);

        Sanctum::actingAs($context['playerA']);

        $this->postJson("/api/v1/matches/{$context['match']->id}/result", [
            'participants' => [
                ['participant_id' => $context['participantA']->id, 'score' => 2],
                ['participant_id' => $context['participantB']->id, 'score' => 1],
            ],
            'winner_participant_id' => $outsiderParticipant->id,
        ])->assertUnprocessable();
    }

    public function test_draw_result_is_recorded_in_standings(): void
    {
        Notification::fake();
        $context = $this->makeMatch();

        Sanctum::actingAs($context['playerA']);

        $submit = $this->postJson("/api/v1/matches/{$context['match']->id}/result", [
            'participants' => [
                ['participant_id' => $context['participantA']->id, 'score' => 1],
                ['participant_id' => $context['participantB']->id, 'score' => 1],
            ],
            'is_draw' => true,
        ]);

        $submit->assertCreated();
        $resultId = $submit->json('data.id');

        Sanctum::actingAs($context['playerB']);
        $this->postJson("/api/v1/results/{$resultId}/accept")->assertOk();

        $this->assertSame('completed', $context['match']->fresh()->status);
        $this->assertNull($context['match']->fresh()->winner_participant_id);

        $standing = Standing::where('tournament_id', $context['tournament']->id)
            ->where('tournament_participant_id', $context['participantA']->id)
            ->firstOrFail();

        $this->assertSame(1, (int) $standing->draws);
        $this->assertSame(1, (int) $standing->points);
    }

    public function test_referee_verification_can_be_required_by_settings(): void
    {
        Notification::fake();
        $context = $this->makeMatch(['require_referee_verification' => true]);

        Sanctum::actingAs($context['playerA']);
        $resultId = $this->postJson(
            "/api/v1/matches/{$context['match']->id}/result",
            $this->payload($context, 2, 0)
        )->json('data.id');

        Sanctum::actingAs($context['playerB']);
        $this->postJson("/api/v1/results/{$resultId}/accept")->assertOk();

        $this->assertSame('under_review', $context['match']->fresh()->status);

        Sanctum::actingAs($context['organizer']);
        $this->postJson("/api/v1/results/{$resultId}/verify")->assertOk();

        $this->assertSame('completed', $context['match']->fresh()->status);
    }
}

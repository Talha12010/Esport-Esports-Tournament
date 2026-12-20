<?php

namespace Tests\Feature;

use App\Models\Dispute;
use App\Models\Game;
use App\Models\GameMatch;
use App\Models\MatchParticipant;
use App\Models\Team;
use App\Models\Tournament;
use App\Models\TournamentParticipant;
use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OperationsTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<string, mixed>
     */
    private function makeMatch(): array
    {
        $organizer = User::factory()->organizer()->create();
        $game = Game::factory()->create();
        $playerA = User::factory()->player()->create();
        $playerB = User::factory()->player()->create();

        $tournament = Tournament::factory()->solo()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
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

    public function test_participant_files_dispute_and_organizer_resolves_it(): void
    {
        $context = $this->makeMatch();

        Sanctum::actingAs($context['playerA']);

        $response = $this->postJson('/api/v1/disputes', [
            'match_id' => $context['match']->id,
            'category' => 'conduct',
            'title' => 'Unsporting behaviour',
            'description' => 'Opponent used banned language during the match.',
        ]);

        $response->assertCreated();
        $disputeId = $response->json('data.id');

        Sanctum::actingAs($context['playerB']);
        $this->postJson("/api/v1/disputes/{$disputeId}/resolve", [
            'decision' => 'resolved',
            'notes' => 'Not allowed to self-resolve.',
        ])->assertForbidden();

        Sanctum::actingAs($context['organizer']);
        $this->postJson("/api/v1/disputes/{$disputeId}/resolve", [
            'decision' => 'resolved',
            'notes' => 'Warning issued.',
        ])->assertOk();

        $dispute = Dispute::findOrFail($disputeId);
        $this->assertSame('resolved', $dispute->status);
        $this->assertSame('resolved', $dispute->decision);
        $this->assertSame($context['organizer']->id, $dispute->resolved_by);
    }

    public function test_invalid_dispute_decision_is_rejected(): void
    {
        $context = $this->makeMatch();

        Sanctum::actingAs($context['playerA']);
        $disputeId = $this->postJson('/api/v1/disputes', [
            'match_id' => $context['match']->id,
            'category' => 'other',
            'title' => 'Something happened',
            'description' => 'See title.',
        ])->json('data.id');

        Sanctum::actingAs($context['organizer']);
        $this->postJson("/api/v1/disputes/{$disputeId}/resolve", [
            'decision' => 'maybe',
            'notes' => 'Invalid decision.',
        ])->assertUnprocessable();
    }

    public function test_result_dispute_marks_match_disputed(): void
    {
        $context = $this->makeMatch();

        Sanctum::actingAs($context['playerA']);
        $resultId = $this->postJson("/api/v1/matches/{$context['match']->id}/result", [
            'participants' => [
                ['participant_id' => $context['participantA']->id, 'score' => 3],
                ['participant_id' => $context['participantB']->id, 'score' => 0],
            ],
            'winner_participant_id' => $context['participantA']->id,
        ])->json('data.id');

        Sanctum::actingAs($context['playerB']);
        $this->postJson("/api/v1/results/{$resultId}/dispute", [
            'reason' => 'The score was actually 1-3.',
        ])->assertCreated();

        $this->assertSame('disputed', $context['match']->fresh()->status);
        $this->assertDatabaseHas('disputes', [
            'match_id' => $context['match']->id,
            'category' => 'match_result',
            'raised_by' => $context['playerB']->id,
        ]);
    }

    public function test_internal_dispute_notes_are_official_only(): void
    {
        $context = $this->makeMatch();

        Sanctum::actingAs($context['playerA']);
        $disputeId = $this->postJson('/api/v1/disputes', [
            'match_id' => $context['match']->id,
            'category' => 'other',
            'title' => 'Question',
            'description' => 'Please clarify.',
        ])->json('data.id');

        $this->postJson("/api/v1/disputes/{$disputeId}/messages", [
            'body' => 'Public context.',
        ])->assertCreated();

        $this->postJson("/api/v1/disputes/{$disputeId}/messages", [
            'body' => 'Hidden note.',
            'internal' => true,
        ])->assertForbidden();

        Sanctum::actingAs($context['organizer']);
        $this->postJson("/api/v1/disputes/{$disputeId}/messages", [
            'body' => 'Internal note.',
            'internal' => true,
        ])->assertCreated();

        $this->assertDatabaseHas('dispute_messages', [
            'dispute_id' => $disputeId,
            'body' => 'Internal note.',
            'is_internal' => true,
        ]);
    }

    public function test_notifications_can_be_listed_read_and_configured(): void
    {
        $user = User::factory()->player()->create();

        NotificationService::notify(
            $user,
            'registration.received',
            'Welcome',
            'Your registration was received.'
        );

        Sanctum::actingAs($user);

        $this->getJson('/api/v1/notifications/unread-count')
            ->assertOk()
            ->assertJsonPath('data.count', 1);

        $notificationId = $user->notifications()->firstOrFail()->id;

        $this->postJson("/api/v1/notifications/{$notificationId}/read")->assertOk();
        $this->assertNotNull($user->notifications()->firstOrFail()->read_at);

        $this->putJson('/api/v1/notifications/preferences', [
            'preferences' => [
                ['event' => 'registration.received', 'in_app' => false, 'email' => true, 'sms' => false],
            ],
        ])->assertOk();

        $this->assertDatabaseHas('notification_preferences', [
            'user_id' => $user->id,
            'event' => 'registration.received',
            'in_app' => false,
            'email' => true,
        ]);
    }

    public function test_user_can_follow_and_unfollow_a_team(): void
    {
        $user = User::factory()->player()->create();
        $team = Team::factory()->create();

        Sanctum::actingAs($user);

        $this->postJson('/api/v1/follows/toggle', [
            'followable_type' => 'team',
            'followable_id' => $team->id,
        ])->assertCreated()->assertJsonPath('data.following', true);

        $this->getJson("/api/v1/followers/team/{$team->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data.data');

        $this->postJson('/api/v1/follows/toggle', [
            'followable_type' => 'team',
            'followable_id' => $team->id,
        ])->assertOk()->assertJsonPath('data.following', false);

        $this->assertDatabaseMissing('follows', [
            'follower_id' => $user->id,
            'followable_id' => $team->id,
        ]);
    }
}

<?php

namespace Tests\Feature;

use App\Models\EntryFeePayment;
use App\Models\Game;
use App\Models\Team;
use App\Models\Tournament;
use App\Models\TournamentParticipant;
use App\Models\TournamentRegistration;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TournamentRegistrationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Notification::fake();
    }

    private function makeTeam(Game $game, User $owner): Team
    {
        $team = Team::factory()->create([
            'game_id' => $game->id,
            'owner_id' => $owner->id,
            'captain_id' => $owner->id,
        ]);

        $team->members()->create([
            'user_id' => $owner->id,
            'role' => 'owner',
            'is_starter' => true,
            'status' => 'active',
            'joined_at' => now(),
        ]);

        return $team;
    }

    public function test_team_registration_creates_entry_fee_and_requires_payment_before_approval(): void
    {
        $organizer = User::factory()->organizer()->create();
        $owner = User::factory()->player()->create();
        $game = Game::factory()->create(['min_roster' => 1, 'max_roster' => 10]);
        $team = $this->makeTeam($game, $owner);
        $tournament = Tournament::factory()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
            'entry_fee' => 25,
            'max_participants' => 8,
        ]);

        Sanctum::actingAs($owner);

        $response = $this->postJson("/api/v1/tournaments/{$tournament->id}/register", [
            'team_id' => $team->id,
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.payment_status', 'pending');

        $registration = TournamentRegistration::latest('id')->firstOrFail();
        $this->assertDatabaseHas('entry_fee_payments', [
            'tournament_registration_id' => $registration->id,
            'status' => 'pending',
        ]);

        Sanctum::actingAs($organizer);

        $this->postJson("/api/v1/registrations/{$registration->id}/approve")
            ->assertUnprocessable();

        $payment = EntryFeePayment::where('tournament_registration_id', $registration->id)->firstOrFail();

        $this->postJson("/api/v1/entry-fees/{$payment->id}/verify")
            ->assertOk();

        $this->assertSame('paid', $payment->fresh()->status);

        $this->postJson("/api/v1/registrations/{$registration->id}/approve")
            ->assertOk()
            ->assertJsonPath('data.status', 'approved');

        $this->assertDatabaseHas('tournament_participants', [
            'tournament_id' => $tournament->id,
            'team_id' => $team->id,
            'registration_id' => $registration->id,
        ]);
    }

    public function test_solo_registration_is_auto_approved_when_configured(): void
    {
        $organizer = User::factory()->organizer()->create();
        $game = Game::factory()->create();
        $player = User::factory()->player()->create();
        $tournament = Tournament::factory()->solo()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
            'entry_fee' => 0,
            'settings' => ['auto_approve' => true],
        ]);

        Sanctum::actingAs($player);

        $this->postJson("/api/v1/tournaments/{$tournament->id}/register")
            ->assertCreated()
            ->assertJsonPath('data.status', 'approved');

        $this->assertDatabaseHas('tournament_participants', [
            'tournament_id' => $tournament->id,
            'user_id' => $player->id,
            'participant_type' => 'user',
        ]);
    }

    public function test_duplicate_registration_is_rejected(): void
    {
        $organizer = User::factory()->organizer()->create();
        $owner = User::factory()->player()->create();
        $game = Game::factory()->create(['min_roster' => 1, 'max_roster' => 10]);
        $team = $this->makeTeam($game, $owner);
        $tournament = Tournament::factory()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
        ]);

        Sanctum::actingAs($owner);

        $this->postJson("/api/v1/tournaments/{$tournament->id}/register", ['team_id' => $team->id])
            ->assertCreated();

        $this->postJson("/api/v1/tournaments/{$tournament->id}/register", ['team_id' => $team->id])
            ->assertUnprocessable();
    }

    public function test_roster_must_contain_active_team_members(): void
    {
        $organizer = User::factory()->organizer()->create();
        $owner = User::factory()->player()->create();
        $outsider = User::factory()->player()->create();
        $game = Game::factory()->create(['min_roster' => 1, 'max_roster' => 10]);
        $team = $this->makeTeam($game, $owner);
        $tournament = Tournament::factory()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
        ]);

        Sanctum::actingAs($owner);

        $this->postJson("/api/v1/tournaments/{$tournament->id}/register", [
            'team_id' => $team->id,
            'roster' => [$owner->id, $outsider->id],
        ])->assertUnprocessable();
    }

    public function test_full_tournament_waitlists_and_promotes_with_payment(): void
    {
        $organizer = User::factory()->organizer()->create();
        $ownerOne = User::factory()->player()->create();
        $ownerTwo = User::factory()->player()->create();
        $game = Game::factory()->create(['min_roster' => 1, 'max_roster' => 10]);
        $teamOne = $this->makeTeam($game, $ownerOne);
        $teamTwo = $this->makeTeam($game, $ownerTwo);
        $tournament = Tournament::factory()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
            'max_participants' => 1,
            'entry_fee' => 10,
        ]);

        $first = TournamentRegistration::factory()->create([
            'tournament_id' => $tournament->id,
            'team_id' => $teamOne->id,
            'registered_by' => $ownerOne->id,
            'status' => 'approved',
            'payment_status' => 'not_required',
        ]);

        TournamentParticipant::factory()->create([
            'tournament_id' => $tournament->id,
            'registration_id' => $first->id,
            'team_id' => $teamOne->id,
            'participant_type' => 'team',
        ]);

        Sanctum::actingAs($ownerTwo);

        $response = $this->postJson("/api/v1/tournaments/{$tournament->id}/register", [
            'team_id' => $teamTwo->id,
        ]);

        $response->assertCreated()->assertJsonPath('data.status', 'waitlisted');

        $second = TournamentRegistration::where('team_id', $teamTwo->id)->firstOrFail();

        Sanctum::actingAs($ownerOne);
        $this->postJson("/api/v1/registrations/{$first->id}/withdraw")->assertOk();

        $second->refresh();

        $this->assertSame('pending', $second->status);
        $this->assertSame('pending', $second->payment_status);
        $this->assertDatabaseHas('entry_fee_payments', [
            'tournament_registration_id' => $second->id,
            'status' => 'pending',
        ]);
    }

    public function test_registration_is_blocked_when_not_open(): void
    {
        $organizer = User::factory()->organizer()->create();
        $game = Game::factory()->create();
        $player = User::factory()->player()->create();
        $tournament = Tournament::factory()->solo()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
            'status' => 'live',
        ]);

        Sanctum::actingAs($player);

        $this->postJson("/api/v1/tournaments/{$tournament->id}/register")
            ->assertUnprocessable();
    }
}

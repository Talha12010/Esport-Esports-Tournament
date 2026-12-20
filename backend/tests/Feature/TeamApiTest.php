<?php

namespace Tests\Feature;

use App\Models\Game;
use App\Models\Team;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TeamApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_create_a_team(): void
    {
        $game = Game::factory()->create();
        $owner = User::factory()->player()->create();
        Sanctum::actingAs($owner);

        $response = $this->postJson('/api/v1/teams', [
            'game_id' => $game->id,
            'name' => 'Phantom Wolves',
            'country' => 'Canada',
            'region' => 'NA',
            'description' => 'A brand new squad.',
        ]);

        $response->assertCreated()->assertJsonPath('data.name', 'Phantom Wolves');

        $team = Team::where('name', 'Phantom Wolves')->firstOrFail();
        $this->assertEquals($owner->id, $team->owner_id);
        $this->assertDatabaseHas('team_members', [
            'team_id' => $team->id,
            'user_id' => $owner->id,
            'role' => 'owner',
        ]);
        $this->assertDatabaseHas('team_roster_history', [
            'team_id' => $team->id,
            'action' => 'team_created',
        ]);
        $this->assertTrue($owner->fresh()->hasRole('team_owner'));
    }

    public function test_team_invitation_and_acceptance_flow(): void
    {
        $owner = User::factory()->player()->create();
        $invitee = User::factory()->player()->create();
        $team = Team::factory()->create(['owner_id' => $owner->id, 'captain_id' => $owner->id]);
        $team->members()->create([
            'user_id' => $owner->id,
            'role' => 'owner',
            'is_starter' => true,
            'status' => 'active',
            'joined_at' => now(),
        ]);

        Sanctum::actingAs($owner);

        $invite = $this->postJson("/api/v1/teams/{$team->id}/invite", ['user_id' => $invitee->id]);
        $invite->assertCreated();
        $invitationId = $invite->json('data.id');

        Sanctum::actingAs($invitee);

        $this->getJson('/api/v1/team-invitations')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->postJson("/api/v1/team-invitations/{$invitationId}/respond", ['accept' => true])
            ->assertOk();

        $this->assertDatabaseHas('team_members', [
            'team_id' => $team->id,
            'user_id' => $invitee->id,
            'status' => 'active',
        ]);
    }

    public function test_email_only_invitation_is_bound_to_the_invited_email(): void
    {
        $owner = User::factory()->player()->create();
        $intruder = User::factory()->player()->create(['email' => 'intruder@example.com']);
        $team = Team::factory()->create(['owner_id' => $owner->id, 'captain_id' => $owner->id]);
        $team->members()->create([
            'user_id' => $owner->id,
            'role' => 'owner',
            'status' => 'active',
            'joined_at' => now(),
        ]);

        Sanctum::actingAs($owner);
        $invite = $this->postJson("/api/v1/teams/{$team->id}/invite", ['email' => 'invited@example.com']);
        $invite->assertCreated();
        $invitationId = $invite->json('data.id');

        Sanctum::actingAs($intruder);
        $this->postJson("/api/v1/team-invitations/{$invitationId}/respond", ['accept' => true])
            ->assertForbidden();
    }

    public function test_removed_member_can_rejoin_team(): void
    {
        $owner = User::factory()->player()->create();
        $member = User::factory()->player()->create();
        $team = Team::factory()->create(['owner_id' => $owner->id, 'captain_id' => $owner->id]);
        $team->members()->create([
            'user_id' => $owner->id,
            'role' => 'owner',
            'status' => 'active',
            'joined_at' => now(),
        ]);
        $team->members()->create([
            'user_id' => $member->id,
            'role' => 'player',
            'status' => 'active',
            'joined_at' => now(),
        ]);

        Sanctum::actingAs($owner);
        $this->deleteJson("/api/v1/teams/{$team->id}/members/{$member->id}")
            ->assertOk();

        $this->assertDatabaseHas('team_members', [
            'team_id' => $team->id,
            'user_id' => $member->id,
            'status' => 'inactive',
        ]);

        $invite = $this->postJson("/api/v1/teams/{$team->id}/invite", ['user_id' => $member->id]);
        $invite->assertCreated();

        Sanctum::actingAs($member);
        $this->postJson("/api/v1/team-invitations/{$invite->json('data.id')}/respond", ['accept' => true])
            ->assertOk();

        $this->assertDatabaseHas('team_members', [
            'team_id' => $team->id,
            'user_id' => $member->id,
            'status' => 'active',
            'left_at' => null,
        ]);
    }

    public function test_locked_roster_prevents_invitations(): void
    {
        $owner = User::factory()->player()->create();
        $target = User::factory()->player()->create();
        $team = Team::factory()->create(['owner_id' => $owner->id, 'captain_id' => $owner->id]);

        Sanctum::actingAs($owner);

        $this->postJson("/api/v1/teams/{$team->id}/roster-lock", ['locked' => true])->assertOk();

        $this->postJson("/api/v1/teams/{$team->id}/invite", ['user_id' => $target->id])
            ->assertUnprocessable();
    }

    public function test_non_member_cannot_manage_team(): void
    {
        $owner = User::factory()->player()->create();
        $outsider = User::factory()->player()->create();
        $team = Team::factory()->create(['owner_id' => $owner->id, 'captain_id' => $owner->id]);

        Sanctum::actingAs($outsider);

        $this->patchJson("/api/v1/teams/{$team->id}", ['description' => 'Hijacked'])
            ->assertForbidden();
    }
}

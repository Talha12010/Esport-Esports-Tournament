<?php

namespace Tests\Feature;

use App\Models\Game;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_player_can_register_login_and_logout(): void
    {
        $response = $this->postJson('/api/v1/register', [
            'name' => 'New Player',
            'username' => 'newplayer',
            'email' => 'newplayer@example.com',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'country' => 'Canada',
            'region' => 'NA',
        ]);

        $response->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonStructure(['data' => ['token', 'token_type', 'user' => ['id', 'username']]]);

        $user = User::where('email', 'newplayer@example.com')->firstOrFail();
        $this->assertTrue($user->hasRole('player'));
        $this->assertNotNull($user->profile);

        $login = $this->postJson('/api/v1/login', [
            'identifier' => 'newplayer',
            'password' => 'Password123!',
        ]);

        $login->assertOk();
        $this->assertNotEmpty($login->json('data.token'));

        $me = $this->withToken($login->json('data.token'))->getJson('/api/v1/me');
        $me->assertOk()->assertJsonPath('data.username', 'newplayer');

        $this->withToken($login->json('data.token'))->postJson('/api/v1/logout')->assertOk();
    }

    public function test_login_rejects_invalid_credentials(): void
    {
        User::factory()->create(['email' => 'exists@example.com', 'password' => 'Password123!']);

        $this->postJson('/api/v1/login', [
            'identifier' => 'exists@example.com',
            'password' => 'wrong-password',
        ])->assertUnprocessable();
    }

    public function test_suspended_user_cannot_login(): void
    {
        $user = User::factory()->suspended()->create(['password' => 'Password123!']);

        $this->postJson('/api/v1/login', [
            'identifier' => $user->email,
            'password' => 'Password123!',
        ])->assertUnprocessable();
    }

    public function test_guest_cannot_access_authenticated_endpoints(): void
    {
        $this->getJson('/api/v1/me')->assertUnauthorized();
        $this->getJson('/api/v1/admin/dashboard')->assertUnauthorized();
    }

    public function test_user_can_update_profile_and_password(): void
    {
        $user = User::factory()->player()->create();
        $game = Game::factory()->create();
        Sanctum::actingAs($user);

        $this->putJson('/api/v1/players/profile', [
            'full_name' => 'John Arena',
            'country' => 'Sweden',
            'region' => 'EU',
            'preferred_game_id' => $game->id,
            'in_game_username' => 'arena_john',
            'bio' => 'Competitive player',
            'profile_visibility' => 'public',
        ])->assertOk()
            ->assertJsonPath('data.profile.full_name', 'John Arena')
            ->assertJsonPath('data.profile.in_game_username', 'arena_john');

        $this->putJson('/api/v1/me/password', [
            'current_password' => 'password',
            'password' => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ])->assertOk();

        $this->assertTrue(\Hash::check('NewPassword123!', $user->fresh()->password));
    }
}

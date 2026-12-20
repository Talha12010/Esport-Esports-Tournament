<?php

namespace Tests\Feature;

use App\Models\Game;
use App\Models\User;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EmailVerificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_registration_sends_a_verification_email(): void
    {
        Notification::fake();

        $this->postJson('/api/v1/register', [
            'name' => 'New Player',
            'username' => 'newplayer',
            'email' => 'newplayer@example.com',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])
            ->assertCreated()
            ->assertJsonPath('data.verification_required', true);

        $user = User::where('email', 'newplayer@example.com')->firstOrFail();
        $this->assertNull($user->email_verified_at);

        Notification::assertSentTo($user, VerifyEmail::class);
    }

    public function test_unverified_user_cannot_create_a_team(): void
    {
        $user = User::factory()->unverified()->player()->create();
        $game = Game::factory()->create();

        Sanctum::actingAs($user);

        $this->postJson('/api/v1/teams', [
            'game_id' => $game->id,
            'name' => 'Shadow Squad',
        ])->assertForbidden();
    }

    public function test_verified_user_can_create_a_team(): void
    {
        $user = User::factory()->player()->create();
        $game = Game::factory()->create();

        Sanctum::actingAs($user);

        $this->postJson('/api/v1/teams', [
            'game_id' => $game->id,
            'name' => 'Shadow Squad',
        ])->assertCreated();
    }

    public function test_signed_verification_link_verifies_the_email(): void
    {
        $user = User::factory()->unverified()->create();

        $url = URL::temporarySignedRoute(
            'verification.verify',
            now()->addMinutes(10),
            ['id' => $user->getKey(), 'hash' => sha1($user->getEmailForVerification())],
        );

        $this->get($url)->assertRedirect(config('app.frontend_url').'/verify-email?verified=1');

        $this->assertTrue($user->fresh()->hasVerifiedEmail());
    }

    public function test_tampered_hash_does_not_verify_the_email(): void
    {
        $user = User::factory()->unverified()->create();

        $url = URL::temporarySignedRoute(
            'verification.verify',
            now()->addMinutes(10),
            ['id' => $user->getKey(), 'hash' => sha1('wrong-address')],
        );

        $this->get($url)->assertRedirect(config('app.frontend_url').'/verify-email?verify_error=1');

        $this->assertFalse($user->fresh()->hasVerifiedEmail());
    }

    public function test_missing_signature_is_rejected_with_a_friendly_redirect(): void
    {
        $user = User::factory()->unverified()->create();

        $this->get('/email/verify/'.$user->getKey().'/'.sha1($user->getEmailForVerification()))
            ->assertRedirect(config('app.frontend_url').'/verify-email?verify_error=1');

        $this->assertFalse($user->fresh()->hasVerifiedEmail());
    }

    public function test_user_can_resend_the_verification_email(): void
    {
        Notification::fake();
        $user = User::factory()->unverified()->create();

        Sanctum::actingAs($user);

        $this->postJson('/api/v1/email/resend')
            ->assertOk()
            ->assertJsonPath('data.verification_required', true);

        Notification::assertSentTo($user, VerifyEmail::class);
    }

    public function test_resend_reports_already_verified_accounts(): void
    {
        Notification::fake();
        $user = User::factory()->create();

        Sanctum::actingAs($user);

        $this->postJson('/api/v1/email/resend')
            ->assertOk()
            ->assertJsonPath('data.verification_required', false);

        Notification::assertNotSentTo($user, VerifyEmail::class);
    }

    public function test_resend_requires_authentication(): void
    {
        $this->postJson('/api/v1/email/resend')->assertUnauthorized();
    }
}

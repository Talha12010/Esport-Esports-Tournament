<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\TwoFactorAuthenticationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TwoFactorAuthTest extends TestCase
{
    use RefreshDatabase;

    private TwoFactorAuthenticationService $twoFactor;

    protected function setUp(): void
    {
        parent::setUp();
        $this->twoFactor = app(TwoFactorAuthenticationService::class);
    }

    public function test_user_can_enable_and_confirm_two_factor_authentication(): void
    {
        $user = User::factory()->player()->create(['password' => 'Password123!']);
        Sanctum::actingAs($user);

        $enable = $this->postJson('/api/v1/two-factor/enable');
        $enable->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonStructure(['data' => ['secret', 'otpauth_uri', 'pending']]);
        $this->assertStringStartsWith('otpauth://totp/', $enable->json('data.otpauth_uri'));

        $code = $this->twoFactor->currentCode($enable->json('data.secret'));

        $confirm = $this->postJson('/api/v1/two-factor/confirm', ['code' => $code]);
        $confirm->assertCreated()->assertJsonPath('data.enabled', true);
        $this->assertCount(8, $confirm->json('data.recovery_codes'));

        $user->refresh();
        $this->assertNotNull($user->two_factor_confirmed_at);
        $this->assertNotNull($user->two_factor_recovery_codes);

        $this->getJson('/api/v1/two-factor')
            ->assertOk()
            ->assertJsonPath('data.enabled', true)
            ->assertJsonPath('data.pending', false);
    }

    public function test_confirm_rejects_an_invalid_code(): void
    {
        $user = User::factory()->player()->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/two-factor/enable')->assertCreated();

        $this->postJson('/api/v1/two-factor/confirm', ['code' => '000000'])->assertUnprocessable();

        $this->assertNull($user->refresh()->two_factor_confirmed_at);
    }

    public function test_login_is_challenged_when_two_factor_is_enabled(): void
    {
        $user = $this->createConfirmedUser();

        $response = $this->postJson('/api/v1/login', [
            'identifier' => $user->email,
            'password' => 'Password123!',
        ]);

        $response->assertOk()
            ->assertJsonPath('data.two_factor_required', true)
            ->assertJsonPath('data.expires_in', 300);
        $this->assertNotEmpty($response->json('data.two_factor_token'));
        $this->assertArrayNotHasKey('token', $response->json('data'));
    }

    public function test_two_factor_login_completes_with_authenticator_code(): void
    {
        $user = $this->createConfirmedUser();

        $challenge = $this->postJson('/api/v1/login', [
            'identifier' => $user->email,
            'password' => 'Password123!',
        ])->assertOk()->json('data.two_factor_token');

        $code = $this->twoFactor->currentCode($user->two_factor_secret);

        $login = $this->postJson('/api/v1/two-factor/login', [
            'two_factor_token' => $challenge,
            'code' => $code,
        ]);

        $login->assertOk()
            ->assertJsonStructure(['data' => ['token', 'token_type', 'user' => ['id']]]);

        $this->withToken($login->json('data.token'))->getJson('/api/v1/me')->assertOk();
        $this->assertNotNull($user->refresh()->last_login_at);
    }

    public function test_two_factor_login_accepts_a_single_use_recovery_code(): void
    {
        $user = $this->createConfirmedUser();

        $challenge = $this->postJson('/api/v1/login', [
            'identifier' => $user->email,
            'password' => 'Password123!',
        ])->assertOk()->json('data.two_factor_token');

        $recoveryCode = 'ABCDE-FGHJK';

        $login = $this->postJson('/api/v1/two-factor/login', [
            'two_factor_token' => $challenge,
            'recovery_code' => $recoveryCode,
        ]);

        $login->assertOk()->assertJsonStructure(['data' => ['token']]);

        $rechallenge = $this->postJson('/api/v1/login', [
            'identifier' => $user->email,
            'password' => 'Password123!',
        ])->assertOk()->json('data.two_factor_token');

        $this->postJson('/api/v1/two-factor/login', [
            'two_factor_token' => $rechallenge,
            'recovery_code' => $recoveryCode,
        ])->assertUnprocessable();
    }

    public function test_two_factor_login_rejects_wrong_codes_and_invalid_tokens(): void
    {
        $user = $this->createConfirmedUser();

        $challenge = $this->postJson('/api/v1/login', [
            'identifier' => $user->email,
            'password' => 'Password123!',
        ])->assertOk()->json('data.two_factor_token');

        $this->postJson('/api/v1/two-factor/login', [
            'two_factor_token' => $challenge,
            'code' => $this->twoFactor->currentCode($user->two_factor_secret) === '999999' ? '000000' : '999999',
        ])->assertUnprocessable();

        $this->postJson('/api/v1/two-factor/login', [
            'two_factor_token' => 'not-a-valid-token',
            'code' => '123456',
        ])->assertUnprocessable();

        $this->postJson('/api/v1/two-factor/login', [
            'two_factor_token' => $challenge,
        ])->assertUnprocessable();

        $this->assertNull($user->refresh()->last_login_at);
    }

    public function test_user_can_disable_two_factor_with_password(): void
    {
        $user = $this->createConfirmedUser();
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/two-factor/disable', ['password' => 'wrong-password'])
            ->assertUnprocessable();

        $this->postJson('/api/v1/two-factor/disable', ['password' => 'Password123!'])
            ->assertOk()
            ->assertJsonPath('data.enabled', false);

        $user->refresh();
        $this->assertNull($user->two_factor_secret);
        $this->assertNull($user->two_factor_confirmed_at);
        $this->assertNull($user->two_factor_recovery_codes);

        $this->postJson('/api/v1/login', [
            'identifier' => $user->email,
            'password' => 'Password123!',
        ])->assertOk()->assertJsonPath('data.two_factor_required', null);
    }

    public function test_two_factor_endpoints_require_authentication_and_setup_is_idempotent(): void
    {
        $this->getJson('/api/v1/two-factor')->assertUnauthorized();
        $this->postJson('/api/v1/two-factor/enable')->assertUnauthorized();

        $user = User::factory()->player()->create();
        Sanctum::actingAs($user);

        $first = $this->postJson('/api/v1/two-factor/enable')->assertCreated()->json('data.secret');
        $second = $this->postJson('/api/v1/two-factor/enable')->assertCreated()->json('data.secret');

        $this->assertSame($first, $second);

        $this->postJson('/api/v1/two-factor/confirm', ['code' => $this->twoFactor->currentCode($first)])->assertCreated();

        $this->postJson('/api/v1/two-factor/enable')->assertUnprocessable();
    }

    public function test_recovery_codes_can_be_regenerated_with_a_valid_code(): void
    {
        $user = User::factory()->player()->create(['password' => 'Password123!']);
        Sanctum::actingAs($user);

        $secret = $this->postJson('/api/v1/two-factor/enable')->assertCreated()->json('data.secret');
        $code = $this->twoFactor->currentCode($secret);
        $this->postJson('/api/v1/two-factor/confirm', ['code' => $code])->assertCreated();

        $regenerate = $this->postJson('/api/v1/two-factor/recovery-codes', ['code' => $this->twoFactor->currentCode($secret)]);
        $regenerate->assertOk();
        $this->assertCount(8, $regenerate->json('data.recovery_codes'));

        $this->postJson('/api/v1/two-factor/recovery-codes', ['code' => '000000'])->assertUnprocessable();
    }

    private function createConfirmedUser(): User
    {
        $user = User::factory()->player()->create(['password' => 'Password123!']);
        $user->two_factor_secret = $this->twoFactor->generateSecret();
        $user->two_factor_confirmed_at = now();
        $user->two_factor_recovery_codes = $this->twoFactor->hashRecoveryCodes(['ABCDE-FGHJK']);
        $user->save();

        return $user;
    }
}

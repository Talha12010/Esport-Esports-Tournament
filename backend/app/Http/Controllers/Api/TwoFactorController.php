<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\TwoFactorAuthenticationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class TwoFactorController extends Controller
{
    public function __construct(private TwoFactorAuthenticationService $twoFactor) {}

    public function status(Request $request): JsonResponse
    {
        $user = $request->user();

        return $this->ok([
            'enabled' => $user->two_factor_confirmed_at !== null,
            'pending' => $user->two_factor_confirmed_at === null && $user->two_factor_secret !== null,
            'confirmed_at' => $user->two_factor_confirmed_at,
        ], 'Two-factor status retrieved.');
    }

    public function enable(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->two_factor_confirmed_at !== null) {
            throw ValidationException::withMessages([
                'code' => 'Two-factor authentication is already enabled. Disable it first to switch authenticators.',
            ]);
        }

        if ($user->two_factor_secret === null) {
            $user->two_factor_secret = $this->twoFactor->generateSecret();
            $user->save();
        }

        AuditLogger::log('two_factor.setup_started', $user, [], $user);

        return $this->ok([
            'secret' => $user->two_factor_secret,
            'otpauth_uri' => $this->twoFactor->otpauthUri($user->two_factor_secret, $user->email),
            'pending' => true,
        ], 'Authenticator setup started. Confirm a code to finish.', 201);
    }

    public function confirm(Request $request): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'digits:6'],
        ]);

        $user = $request->user();

        if ($user->two_factor_confirmed_at !== null) {
            throw ValidationException::withMessages([
                'code' => 'Two-factor authentication is already enabled.',
            ]);
        }

        if ($user->two_factor_secret === null || ! $this->twoFactor->verifyCode($user->two_factor_secret, $data['code'])) {
            throw ValidationException::withMessages([
                'code' => 'That code is not valid. Check your authenticator app and try again.',
            ]);
        }

        $recoveryCodes = $this->twoFactor->generateRecoveryCodes();

        $user->two_factor_confirmed_at = now();
        $user->two_factor_recovery_codes = $this->twoFactor->hashRecoveryCodes($recoveryCodes);
        $user->save();

        AuditLogger::log('two_factor.enabled', $user, [], $user);

        return $this->ok([
            'enabled' => true,
            'recovery_codes' => $recoveryCodes,
        ], 'Two-factor authentication enabled. Store your recovery codes somewhere safe.', 201);
    }

    public function disable(Request $request): JsonResponse
    {
        $data = $request->validate([
            'password' => ['required', 'string'],
        ]);

        $user = $request->user();

        if ($user->two_factor_confirmed_at === null) {
            throw ValidationException::withMessages([
                'password' => 'Two-factor authentication is not enabled.',
            ]);
        }

        if (! Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages([
                'password' => 'The password you entered is incorrect.',
            ]);
        }

        $user->two_factor_secret = null;
        $user->two_factor_recovery_codes = null;
        $user->two_factor_confirmed_at = null;
        $user->save();

        AuditLogger::log('two_factor.disabled', $user, [], $user);

        return $this->ok(['enabled' => false], 'Two-factor authentication disabled.');
    }

    public function regenerateRecoveryCodes(Request $request): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'digits:6'],
        ]);

        $user = $request->user();

        if ($user->two_factor_confirmed_at === null || $user->two_factor_secret === null) {
            throw ValidationException::withMessages([
                'code' => 'Two-factor authentication is not enabled.',
            ]);
        }

        if (! $this->twoFactor->verifyCode($user->two_factor_secret, $data['code'])) {
            throw ValidationException::withMessages([
                'code' => 'That code is not valid. Check your authenticator app and try again.',
            ]);
        }

        $recoveryCodes = $this->twoFactor->generateRecoveryCodes();
        $user->two_factor_recovery_codes = $this->twoFactor->hashRecoveryCodes($recoveryCodes);
        $user->save();

        AuditLogger::log('two_factor.recovery_codes_regenerated', $user, [], $user);

        return $this->ok([
            'recovery_codes' => $recoveryCodes,
        ], 'New recovery codes generated. Previous codes no longer work.');
    }

    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'two_factor_token' => ['required', 'string', 'max:2000'],
            'code' => ['nullable', 'string', 'digits:6'],
            'recovery_code' => ['nullable', 'string', 'max:40'],
            'device_name' => ['nullable', 'string', 'max:80'],
        ]);

        if (($data['code'] ?? null) === null && ($data['recovery_code'] ?? null) === null) {
            throw ValidationException::withMessages([
                'code' => 'Enter the six-digit code from your authenticator app or a recovery code.',
            ]);
        }

        $payload = $this->twoFactor->openChallenge($data['two_factor_token']);

        if ($payload === null) {
            throw ValidationException::withMessages([
                'two_factor_token' => 'This verification session has expired. Please sign in again.',
            ]);
        }

        $user = User::find($payload['user_id']);

        if (! $user || ! $user->isActive()) {
            throw ValidationException::withMessages([
                'two_factor_token' => 'This account is no longer available.',
            ]);
        }

        $verified = false;

        if (($data['code'] ?? null) !== null) {
            $verified = $user->two_factor_secret !== null
                && $this->twoFactor->verifyCode($user->two_factor_secret, $data['code']);
        } elseif ($user->two_factor_recovery_codes !== null) {
            $remaining = $this->twoFactor->consumeRecoveryCode($user->two_factor_recovery_codes, $data['recovery_code']);

            if ($remaining !== null) {
                $user->two_factor_recovery_codes = $remaining;
                $user->save();
                $verified = true;
            }
        }

        if (! $verified) {
            AuditLogger::log('two_factor.failed_login', $user, [], $user);

            throw ValidationException::withMessages([
                'code' => 'That verification code is not valid.',
            ]);
        }

        $user->update(['last_login_at' => now()]);

        AuditLogger::log('auth.login', $user, ['two_factor' => true], $user);

        $token = $user->createToken($data['device_name'] ?? 'api')->plainTextToken;

        return $this->ok([
            'token' => $token,
            'token_type' => 'Bearer',
            'user' => new UserResource($user->load('profile', 'roles')),
        ], 'Authenticated.');
    }
}

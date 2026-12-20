<?php

namespace App\Http\Controllers\Api;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Models\UserProfile;
use App\Services\AuditLogger;
use App\Services\NotificationService;
use App\Services\TwoFactorAuthenticationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function __construct(private TwoFactorAuthenticationService $twoFactor) {}

    public function register(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'username' => ['required', 'alpha_dash', 'min:3', 'max:40', 'unique:users,username'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'country' => ['nullable', 'string', 'max:80'],
            'region' => ['nullable', 'string', 'max:80'],
            'preferred_game_id' => ['nullable', 'exists:games,id'],
            'gaming_platform' => ['nullable', 'string', 'max:60'],
        ]);

        $user = User::create([
            'name' => $data['name'],
            'username' => $data['username'],
            'email' => $data['email'],
            'password' => $data['password'],
            'status' => 'active',
        ]);

        UserProfile::create([
            'user_id' => $user->id,
            'full_name' => $data['name'],
            'country' => $data['country'] ?? null,
            'region' => $data['region'] ?? null,
            'preferred_game_id' => $data['preferred_game_id'] ?? null,
            'gaming_platform' => $data['gaming_platform'] ?? null,
            'in_game_username' => $data['username'],
        ]);

        $user->assignRole(UserRole::Player->value);

        $user->sendEmailVerificationNotification();

        AuditLogger::log('auth.registered', $user, [], $user);
        NotificationService::notify(
            $user,
            'account.welcome',
            'Welcome to ARENA X',
            'Your account is ready. Complete your profile and find your next tournament.',
            [],
            '/dashboard/settings'
        );

        $token = $user->createToken('api')->plainTextToken;

        return $this->ok([
            'token' => $token,
            'token_type' => 'Bearer',
            'verification_required' => ! $user->hasVerifiedEmail(),
            'user' => new UserResource($user->load('profile', 'roles')),
        ], 'Account created.', 201);
    }

    public function resendVerification(Request $request)
    {
        $user = $request->user();

        if ($user->hasVerifiedEmail()) {
            return $this->ok(['verification_required' => false], 'Your email address is already verified.');
        }

        $user->sendEmailVerificationNotification();

        AuditLogger::log('auth.verification_resent', $user, [], $user);

        return $this->ok(['verification_required' => true], 'A new verification link has been sent.');
    }

    public function login(Request $request)
    {
        $data = $request->validate([
            'identifier' => ['required', 'string'],
            'password' => ['required', 'string'],
            'device_name' => ['nullable', 'string', 'max:80'],
        ]);

        $field = filter_var($data['identifier'], FILTER_VALIDATE_EMAIL) ? 'email' : 'username';

        $user = User::where($field, $data['identifier'])->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages([
                'identifier' => __('auth.failed'),
            ]);
        }

        if (! $user->isActive()) {
            throw ValidationException::withMessages([
                'identifier' => 'This account is suspended. Contact platform support.',
            ]);
        }

        if ($user->two_factor_confirmed_at !== null) {
            AuditLogger::log('auth.two_factor_challenge', $user, [], $user);

            return $this->ok([
                'two_factor_required' => true,
                'two_factor_token' => $this->twoFactor->sealChallenge([
                    'user_id' => $user->id,
                    'expires_at' => now()->addMinutes(5)->getTimestamp(),
                ]),
                'expires_in' => 300,
            ], 'Two-factor verification required.');
        }

        $user->update(['last_login_at' => now()]);

        AuditLogger::log('auth.login', $user, [], $user);

        $token = $user->createToken($data['device_name'] ?? 'api')->plainTextToken;

        return $this->ok([
            'token' => $token,
            'token_type' => 'Bearer',
            'user' => new UserResource($user->load('profile', 'roles')),
        ], 'Authenticated.');
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()?->delete();

        AuditLogger::log('auth.logout', $request->user());

        return $this->ok(null, 'Signed out.');
    }

    public function me(Request $request)
    {
        $user = $request->user()->load([
            'profile.preferredGame',
            'roles',
            'socialLinks',
            'playerStatistics.game',
            'teams.game',
        ]);

        return $this->ok(new UserResource($user));
    }

    public function updateProfile(Request $request)
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'avatar_url' => ['nullable', 'url', 'max:500'],
            'full_name' => ['nullable', 'string', 'max:120'],
            'date_of_birth' => ['nullable', 'date', 'before:today'],
            'country' => ['nullable', 'string', 'max:80'],
            'region' => ['nullable', 'string', 'max:80'],
            'timezone' => ['nullable', 'timezone'],
            'bio' => ['nullable', 'string', 'max:1000'],
            'preferred_game_id' => ['nullable', 'exists:games,id'],
            'gaming_platform' => ['nullable', 'string', 'max:60'],
            'in_game_username' => ['nullable', 'string', 'max:80'],
            'in_game_id' => ['nullable', 'string', 'max:80'],
            'profile_visibility' => ['nullable', Rule::in(['public', 'followers', 'private'])],
        ]);

        $user = $request->user();
        $user->update(collect($data)->only(['name', 'avatar_url'])->filter(fn ($value, $key) => $key === 'name' || $value !== null)->all());

        $profileData = collect($data)->only([
            'full_name', 'date_of_birth', 'country', 'region', 'timezone', 'bio',
            'preferred_game_id', 'gaming_platform', 'in_game_username', 'in_game_id', 'profile_visibility',
        ])->all();

        $user->profile()->updateOrCreate(['user_id' => $user->id], $profileData);

        AuditLogger::log('profile.updated', $user, ['fields' => array_keys($data)]);

        return $this->ok(new UserResource($user->fresh()->load('profile', 'roles')), 'Profile updated.');
    }

    public function updatePassword(Request $request)
    {
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        if (! Hash::check($data['current_password'], $request->user()->password)) {
            throw ValidationException::withMessages([
                'current_password' => 'The current password is incorrect.',
            ]);
        }

        $request->user()->update(['password' => $data['password']]);

        $currentToken = $request->user()->currentAccessToken();
        $request->user()->tokens()->when($currentToken, fn ($query) => $query->where('id', '!=', $currentToken->id))->delete();

        AuditLogger::log('auth.password_updated', $request->user());

        return $this->ok(null, 'Password updated.');
    }
}

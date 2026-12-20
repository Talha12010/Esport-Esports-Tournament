<?php

namespace Database\Factories;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    protected static ?string $password;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $username = fake()->unique()->userName();

        return [
            'name' => fake()->name(),
            'username' => $username,
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make('password'),
            'remember_token' => Str::random(10),
            'status' => 'active',
            'avatar_url' => null,
        ];
    }

    public function unverified(): static
    {
        return $this->state(fn (array $attributes) => [
            'email_verified_at' => null,
        ]);
    }

    public function suspended(): static
    {
        return $this->state(fn (array $attributes) => [
            'status' => 'suspended',
            'suspended_at' => now(),
        ]);
    }

    public function withRole(UserRole|string $role): static
    {
        $name = $role instanceof UserRole ? $role->value : $role;

        return $this->afterCreating(function (User $user) use ($name) {
            $user->assignRole($name);
        });
    }

    public function admin(): static
    {
        return $this->withRole(UserRole::Admin);
    }

    public function organizer(): static
    {
        return $this->withRole(UserRole::Organizer);
    }

    public function referee(): static
    {
        return $this->withRole(UserRole::Referee);
    }

    public function player(): static
    {
        return $this->withRole(UserRole::Player);
    }
}

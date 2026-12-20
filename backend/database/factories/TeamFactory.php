<?php

namespace Database\Factories;

use App\Models\Game;
use App\Models\Team;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Team>
 */
class TeamFactory extends Factory
{
    public function definition(): array
    {
        $name = fake()->unique()->company();

        return [
            'owner_id' => User::factory(),
            'captain_id' => fn (array $attributes) => $attributes['owner_id'],
            'game_id' => Game::factory(),
            'name' => $name,
            'slug' => Str::slug($name).'-'.fake()->unique()->numberBetween(1, 999999),
            'country' => fake()->country(),
            'region' => fake()->randomElement(['NA', 'EU', 'APAC', 'SA']),
            'description' => fake()->sentence(10),
            'contact_email' => fake()->safeEmail(),
            'status' => 'active',
            'roster_locked' => false,
        ];
    }

    public function locked(): static
    {
        return $this->state(fn () => ['roster_locked' => true]);
    }
}

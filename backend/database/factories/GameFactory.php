<?php

namespace Database\Factories;

use App\Models\Game;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Game>
 */
class GameFactory extends Factory
{
    public function definition(): array
    {
        $name = fake()->unique()->words(2, true);

        return [
            'name' => Str::title($name),
            'slug' => Str::slug($name).'-'.fake()->unique()->numberBetween(1, 999999),
            'description' => fake()->sentence(12),
            'game_type' => 'tactical_shooter',
            'team_size' => 5,
            'min_roster' => 5,
            'max_roster' => 7,
            'platforms' => ['PC'],
            'positions' => ['Duelist', 'Controller', 'Initiator', 'Sentinel'],
            'match_types' => ['bo1', 'bo3', 'bo5'],
            'scoring_type' => 'head_to_head',
            'is_active' => true,
            'sort_order' => 0,
        ];
    }

    public function battleRoyale(): static
    {
        return $this->state(fn () => [
            'game_type' => 'battle_royale',
            'team_size' => 4,
            'min_roster' => 4,
            'max_roster' => 6,
            'scoring_type' => 'placement',
        ]);
    }

    public function inactive(): static
    {
        return $this->state(fn () => ['is_active' => false]);
    }
}

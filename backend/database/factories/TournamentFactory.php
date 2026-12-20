<?php

namespace Database\Factories;

use App\Models\Game;
use App\Models\Tournament;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Tournament>
 */
class TournamentFactory extends Factory
{
    public function definition(): array
    {
        $title = fake()->unique()->sentence(3);

        return [
            'organizer_id' => User::factory(),
            'game_id' => Game::factory(),
            'title' => rtrim($title, '.'),
            'slug' => Str::slug($title).'-'.fake()->unique()->numberBetween(1, 999999),
            'description' => fake()->paragraph(),
            'region' => 'Global',
            'platform' => 'PC',
            'category' => 'open',
            'participant_type' => 'team',
            'format' => 'single_elimination',
            'status' => 'registration_open',
            'max_participants' => 8,
            'min_participants' => 2,
            'registration_starts_at' => now()->subDay(),
            'registration_ends_at' => now()->addDays(3),
            'starts_at' => now()->addDays(5),
            'ends_at' => now()->addDays(7),
            'entry_fee' => 0,
            'currency' => 'USD',
            'prize_pool' => 1000,
            'settings' => ['best_of' => 'bo1'],
            'rules_summary' => 'Standard competitive ruleset.',
            'published_at' => now()->subDay(),
        ];
    }

    public function draft(): static
    {
        return $this->state(fn () => [
            'status' => 'draft',
            'published_at' => null,
        ]);
    }

    public function private(): static
    {
        return $this->state(fn () => [
            'status' => 'private',
            'published_at' => null,
        ]);
    }

    public function solo(): static
    {
        return $this->state(fn () => ['participant_type' => 'solo']);
    }

    public function battleRoyale(): static
    {
        return $this->state(fn () => [
            'format' => 'battle_royale',
            'participant_type' => 'squad',
        ]);
    }
}

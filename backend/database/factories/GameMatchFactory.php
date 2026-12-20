<?php

namespace Database\Factories;

use App\Models\GameMatch;
use App\Models\Tournament;
use App\Models\TournamentParticipant;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<GameMatch>
 */
class GameMatchFactory extends Factory
{
    public function definition(): array
    {
        return [
            'tournament_id' => Tournament::factory(),
            'round' => 1,
            'position' => 1,
            'bracket_type' => 'main',
            'format' => 'bo1',
            'best_of' => 1,
            'scheduled_at' => now()->addDay(),
            'timezone' => 'UTC',
            'status' => 'scheduled',
            'metadata' => [],
        ];
    }

    public function live(): static
    {
        return $this->state(fn () => [
            'status' => 'live',
            'started_at' => now(),
        ]);
    }

    public function completed(?TournamentParticipant $winner = null): static
    {
        return $this->state(fn () => [
            'status' => 'completed',
            'completed_at' => now(),
            'winner_participant_id' => $winner?->id,
        ]);
    }
}

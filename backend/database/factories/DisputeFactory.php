<?php

namespace Database\Factories;

use App\Models\Dispute;
use App\Models\Tournament;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Dispute>
 */
class DisputeFactory extends Factory
{
    public function definition(): array
    {
        return [
            'tournament_id' => Tournament::factory(),
            'raised_by' => User::factory(),
            'category' => 'match_result',
            'title' => fake()->sentence(4),
            'description' => fake()->paragraph(),
            'status' => 'submitted',
        ];
    }
}

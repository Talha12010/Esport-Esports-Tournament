<?php

namespace Database\Factories;

use App\Models\Tournament;
use App\Models\TournamentStage;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TournamentStage>
 */
class TournamentStageFactory extends Factory
{
    public function definition(): array
    {
        return [
            'tournament_id' => Tournament::factory(),
            'name' => 'Group Stage',
            'format' => 'group_stage',
            'sort_order' => 1,
            'status' => 'active',
        ];
    }
}

<?php

namespace Database\Factories;

use App\Models\GameMatch;
use App\Models\MatchParticipant;
use App\Models\TournamentParticipant;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<MatchParticipant>
 */
class MatchParticipantFactory extends Factory
{
    public function definition(): array
    {
        return [
            'match_id' => GameMatch::factory(),
            'tournament_participant_id' => TournamentParticipant::factory(),
            'side' => 1,
            'score' => 0,
            'is_winner' => false,
            'status' => 'active',
        ];
    }
}

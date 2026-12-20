<?php

namespace Database\Factories;

use App\Models\Team;
use App\Models\Tournament;
use App\Models\TournamentParticipant;
use App\Models\TournamentRegistration;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TournamentParticipant>
 */
class TournamentParticipantFactory extends Factory
{
    public function definition(): array
    {
        return [
            'tournament_id' => Tournament::factory(),
            'registration_id' => TournamentRegistration::factory(),
            'participant_type' => 'team',
            'team_id' => Team::factory(),
            'user_id' => null,
            'status' => 'active',
        ];
    }

    public function solo(): static
    {
        return $this->state(fn () => [
            'participant_type' => 'solo',
            'registration_id' => null,
            'team_id' => null,
            'user_id' => User::factory(),
        ]);
    }
}

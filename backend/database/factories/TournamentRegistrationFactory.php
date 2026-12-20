<?php

namespace Database\Factories;

use App\Enums\RegistrationStatus;
use App\Models\Team;
use App\Models\Tournament;
use App\Models\TournamentRegistration;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TournamentRegistration>
 */
class TournamentRegistrationFactory extends Factory
{
    public function definition(): array
    {
        return [
            'tournament_id' => Tournament::factory(),
            'user_id' => null,
            'team_id' => Team::factory(),
            'registered_by' => null,
            'status' => RegistrationStatus::Approved->value,
            'payment_status' => 'not_required',
        ];
    }

    public function solo(): static
    {
        return $this->state(fn () => [
            'team_id' => null,
            'user_id' => User::factory(),
        ]);
    }

    public function pending(): static
    {
        return $this->state(fn () => ['status' => RegistrationStatus::Pending->value]);
    }

    public function waitlisted(): static
    {
        return $this->state(fn () => ['status' => RegistrationStatus::Waitlisted->value]);
    }
}

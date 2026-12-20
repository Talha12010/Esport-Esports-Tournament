<?php

namespace Database\Factories;

use App\Models\Sponsor;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Sponsor>
 */
class SponsorFactory extends Factory
{
    public function definition(): array
    {
        $company = fake()->unique()->company();

        return [
            'user_id' => User::factory(),
            'company_name' => $company,
            'slug' => Str::slug($company).'-'.fake()->unique()->numberBetween(1, 999999),
            'description' => fake()->sentence(10),
            'website' => fake()->url(),
            'category' => 'brand',
            'status' => 'approved',
        ];
    }

    public function pending(): static
    {
        return $this->state(fn () => ['status' => 'pending']);
    }
}

<?php

namespace Database\Factories;

use App\Models\SubscriptionPlan;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<SubscriptionPlan>
 */
class SubscriptionPlanFactory extends Factory
{
    public function definition(): array
    {
        $name = fake()->unique()->words(2, true);

        return [
            'name' => Str::title($name),
            'slug' => Str::slug($name).'-'.fake()->unique()->numberBetween(1, 999999),
            'price' => fake()->randomElement([0, 19, 49, 99]),
            'currency' => 'USD',
            'interval' => 'monthly',
            'features' => ['Tournament hosting', 'Analytics'],
            'is_active' => true,
        ];
    }
}

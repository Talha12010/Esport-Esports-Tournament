<?php

namespace Database\Factories;

use App\Models\SponsorshipPackage;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<SponsorshipPackage>
 */
class SponsorshipPackageFactory extends Factory
{
    public function definition(): array
    {
        $name = fake()->unique()->words(2, true);

        return [
            'name' => Str::title($name),
            'slug' => Str::slug($name).'-'.fake()->unique()->numberBetween(1, 999999),
            'level' => 'gold',
            'price' => 2500,
            'currency' => 'USD',
            'benefits' => ['Logo on stream', 'Booth space'],
            'is_active' => true,
        ];
    }
}

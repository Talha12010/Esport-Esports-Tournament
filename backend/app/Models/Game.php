<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Game extends Model
{
    use HasFactory, SoftDeletes;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'platforms' => 'array',
            'positions' => 'array',
            'match_types' => 'array',
            'is_active' => 'boolean',
        ];
    }

    public function platforms(): HasMany
    {
        return $this->hasMany(GamePlatform::class);
    }

    public function scoringConfigs(): HasMany
    {
        return $this->hasMany(GameScoringConfig::class);
    }

    public function rules(): HasMany
    {
        return $this->hasMany(GameRule::class)->orderBy('sort_order');
    }

    public function playerFields(): HasMany
    {
        return $this->hasMany(GamePlayerField::class)->orderBy('sort_order');
    }

    public function tournaments(): HasMany
    {
        return $this->hasMany(Tournament::class);
    }

    public function teams(): HasMany
    {
        return $this->hasMany(Team::class);
    }

    public function defaultScoringConfig(): ?GameScoringConfig
    {
        return $this->scoringConfigs()->where('is_default', true)->first()
            ?? $this->scoringConfigs()->first();
    }
}

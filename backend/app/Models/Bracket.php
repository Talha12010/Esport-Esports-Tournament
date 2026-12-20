<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Bracket extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'settings' => 'array',
            'generated_at' => 'datetime',
        ];
    }

    public function tournament(): BelongsTo
    {
        return $this->belongsTo(Tournament::class);
    }

    public function stage(): BelongsTo
    {
        return $this->belongsTo(TournamentStage::class, 'stage_id');
    }

    public function nodes(): HasMany
    {
        return $this->hasMany(BracketNode::class)->orderBy('round')->orderBy('position');
    }

    public function matches(): HasMany
    {
        return $this->hasMany(GameMatch::class, 'tournament_id', 'tournament_id');
    }
}

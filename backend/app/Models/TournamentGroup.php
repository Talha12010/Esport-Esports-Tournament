<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TournamentGroup extends Model
{
    protected $guarded = [];

    public function tournament(): BelongsTo
    {
        return $this->belongsTo(Tournament::class);
    }

    public function stage(): BelongsTo
    {
        return $this->belongsTo(TournamentStage::class, 'stage_id');
    }

    public function participants(): HasMany
    {
        return $this->hasMany(TournamentParticipant::class, 'group_id');
    }

    public function matches(): HasMany
    {
        return $this->hasMany(GameMatch::class, 'group_id');
    }

    public function standings(): HasMany
    {
        return $this->hasMany(Standing::class, 'group_id');
    }
}

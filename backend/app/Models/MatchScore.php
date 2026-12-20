<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MatchScore extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'points' => 'decimal:2',
            'metadata' => 'array',
        ];
    }

    public function match(): BelongsTo
    {
        return $this->belongsTo(GameMatch::class, 'match_id');
    }

    public function round(): BelongsTo
    {
        return $this->belongsTo(MatchRound::class, 'match_round_id');
    }

    public function participant(): BelongsTo
    {
        return $this->belongsTo(MatchParticipant::class, 'match_participant_id');
    }
}

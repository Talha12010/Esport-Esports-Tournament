<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class MatchParticipant extends Model
{
    use HasFactory;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'is_winner' => 'boolean',
            'metadata' => 'array',
        ];
    }

    public function match(): BelongsTo
    {
        return $this->belongsTo(GameMatch::class, 'match_id');
    }

    public function tournamentParticipant(): BelongsTo
    {
        return $this->belongsTo(TournamentParticipant::class);
    }

    public function scores(): HasMany
    {
        return $this->hasMany(MatchScore::class);
    }

    public function displayName(): string
    {
        return $this->tournamentParticipant?->displayName() ?? 'Participant';
    }
}

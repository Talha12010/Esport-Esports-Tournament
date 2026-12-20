<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class GameMatch extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'matches';

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'scheduled_at' => 'datetime',
            'started_at' => 'datetime',
            'completed_at' => 'datetime',
            'room_credentials' => 'encrypted',
            'metadata' => 'array',
            'is_reset_final' => 'boolean',
            'best_of' => 'integer',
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

    public function group(): BelongsTo
    {
        return $this->belongsTo(TournamentGroup::class, 'group_id');
    }

    public function participants(): HasMany
    {
        return $this->hasMany(MatchParticipant::class, 'match_id');
    }

    public function rounds(): HasMany
    {
        return $this->hasMany(MatchRound::class, 'match_id')->orderBy('round_number');
    }

    public function scores(): HasMany
    {
        return $this->hasMany(MatchScore::class, 'match_id');
    }

    public function results(): HasMany
    {
        return $this->hasMany(MatchResult::class, 'match_id')->latest();
    }

    public function latestResult(): HasOne
    {
        return $this->hasOne(MatchResult::class, 'match_id')->latestOfMany();
    }

    public function evidence(): HasMany
    {
        return $this->hasMany(MatchEvidence::class, 'match_id');
    }

    public function referees(): HasMany
    {
        return $this->hasMany(MatchReferee::class, 'match_id');
    }

    public function referee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'referee_id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(MatchEvent::class, 'match_id')->latest();
    }

    public function messages(): HasMany
    {
        return $this->hasMany(MatchMessage::class, 'match_id')->oldest();
    }

    public function winner(): BelongsTo
    {
        return $this->belongsTo(TournamentParticipant::class, 'winner_participant_id');
    }

    public function nextMatch(): BelongsTo
    {
        return $this->belongsTo(self::class, 'next_match_id');
    }

    public function bracketNode(): HasOne
    {
        return $this->hasOne(BracketNode::class, 'match_id');
    }

    public function disagreements(): HasMany
    {
        return $this->hasMany(Dispute::class, 'match_id');
    }

    public function isEditable(): bool
    {
        return ! in_array($this->status, ['completed', 'cancelled'], true);
    }

    public function participantForUser(int $userId): ?MatchParticipant
    {
        return $this->participants->first(function (MatchParticipant $participant) use ($userId) {
            $tp = $participant->tournamentParticipant;

            if (! $tp) {
                return false;
            }

            if ($tp->user_id === $userId) {
                return true;
            }

            return $tp->team_id && $tp->team && $tp->team->activeMembers()->where('user_id', $userId)->exists();
        });
    }

    public function isParticipant(int $userId): bool
    {
        return $this->participantForUser($userId) !== null;
    }

    public function canViewCredentials(User $user): bool
    {
        if ($user->isAdministrator() || $user->isReferee() || $this->referee_id === $user->id) {
            return true;
        }

        if ($this->tournament->organizer_id === $user->id) {
            return true;
        }

        return $this->isParticipant($user->id);
    }
}

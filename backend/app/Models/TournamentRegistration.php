<?php

namespace App\Models;

use App\Enums\RegistrationStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TournamentRegistration extends Model
{
    use HasFactory;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'roster' => 'array',
            'reviewed_at' => 'datetime',
        ];
    }

    public function tournament(): BelongsTo
    {
        return $this->belongsTo(Tournament::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function team(): BelongsTo
    {
        return $this->belongsTo(Team::class);
    }

    public function registeredBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'registered_by');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function entryFeePayment(): \Illuminate\Database\Eloquent\Relations\HasOne
    {
        return $this->hasOne(EntryFeePayment::class);
    }

    public function participant(): \Illuminate\Database\Eloquent\Relations\HasOne
    {
        return $this->hasOne(TournamentParticipant::class, 'registration_id');
    }

    public function isApproved(): bool
    {
        return $this->status === RegistrationStatus::Approved->value;
    }

    public function participantData(): array
    {
        return [
            'participant_type' => $this->team_id ? 'team' : 'user',
            'user_id' => $this->user_id,
            'team_id' => $this->team_id,
            'seed' => $this->seed,
        ];
    }
}

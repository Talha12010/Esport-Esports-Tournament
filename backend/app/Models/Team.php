<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Team extends Model
{
    use HasFactory, SoftDeletes;

    protected $guarded = [];

    public function resolveRouteBinding($value, $field = null): ?self
    {
        return $this->where('slug', $value)
            ->orWhere($this->getKeyName(), $value)
            ->first();
    }

    protected function casts(): array
    {
        return [
            'socials' => 'array',
            'roster_locked' => 'boolean',
        ];
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function captain(): BelongsTo
    {
        return $this->belongsTo(User::class, 'captain_id');
    }

    public function game(): BelongsTo
    {
        return $this->belongsTo(Game::class);
    }

    public function members(): HasMany
    {
        return $this->hasMany(TeamMember::class);
    }

    public function activeMembers(): HasMany
    {
        return $this->members()->whereIn('status', ['active', 'benched'])->whereNull('left_at');
    }

    public function players(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'team_members')
            ->withPivot(['role', 'status', 'is_starter', 'position', 'jersey_number'])
            ->withTimestamps();
    }

    public function invitations(): HasMany
    {
        return $this->hasMany(TeamInvitation::class);
    }

    public function applications(): HasMany
    {
        return $this->hasMany(TeamApplication::class);
    }

    public function rosterHistory(): HasMany
    {
        return $this->hasMany(TeamRosterHistory::class);
    }

    public function achievements(): HasMany
    {
        return $this->hasMany(TeamAchievement::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(TeamMessage::class);
    }

    public function registrations(): HasMany
    {
        return $this->hasMany(TournamentRegistration::class);
    }

    public function participants(): HasMany
    {
        return $this->hasMany(TournamentParticipant::class);
    }

    public function statistics(): HasMany
    {
        return $this->hasMany(TeamStatistic::class);
    }

    public function followers(): MorphMany
    {
        return $this->morphMany(Follow::class, 'followable');
    }

    public function isMember(int $userId): bool
    {
        return $this->activeMembers()->where('user_id', $userId)->exists();
    }

    public function canManage(int $userId): bool
    {
        return $this->owner_id === $userId || $this->captain_id === $userId;
    }
}

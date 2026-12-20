<?php

namespace App\Models;

use App\Enums\TournamentFormat;
use App\Enums\TournamentStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Tournament extends Model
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
            'registration_starts_at' => 'datetime',
            'registration_ends_at' => 'datetime',
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'entry_fee' => 'decimal:2',
            'prize_pool' => 'decimal:2',
            'prize_distribution' => 'array',
            'settings' => 'array',
            'is_featured' => 'boolean',
            'published_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    public function organizer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'organizer_id');
    }

    public function game(): BelongsTo
    {
        return $this->belongsTo(Game::class);
    }

    public function scoringConfig(): BelongsTo
    {
        return $this->belongsTo(GameScoringConfig::class, 'scoring_config_id');
    }

    public function stages(): HasMany
    {
        return $this->hasMany(TournamentStage::class)->orderBy('sort_order');
    }

    public function groups(): HasMany
    {
        return $this->hasMany(TournamentGroup::class);
    }

    public function registrations(): HasMany
    {
        return $this->hasMany(TournamentRegistration::class);
    }

    public function participants(): HasMany
    {
        return $this->hasMany(TournamentParticipant::class);
    }

    public function rules(): HasMany
    {
        return $this->hasMany(TournamentRule::class)->orderBy('sort_order');
    }

    public function announcements(): HasMany
    {
        return $this->hasMany(TournamentAnnouncement::class)->latest();
    }

    public function prizeDistributions(): HasMany
    {
        return $this->hasMany(TournamentPrizeDistribution::class)->orderBy('placement');
    }

    public function sponsors(): HasMany
    {
        return $this->hasMany(TournamentSponsor::class);
    }

    public function matches(): HasMany
    {
        return $this->hasMany(GameMatch::class, 'tournament_id');
    }

    public function brackets(): HasMany
    {
        return $this->hasMany(Bracket::class);
    }

    public function standings(): HasMany
    {
        return $this->hasMany(Standing::class);
    }

    public function disputes(): HasMany
    {
        return $this->hasMany(Dispute::class);
    }

    public function streams(): HasMany
    {
        return $this->hasMany(Stream::class);
    }

    public function overlays(): HasMany
    {
        return $this->hasMany(BroadcastOverlay::class);
    }

    public function followers(): MorphMany
    {
        return $this->morphMany(Follow::class, 'followable');
    }

    public function approvedParticipants(): HasMany
    {
        return $this->participants()->where('status', '!=', 'withdrawn');
    }

    public function isRegistrationOpen(): bool
    {
        if ($this->status !== TournamentStatus::RegistrationOpen->value) {
            return false;
        }

        $now = now();

        return (! $this->registration_starts_at || $this->registration_starts_at->lte($now))
            && (! $this->registration_ends_at || $this->registration_ends_at->gte($now));
    }

    public function isFull(): bool
    {
        return $this->participants()->whereNotIn('status', ['withdrawn'])->count() >= $this->max_participants;
    }

    public function hasGroupStage(): bool
    {
        return in_array($this->format, [
            TournamentFormat::GroupStage->value,
            TournamentFormat::GroupPlayoffs->value,
        ], true);
    }

    public function scoringConfigData(): array
    {
        return $this->scoringConfig?->config ?? $this->game?->defaultScoringConfig()?->config ?? [];
    }
}

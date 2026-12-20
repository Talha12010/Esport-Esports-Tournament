<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserProfile extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'date_of_birth' => 'date',
            'settings' => 'array',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function preferredGame(): BelongsTo
    {
        return $this->belongsTo(Game::class, 'preferred_game_id');
    }

    public function isPublic(): bool
    {
        return $this->profile_visibility === 'public';
    }
}

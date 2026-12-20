<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BracketNode extends Model
{
    protected $guarded = [];

    public function bracket(): BelongsTo
    {
        return $this->belongsTo(Bracket::class);
    }

    public function match(): BelongsTo
    {
        return $this->belongsTo(GameMatch::class, 'match_id');
    }

    public function nextNode(): BelongsTo
    {
        return $this->belongsTo(self::class, 'next_node_id');
    }

    public function sourceA(): BelongsTo
    {
        return $this->belongsTo(self::class, 'source_a_node_id');
    }

    public function sourceB(): BelongsTo
    {
        return $this->belongsTo(self::class, 'source_b_node_id');
    }

    public function advancements(): HasMany
    {
        return $this->hasMany(BracketAdvancement::class);
    }
}

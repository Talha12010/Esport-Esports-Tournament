<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RankingHistory extends Model
{
    protected $table = 'ranking_history';

    protected $guarded = [];

    protected function casts(): array
    {
        return ['recorded_at' => 'datetime'];
    }
}

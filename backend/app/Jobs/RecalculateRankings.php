<?php

namespace App\Jobs;

use App\Services\RankingService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class RecalculateRankings implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function handle(RankingService $rankings): void
    {
        $rankings->rebuildAll();
    }
}

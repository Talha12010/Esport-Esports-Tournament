<?php

namespace App\Events;

use App\Models\GameMatch;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ResultUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public GameMatch $match, public string $status, public array $data = [])
    {
    }

    public function broadcastOn(): array
    {
        return [
            new Channel('match.'.$this->match->id),
            new Channel('tournament.'.$this->match->tournament_id),
        ];
    }

    public function broadcastAs(): string
    {
        return 'result.updated';
    }

    public function broadcastWith(): array
    {
        return array_merge([
            'match_id' => $this->match->id,
            'status' => $this->status,
            'match_status' => $this->match->status,
        ], $this->data);
    }
}

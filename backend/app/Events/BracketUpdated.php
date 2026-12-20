<?php

namespace App\Events;

use App\Models\Bracket;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class BracketUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public Bracket $bracket, public string $event = 'updated')
    {
    }

    public function broadcastOn(): array
    {
        return [new Channel('tournament.'.$this->bracket->tournament_id)];
    }

    public function broadcastAs(): string
    {
        return 'bracket.updated';
    }

    public function broadcastWith(): array
    {
        return [
            'bracket_id' => $this->bracket->id,
            'tournament_id' => $this->bracket->tournament_id,
            'stage_id' => $this->bracket->stage_id,
            'format' => $this->bracket->format,
        ];
    }
}

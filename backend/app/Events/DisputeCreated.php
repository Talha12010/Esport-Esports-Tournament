<?php

namespace App\Events;

use App\Models\Dispute;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class DisputeCreated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public Dispute $dispute)
    {
    }

    public function broadcastOn(): array
    {
        $channels = [new PrivateChannel('App.Models.User.'.$this->dispute->raised_by)];

        if ($this->dispute->assigned_to) {
            $channels[] = new PrivateChannel('App.Models.User.'.$this->dispute->assigned_to);
        }

        return $channels;
    }

    public function broadcastAs(): string
    {
        return 'dispute.created';
    }

    public function broadcastWith(): array
    {
        return [
            'dispute_id' => $this->dispute->id,
            'title' => $this->dispute->title,
            'status' => $this->dispute->status,
            'match_id' => $this->dispute->match_id,
        ];
    }
}

<?php

namespace App\Events;

use App\Models\GameMatch;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class MatchUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public GameMatch $match, public string $event = 'updated', public array $extra = [])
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
        return 'match.'.$this->event;
    }

    public function broadcastWith(): array
    {
        $this->match->loadMissing(['participants.tournamentParticipant.team', 'participants.tournamentParticipant.user', 'tournament']);

        return array_merge([
            'match_id' => $this->match->id,
            'tournament_id' => $this->match->tournament_id,
            'status' => $this->match->status,
            'winner_participant_id' => $this->match->winner_participant_id,
            'participants' => $this->match->participants->map(fn ($participant) => [
                'id' => $participant->id,
                'name' => $participant->displayName(),
                'side' => $participant->side,
                'score' => $participant->score,
                'placement' => $participant->placement,
                'eliminations' => $participant->eliminations,
                'is_winner' => $participant->is_winner,
            ])->values()->all(),
        ], $this->extra);
    }
}

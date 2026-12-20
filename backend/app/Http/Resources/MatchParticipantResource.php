<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MatchParticipantResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'match_id' => $this->match_id,
            'tournament_participant_id' => $this->tournament_participant_id,
            'side' => $this->side,
            'score' => $this->score,
            'placement' => $this->placement,
            'eliminations' => $this->eliminations,
            'is_winner' => $this->is_winner,
            'status' => $this->status,
            'name' => $this->displayName(),
            'tournament_participant' => new TournamentParticipantResource($this->whenLoaded('tournamentParticipant')),
            'scores' => $this->whenLoaded('scores'),
        ];
    }
}

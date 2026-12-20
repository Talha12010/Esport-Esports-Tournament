<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TournamentParticipantResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'tournament_id' => $this->tournament_id,
            'registration_id' => $this->registration_id,
            'participant_type' => $this->participant_type,
            'user_id' => $this->user_id,
            'team_id' => $this->team_id,
            'seed' => $this->seed,
            'status' => $this->status,
            'team' => new TeamResource($this->whenLoaded('team')),
            'user' => new UserResource($this->whenLoaded('user')),
            'registration' => new TournamentRegistrationResource($this->whenLoaded('registration')),
            'created_at' => $this->created_at,
        ];
    }
}

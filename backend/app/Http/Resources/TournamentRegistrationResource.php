<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TournamentRegistrationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'tournament_id' => $this->tournament_id,
            'user_id' => $this->user_id,
            'team_id' => $this->team_id,
            'registered_by' => $this->registered_by,
            'status' => $this->status,
            'seed' => $this->seed,
            'roster' => $this->roster,
            'payment_status' => $this->payment_status,
            'notes' => $this->notes,
            'reviewed_by' => $this->reviewed_by,
            'reviewed_at' => $this->reviewed_at,
            'tournament' => new TournamentResource($this->whenLoaded('tournament')),
            'user' => new UserResource($this->whenLoaded('user')),
            'team' => new TeamResource($this->whenLoaded('team')),
            'entry_fee_payment' => $this->whenLoaded('entryFeePayment'),
            'created_at' => $this->created_at,
        ];
    }
}

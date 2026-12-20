<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TeamMemberResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'user' => new UserResource($this->whenLoaded('user')),
            'role' => $this->role,
            'position' => $this->position,
            'jersey_number' => $this->jersey_number,
            'is_starter' => $this->is_starter,
            'status' => $this->status,
            'joined_at' => $this->joined_at,
        ];
    }
}

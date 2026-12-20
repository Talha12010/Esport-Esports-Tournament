<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RankingResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'subject_type' => $this->subject_type,
            'subject_id' => $this->subject_id,
            'game_id' => $this->game_id,
            'scope' => $this->scope,
            'scope_value' => $this->scope_value,
            'points' => $this->points,
            'rank' => $this->rank,
            'previous_rank' => $this->previous_rank,
            'matches_played' => $this->matches_played,
            'wins' => $this->wins,
            'losses' => $this->losses,
            'game' => new GameResource($this->whenLoaded('game')),
            'subject' => $this->whenLoaded('subject', fn () => $this->subject_type === 'team'
                ? new TeamResource($this->subject)
                : new UserResource($this->subject)),
        ];
    }
}

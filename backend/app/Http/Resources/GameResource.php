<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GameResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'logo_url' => $this->logo_url,
            'banner_url' => $this->banner_url,
            'description' => $this->description,
            'game_type' => $this->game_type,
            'team_size' => $this->team_size,
            'min_roster' => $this->min_roster,
            'max_roster' => $this->max_roster,
            'platforms' => $this->platforms,
            'positions' => $this->positions,
            'match_types' => $this->match_types,
            'scoring_type' => $this->scoring_type,
            'is_active' => $this->is_active,
            'scoring_configs' => $this->whenLoaded('scoringConfigs'),
            'rules' => $this->whenLoaded('rules'),
            'player_fields' => $this->whenLoaded('playerFields'),
            'tournaments_count' => $this->whenCounted('tournaments'),
            'created_at' => $this->created_at,
        ];
    }
}

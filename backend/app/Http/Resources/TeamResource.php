<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TeamResource extends JsonResource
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
            'country' => $this->country,
            'region' => $this->region,
            'socials' => $this->socials,
            'status' => $this->status,
            'roster_locked' => $this->roster_locked,
            'game' => new GameResource($this->whenLoaded('game')),
            'owner' => new UserResource($this->whenLoaded('owner')),
            'captain' => new UserResource($this->whenLoaded('captain')),
            'members' => TeamMemberResource::collection($this->whenLoaded('activeMembers')),
            'all_members' => TeamMemberResource::collection($this->whenLoaded('members')),
            'achievements' => $this->whenLoaded('achievements'),
            'statistics' => $this->whenLoaded('statistics'),
            'registrations' => TournamentRegistrationResource::collection($this->whenLoaded('registrations')),
            'members_count' => $this->whenCounted('activeMembers'),
            'created_at' => $this->created_at,
        ];
    }
}

<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $viewer = $request->user();
        $isSelf = $viewer && $viewer->id === $this->id;
        $isAdmin = $viewer && $viewer->isAdministrator();

        return [
            'id' => $this->id,
            'name' => $this->name,
            'username' => $this->username,
            'email' => $this->when($isSelf || $isAdmin, $this->email),
            'avatar_url' => $this->avatar_url,
            'status' => $this->status,
            'email_verified' => (bool) $this->email_verified_at,
            'two_factor_enabled' => $this->when($isSelf, (bool) $this->two_factor_confirmed_at),
            'roles' => $this->whenLoaded('roles', fn () => $this->roles->pluck('name')),
            'profile' => $this->whenLoaded('profile'),
            'teams' => TeamResource::collection($this->whenLoaded('teams')),
            'player_statistics' => $this->whenLoaded('playerStatistics'),
            'created_at' => $this->created_at,
            'last_login_at' => $this->when($isSelf || $isAdmin, $this->last_login_at),
        ];
    }
}

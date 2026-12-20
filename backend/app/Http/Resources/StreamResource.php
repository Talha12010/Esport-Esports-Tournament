<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StreamResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'tournament_id' => $this->tournament_id,
            'match_id' => $this->match_id,
            'provider' => $this->provider,
            'title' => $this->title,
            'url' => $this->url,
            'embed_url' => $this->embed_url,
            'thumbnail_url' => $this->thumbnail_url,
            'scheduled_at' => $this->scheduled_at,
            'started_at' => $this->started_at,
            'ended_at' => $this->ended_at,
            'status' => $this->status,
            'meta' => $this->meta,
            'tournament' => new TournamentResource($this->whenLoaded('tournament')),
            'match' => new MatchResource($this->whenLoaded('match')),
            'created_at' => $this->created_at,
        ];
    }
}

<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TournamentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'organizer_id' => $this->organizer_id,
            'game_id' => $this->game_id,
            'title' => $this->title,
            'slug' => $this->slug,
            'description' => $this->description,
            'logo_url' => $this->logo_url,
            'banner_url' => $this->banner_url,
            'region' => $this->region,
            'platform' => $this->platform,
            'category' => $this->category,
            'participant_type' => $this->participant_type,
            'format' => $this->format,
            'status' => $this->status,
            'max_participants' => $this->max_participants,
            'min_participants' => $this->min_participants,
            'reserve_slots' => $this->reserve_slots,
            'registration_starts_at' => $this->registration_starts_at,
            'registration_ends_at' => $this->registration_ends_at,
            'starts_at' => $this->starts_at,
            'ends_at' => $this->ends_at,
            'entry_fee' => $this->entry_fee,
            'currency' => $this->currency,
            'prize_pool' => $this->prize_pool,
            'prize_distribution' => $this->prize_distribution,
            'settings' => $this->settings,
            'rules_summary' => $this->rules_summary,
            'is_featured' => $this->is_featured,
            'published_at' => $this->published_at,
            'completed_at' => $this->completed_at,
            'game' => new GameResource($this->whenLoaded('game')),
            'organizer' => new UserResource($this->whenLoaded('organizer')),
            'rules' => $this->whenLoaded('rules'),
            'announcements' => $this->whenLoaded('announcements'),
            'prize_distributions' => $this->whenLoaded('prizeDistributions'),
            'sponsors' => $this->whenLoaded('sponsors'),
            'streams' => StreamResource::collection($this->whenLoaded('streams')),
            'participants' => TournamentParticipantResource::collection($this->whenLoaded('participants')),
            'registrations' => TournamentRegistrationResource::collection($this->whenLoaded('registrations')),
            'participants_count' => $this->whenCounted('participants'),
            'registrations_count' => $this->whenCounted('registrations'),
            'matches_count' => $this->whenCounted('matches'),
            'created_at' => $this->created_at,
        ];
    }
}

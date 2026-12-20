<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MatchResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $viewer = $request->user();

        return [
            'id' => $this->id,
            'tournament_id' => $this->tournament_id,
            'stage_id' => $this->stage_id,
            'group_id' => $this->group_id,
            'round' => $this->round,
            'position' => $this->position,
            'bracket_type' => $this->bracket_type,
            'label' => $this->label,
            'format' => $this->format,
            'best_of' => $this->best_of,
            'scheduled_at' => $this->scheduled_at,
            'timezone' => $this->timezone,
            'location' => $this->location,
            'room_credentials' => $this->when($viewer && $this->canViewCredentials($viewer), $this->room_credentials),
            'status' => $this->status,
            'referee_id' => $this->referee_id,
            'winner_participant_id' => $this->winner_participant_id,
            'metadata' => $this->metadata,
            'started_at' => $this->started_at,
            'completed_at' => $this->completed_at,
            'tournament' => new TournamentResource($this->whenLoaded('tournament')),
            'participants' => MatchParticipantResource::collection($this->whenLoaded('participants')),
            'rounds' => $this->whenLoaded('rounds'),
            'scores' => $this->whenLoaded('scores'),
            'latest_result' => new MatchResultResource($this->whenLoaded('latestResult')),
            'results' => MatchResultResource::collection($this->whenLoaded('results')),
            'referee' => new UserResource($this->whenLoaded('referee')),
            'winner' => new TournamentParticipantResource($this->whenLoaded('winner')),
            'messages' => $this->whenLoaded('messages'),
            'created_at' => $this->created_at,
        ];
    }
}

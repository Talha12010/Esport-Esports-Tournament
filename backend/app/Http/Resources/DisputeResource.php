<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DisputeResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $viewer = $request->user();
        $canViewInternal = $viewer && ($viewer->isAdministrator() || $viewer->isReferee() || $viewer->id === $this->assigned_to);

        return [
            'id' => $this->id,
            'tournament_id' => $this->tournament_id,
            'match_id' => $this->match_id,
            'raised_by' => $this->raised_by,
            'against_id' => $this->against_id,
            'assigned_to' => $this->assigned_to,
            'category' => $this->category,
            'title' => $this->title,
            'description' => $this->description,
            'status' => $this->status,
            'decision' => $this->decision,
            'resolution_notes' => $this->resolution_notes,
            'resolved_by' => $this->resolved_by,
            'resolved_at' => $this->resolved_at,
            'escalated_at' => $this->escalated_at,
            'tournament' => new TournamentResource($this->whenLoaded('tournament')),
            'match' => new MatchResource($this->whenLoaded('match')),
            'raiser' => new UserResource($this->whenLoaded('raiser')),
            'against' => new UserResource($this->whenLoaded('against')),
            'assignee' => new UserResource($this->whenLoaded('assignee')),
            'messages' => $this->whenLoaded('messages', fn () => $this->messages
                ->when(! $canViewInternal, fn ($messages) => $messages->where('is_internal', false))
                ->values()),
            'evidence' => $this->whenLoaded('evidence'),
            'created_at' => $this->created_at,
        ];
    }
}

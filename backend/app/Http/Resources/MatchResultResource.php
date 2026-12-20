<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MatchResultResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $viewer = $request->user();
        $canView = $viewer && ($viewer->isAdministrator() || $viewer->isReferee());

        return [
            'id' => $this->id,
            'match_id' => $this->match_id,
            'submitted_by' => $this->submitted_by,
            'submitted_participant_id' => $this->submitted_participant_id,
            'status' => $this->status,
            'winner_participant_id' => $this->winner_participant_id,
            'payload' => $this->payload,
            'notes' => $this->notes,
            'verified_by' => $this->verified_by,
            'verified_at' => $this->verified_at,
            'locked_at' => $this->locked_at,
            'submitter' => new UserResource($this->whenLoaded('submitter')),
            'winner' => new TournamentParticipantResource($this->whenLoaded('winner')),
            'verifications' => $this->when($canView, fn () => $this->whenLoaded('verifications')),
            'evidence' => $this->when($canView, fn () => $this->whenLoaded('evidence')),
            'created_at' => $this->created_at,
        ];
    }
}

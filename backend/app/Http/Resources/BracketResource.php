<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BracketResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'tournament_id' => $this->tournament_id,
            'stage_id' => $this->stage_id,
            'format' => $this->format,
            'settings' => $this->settings,
            'generated_by' => $this->generated_by,
            'generated_at' => $this->generated_at,
            'nodes' => $this->whenLoaded('nodes', fn () => $this->nodes->map(fn ($node) => [
                'id' => $node->id,
                'match_id' => $node->match_id,
                'round' => $node->round,
                'position' => $node->position,
                'bracket_type' => $node->bracket_type,
                'label' => $node->label,
                'next_node_id' => $node->next_node_id,
                'next_slot' => $node->next_slot,
                'source_a_node_id' => $node->source_a_node_id,
                'source_b_node_id' => $node->source_b_node_id,
                'source_a_type' => $node->source_a_type,
                'source_b_type' => $node->source_b_type,
                'status' => $node->status,
                'match' => $node->relationLoaded('match') ? new MatchResource($node->match) : null,
            ])),
            'created_at' => $this->created_at,
        ];
    }
}

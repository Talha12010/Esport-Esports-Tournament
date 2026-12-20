<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SponsorResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'company_name' => $this->company_name,
            'slug' => $this->slug,
            'logo_url' => $this->logo_url,
            'website' => $this->website,
            'description' => $this->description,
            'category' => $this->category,
            'status' => $this->status,
            'applications' => $this->whenLoaded('applications'),
            'tournaments' => $this->whenLoaded('tournaments'),
            'created_at' => $this->created_at,
        ];
    }
}

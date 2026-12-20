<?php

namespace App\Services;

use App\Models\Dispute;
use App\Models\DisputeEvidence;
use App\Models\GameMatch;
use App\Models\MatchEvidence;
use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class MediaService
{
    public function storeMatchEvidence(GameMatch $match, User $user, UploadedFile $file, ?string $notes = null): MatchEvidence
    {
        $this->validateUpload($file);

        $path = $file->storeAs(
            'evidence/matches/'.$match->id,
            Str::uuid().'.'.$file->getClientOriginalExtension(),
            'local'
        );

        if (! $path) {
            throw ValidationException::withMessages(['file' => 'The file could not be stored.']);
        }

        return MatchEvidence::create([
            'match_id' => $match->id,
            'uploaded_by' => $user->id,
            'disk' => 'local',
            'path' => $path,
            'original_name' => $file->getClientOriginalName(),
            'mime_type' => $file->getMimeType(),
            'size' => $file->getSize(),
            'checksum' => hash_file('sha256', $file->getRealPath()),
            'notes' => $notes,
        ]);
    }

    public function storeDisputeEvidence(Dispute $dispute, User $user, UploadedFile $file, ?string $notes = null): DisputeEvidence
    {
        $this->validateUpload($file);

        $path = $file->storeAs(
            'evidence/disputes/'.$dispute->id,
            Str::uuid().'.'.$file->getClientOriginalExtension(),
            'local'
        );

        if (! $path) {
            throw ValidationException::withMessages(['file' => 'The file could not be stored.']);
        }

        return DisputeEvidence::create([
            'dispute_id' => $dispute->id,
            'uploaded_by' => $user->id,
            'disk' => 'local',
            'path' => $path,
            'original_name' => $file->getClientOriginalName(),
            'mime_type' => $file->getMimeType(),
            'size' => $file->getSize(),
            'notes' => $notes,
        ]);
    }

    public function storePublicImage(UploadedFile $file, User $user, string $directory = 'uploads'): string
    {
        if (! str_starts_with((string) $file->getMimeType(), 'image/')) {
            throw ValidationException::withMessages(['image' => 'Only image uploads are allowed.']);
        }

        if ($file->getSize() > 5 * 1024 * 1024) {
            throw ValidationException::withMessages(['image' => 'Images may be at most 5MB.']);
        }

        $path = $file->storeAs($directory, Str::uuid().'.'.$file->getClientOriginalExtension(), 'public');

        if (! $path) {
            throw ValidationException::withMessages(['image' => 'The image could not be stored.']);
        }

        MediaFile::create([
            'user_id' => $user->id,
            'disk' => 'public',
            'path' => $path,
            'original_name' => $file->getClientOriginalName(),
            'mime_type' => $file->getMimeType(),
            'size' => $file->getSize(),
            'type' => 'image',
            'is_public' => true,
        ]);

        return Storage::disk('public')->url($path);
    }

    public function evidenceSignedUrl(MatchEvidence|DisputeEvidence $evidence): string
    {
        return URL::temporarySignedRoute(
            $evidence instanceof MatchEvidence ? 'evidence.download' : 'dispute-evidence.download',
            now()->addMinutes(15),
            ['evidence' => $evidence->id]
        );
    }

    private function validateUpload(UploadedFile $file): void
    {
        $allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

        if (! in_array($file->getMimeType(), $allowed, true)) {
            throw ValidationException::withMessages(['file' => 'Evidence must be a JPG, PNG, WEBP or PDF file.']);
        }

        if ($file->getSize() > 10 * 1024 * 1024) {
            throw ValidationException::withMessages(['file' => 'Evidence files may be at most 10MB.']);
        }
    }
}

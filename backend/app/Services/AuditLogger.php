<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;

class AuditLogger
{
    public static function log(string $action, ?Model $subject = null, array $meta = [], ?User $user = null): AuditLog
    {
        $user ??= Auth::user();
        $request = request();

        return AuditLog::create([
            'user_id' => $user?->id,
            'action' => $action,
            'subject_type' => $subject ? $subject::class : null,
            'subject_id' => $subject?->getKey(),
            'meta' => $meta ?: null,
            'ip_address' => $request?->ip(),
            'user_agent' => substr((string) $request?->userAgent(), 0, 500),
        ]);
    }

    public static function activity(string $type, string $description, ?Model $subject = null, array $meta = [], ?User $user = null): ActivityLog
    {
        $user ??= Auth::user();

        return ActivityLog::create([
            'user_id' => $user?->id,
            'type' => $type,
            'description' => $description,
            'subject_type' => $subject ? $subject::class : null,
            'subject_id' => $subject?->getKey(),
            'meta' => $meta ?: null,
        ]);
    }
}

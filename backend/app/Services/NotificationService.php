<?php

namespace App\Services;

use App\Events\UserAlert;
use App\Models\User;
use App\Notifications\PlatformNotification;

class NotificationService
{
    public static function notify(User $user, string $event, string $title, string $body, array $data = [], ?string $actionUrl = null): void
    {
        if (! $user->isActive()) {
            return;
        }

        $user->notify(new PlatformNotification($event, $title, $body, $data, $actionUrl));

        BroadcastService::emit(new UserAlert($user->id, $title, $body, $actionUrl));
    }

    public static function notifyMany(iterable $users, string $event, string $title, string $body, array $data = [], ?string $actionUrl = null): void
    {
        foreach ($users as $user) {
            if ($user instanceof User) {
                self::notify($user, $event, $title, $body, $data, $actionUrl);
            }
        }
    }
}

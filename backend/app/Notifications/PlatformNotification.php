<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class PlatformNotification extends Notification
{
    use Queueable;

    public function __construct(
        public string $event,
        public string $title,
        public string $body,
        public array $data = [],
        public ?string $actionUrl = null,
    ) {
    }

    public function via(object $notifiable): array
    {
        $preference = $notifiable->notificationPreferences()
            ->where('event', $this->event)
            ->first();

        $channels = [];

        if (! $preference || $preference->in_app) {
            $channels[] = 'database';
        }

        if ($preference?->email || (! $preference && config('mail.default') !== 'log')) {
            $channels[] = 'mail';
        }

        return $channels ?: ['database'];
    }

    public function toArray(object $notifiable): array
    {
        return [
            'event' => $this->event,
            'title' => $this->title,
            'body' => $this->body,
            'data' => $this->data,
            'action_url' => $this->actionUrl,
        ];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $message = (new MailMessage)
            ->subject($this->title)
            ->greeting('Hello '.$notifiable->displayName())
            ->line($this->body);

        if ($this->actionUrl) {
            $message->action('View on ARENA X', $this->actionUrl);
        }

        return $message->line('— The ARENA X team');
    }
}

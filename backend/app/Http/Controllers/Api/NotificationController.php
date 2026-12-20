<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\NotificationPreference;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request)
    {
        $notifications = $request->user()
            ->notifications()
            ->when($request->boolean('unread'), fn ($query) => $query->whereNull('read_at'))
            ->paginate(25);

        return $this->ok($notifications);
    }

    public function unreadCount(Request $request)
    {
        return $this->ok(['count' => $request->user()->unreadNotifications()->count()]);
    }

    public function markRead(Request $request, string $notification)
    {
        $item = $request->user()->notifications()->whereKey($notification)->firstOrFail();
        $item->markAsRead();

        return $this->ok(null, 'Notification marked as read.');
    }

    public function markAllRead(Request $request)
    {
        $request->user()->unreadNotifications->markAsRead();

        return $this->ok(null, 'All notifications marked as read.');
    }

    public function destroy(Request $request, string $notification)
    {
        $request->user()->notifications()->whereKey($notification)->delete();

        return $this->ok(null, 'Notification deleted.');
    }

    public function preferences(Request $request)
    {
        $preferences = NotificationPreference::where('user_id', $request->user()->id)->get();

        return $this->ok($preferences);
    }

    public function updatePreferences(Request $request)
    {
        $data = $request->validate([
            'preferences' => ['required', 'array'],
            'preferences.*.event' => ['required', 'string', 'max:60'],
            'preferences.*.in_app' => ['nullable', 'boolean'],
            'preferences.*.email' => ['nullable', 'boolean'],
            'preferences.*.sms' => ['nullable', 'boolean'],
        ]);

        foreach ($data['preferences'] as $preference) {
            NotificationPreference::updateOrCreate(
                ['user_id' => $request->user()->id, 'event' => $preference['event']],
                [
                    'in_app' => (bool) ($preference['in_app'] ?? true),
                    'email' => (bool) ($preference['email'] ?? true),
                    'sms' => (bool) ($preference['sms'] ?? false),
                ]
            );
        }

        return $this->ok(
            NotificationPreference::where('user_id', $request->user()->id)->get(),
            'Notification preferences updated.'
        );
    }
}

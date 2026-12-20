<?php

namespace App\Services;

use App\Enums\MatchStatus;
use App\Events\MatchUpdated;
use App\Models\GameMatch;
use App\Models\MatchEvent;
use App\Models\MatchMessage;
use App\Models\MatchReferee;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class MatchService
{
    public function update(GameMatch $match, User $actor, array $data): GameMatch
    {
        if (! $this->canManage($match, $actor)) {
            abort(403, 'You are not authorized to manage this match.');
        }

        $original = $match->only(['scheduled_at', 'location', 'timezone', 'status']);

        $allowed = collect($data)->only([
            'scheduled_at', 'timezone', 'location', 'format', 'best_of', 'status',
        ])->all();

        if (isset($allowed['status']) && ! in_array($allowed['status'], array_column(MatchStatus::cases(), 'value'), true)) {
            throw ValidationException::withMessages(['status' => 'Invalid match status.']);
        }

        $match->update($allowed);

        if ($original['scheduled_at'] != $match->scheduled_at) {
            $this->notifyMatchParticipants(
                $match,
                'Match rescheduled',
                'Your match in '.$match->tournament->title.' has been rescheduled.',
                'match.rescheduled'
            );
        }

        AuditLogger::log('match.updated', $match, ['by' => $actor->id, 'fields' => array_keys($data)]);

        DB::afterCommit(fn () => BroadcastService::emit(new MatchUpdated($match->fresh(), 'updated')));

        return $match->fresh();
    }

    public function reschedule(GameMatch $match, User $actor, string $scheduledAt, ?string $reason = null): GameMatch
    {
        if (! $this->canManage($match, $actor)) {
            abort(403);
        }

        if (in_array($match->status, [MatchStatus::Completed->value, MatchStatus::Cancelled->value], true)) {
            throw ValidationException::withMessages(['match' => 'Closed matches cannot be rescheduled.']);
        }

        $metadata = $match->metadata ?? [];
        $metadata['reschedule_history'][] = [
            'previous' => $match->scheduled_at?->toIso8601String(),
            'new' => $scheduledAt,
            'reason' => $reason,
            'by' => $actor->id,
            'at' => now()->toIso8601String(),
        ];

        $match->update([
            'scheduled_at' => $scheduledAt,
            'status' => $match->status === MatchStatus::Completed->value ? $match->status : MatchStatus::Scheduled->value,
            'metadata' => $metadata,
        ]);

        $this->notifyMatchParticipants(
            $match,
            'Match rescheduled',
            'Your match in '.$match->tournament->title.' was rescheduled'.($reason ? ': '.$reason : '.'),
            'match.rescheduled'
        );

        AuditLogger::log('match.rescheduled', $match, ['reason' => $reason, 'scheduled_at' => $scheduledAt]);

        DB::afterCommit(fn () => BroadcastService::emit(new MatchUpdated($match->fresh(), 'rescheduled')));

        return $match->fresh();
    }

    public function assignReferee(GameMatch $match, User $actor, User $referee): GameMatch
    {
        if (! $actor->isAdministrator() && $match->tournament->organizer_id !== $actor->id) {
            abort(403, 'Only organizers or administrators can assign referees.');
        }

        if (! $referee->isReferee()) {
            throw ValidationException::withMessages(['referee' => 'The selected user does not have the referee role.']);
        }

        DB::transaction(function () use ($match, $actor, $referee) {
            $match->update(['referee_id' => $referee->id]);

            MatchReferee::updateOrCreate(
                ['match_id' => $match->id, 'user_id' => $referee->id],
                ['role' => 'referee', 'assigned_by' => $actor->id]
            );

            NotificationService::notify(
                $referee,
                'match.scheduled',
                'Match assigned',
                'You have been assigned to referee a match in '.$match->tournament->title.'.',
                ['match_id' => $match->id],
                '/dashboard/referee'
            );

            AuditLogger::log('match.referee.assigned', $match, ['referee_id' => $referee->id]);
        });

        return $match->fresh(['referee']);
    }

    public function publishRoom(GameMatch $match, User $actor, string $credentials): GameMatch
    {
        if (! $this->canManage($match, $actor)) {
            abort(403);
        }

        $match->update(['room_credentials' => $credentials]);

        $this->notifyMatchParticipants(
            $match,
            'Match room published',
            'Room details for your match in '.$match->tournament->title.' are now available in your dashboard.',
            'match.scheduled'
        );

        AuditLogger::log('match.room.published', $match, ['by' => $actor->id]);

        DB::afterCommit(fn () => BroadcastService::emit(new MatchUpdated($match->fresh(), 'room_published')));

        return $match->fresh();
    }

    public function start(GameMatch $match, User $actor): GameMatch
    {
        if (! $this->canManage($match, $actor)) {
            abort(403);
        }

        if (! in_array($match->status, [MatchStatus::Scheduled->value, MatchStatus::Ready->value], true)) {
            throw ValidationException::withMessages(['match' => 'Only scheduled or ready matches can go live.']);
        }

        $match->update([
            'status' => MatchStatus::Live->value,
            'started_at' => now(),
        ]);

        MatchEvent::create([
            'match_id' => $match->id,
            'type' => 'match_started',
            'payload' => ['by' => $actor->id],
            'created_by' => $actor->id,
            'occurred_at' => now(),
        ]);

        $this->notifyMatchParticipants(
            $match,
            'Match is live',
            'Your match in '.$match->tournament->title.' is now live.',
            'match.starting'
        );

        AuditLogger::log('match.started', $match);
        DB::afterCommit(fn () => BroadcastService::emit(new MatchUpdated($match->fresh(), 'started')));

        return $match->fresh();
    }

    public function cancel(GameMatch $match, User $actor, string $reason): GameMatch
    {
        if (! $this->canManage($match, $actor)) {
            abort(403);
        }

        if ($match->status === MatchStatus::Completed->value) {
            throw ValidationException::withMessages(['match' => 'Completed matches cannot be cancelled.']);
        }

        $metadata = $match->metadata ?? [];
        $metadata['cancellation_reason'] = $reason;

        $match->update([
            'status' => MatchStatus::Cancelled->value,
            'metadata' => $metadata,
            'completed_at' => now(),
        ]);

        $this->notifyMatchParticipants(
            $match,
            'Match cancelled',
            'Your match in '.$match->tournament->title.' was cancelled: '.$reason,
            'match.rescheduled'
        );

        AuditLogger::log('match.cancelled', $match, ['reason' => $reason]);

        DB::afterCommit(fn () => BroadcastService::emit(new MatchUpdated($match->fresh(), 'cancelled')));

        return $match->fresh();
    }

    public function postMessage(GameMatch $match, User $user, string $body, bool $announcement = false): MatchMessage
    {
        if (! $this->canManage($match, $user) && ! $match->isParticipant($user->id)) {
            abort(403, 'Only participants and officials can post in match discussion.');
        }

        $message = MatchMessage::create([
            'match_id' => $match->id,
            'user_id' => $user->id,
            'body' => $body,
            'is_announcement' => $announcement && $this->canManage($match, $user),
        ]);

        DB::afterCommit(fn () => BroadcastService::emit(new MatchUpdated($match->fresh(), 'message', [
            'message' => [
                'id' => $message->id,
                'user' => $user->displayName(),
                'body' => $message->body,
                'is_announcement' => $message->is_announcement,
            ],
        ])));

        return $message->fresh(['user']);
    }

    private function canManage(GameMatch $match, User $user): bool
    {
        return $user->isAdministrator()
            || $match->tournament->organizer_id === $user->id
            || $match->referee_id === $user->id
            || $match->referees()->where('user_id', $user->id)->exists();
    }

    private function notifyMatchParticipants(GameMatch $match, string $title, string $body, string $event): void
    {
        $users = collect();

        foreach ($match->participants()->with('tournamentParticipant.team', 'tournamentParticipant.user')->get() as $participant) {
            $tp = $participant->tournamentParticipant;

            if (! $tp) {
                continue;
            }

            if ($tp->team) {
                $users = $users->merge($tp->team->activeMembers()->with('user')->get()->pluck('user'));
            } elseif ($tp->user) {
                $users->push($tp->user);
            }
        }

        NotificationService::notifyMany(
            $users->filter()->unique('id'),
            $event,
            $title,
            $body,
            ['match_id' => $match->id],
            '/matches/'.$match->id
        );
    }
}

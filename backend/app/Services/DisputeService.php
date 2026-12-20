<?php

namespace App\Services;

use App\Enums\DisputeStatus;
use App\Events\DisputeCreated;
use App\Models\Dispute;
use App\Models\DisputeMessage;
use App\Models\GameMatch;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DisputeService
{
    public function create(User $user, array $data): Dispute
    {
        if (! empty($data['match_id'])) {
            $match = GameMatch::find($data['match_id']);

            if (! $match) {
                throw ValidationException::withMessages(['match_id' => 'The match could not be found.']);
            }

            $data['tournament_id'] = $match->tournament_id;

            if (! $match->isParticipant($user->id) && ! $user->isAdministrator()) {
                throw ValidationException::withMessages(['match_id' => 'You can only dispute matches you participated in.']);
            }
        }

        $dispute = Dispute::create([
            'tournament_id' => $data['tournament_id'] ?? null,
            'match_id' => $data['match_id'] ?? null,
            'raised_by' => $user->id,
            'against_id' => $data['against_id'] ?? null,
            'assigned_to' => $data['assigned_to'] ?? null,
            'category' => $data['category'] ?? 'other',
            'title' => $data['title'],
            'description' => $data['description'],
            'status' => DisputeStatus::Submitted->value,
        ]);

        AuditLogger::log('dispute.created', $dispute);
        BroadcastService::emit(new DisputeCreated($dispute));

        NotificationService::notify(
            $dispute->assigned_to ? User::find($dispute->assigned_to) : $this->organizer($dispute),
            'dispute.created',
            'New dispute filed',
            $dispute->title.' — '.$dispute->category,
            ['dispute_id' => $dispute->id],
            '/dashboard/disputes/'.$dispute->id
        );

        return $dispute->fresh(['raiser', 'match', 'tournament']);
    }

    public function addMessage(Dispute $dispute, User $user, string $body, bool $internal = false): DisputeMessage
    {
        $this->assertCanView($dispute, $user);

        if ($internal && ! $this->isOfficial($dispute, $user)) {
            abort(403, 'Only officials can post internal notes.');
        }

        $message = DisputeMessage::create([
            'dispute_id' => $dispute->id,
            'user_id' => $user->id,
            'body' => $body,
            'is_internal' => $internal,
        ]);

        if (! $internal) {
            $recipient = $dispute->raised_by === $user->id ? $dispute->assignee : $dispute->raiser;

            if ($recipient) {
                NotificationService::notify(
                    $recipient,
                    'dispute.created',
                    'New dispute message',
                    'A new message was added to dispute: '.$dispute->title,
                    ['dispute_id' => $dispute->id],
                    '/dashboard/disputes/'.$dispute->id
                );
            }
        }

        AuditLogger::log('dispute.message.added', $dispute, ['internal' => $internal]);

        return $message->fresh(['user']);
    }

    public function assign(Dispute $dispute, User $actor, User $referee): Dispute
    {
        if (! $this->isOfficial($dispute, $actor)) {
            abort(403);
        }

        if (! $referee->isReferee()) {
            throw ValidationException::withMessages(['referee' => 'Selected user is not a referee.']);
        }

        $dispute->update(['assigned_to' => $referee->id, 'status' => DisputeStatus::UnderReview->value]);

        NotificationService::notify(
            $referee,
            'dispute.created',
            'Dispute assigned',
            'You have been assigned to handle: '.$dispute->title,
            ['dispute_id' => $dispute->id],
            '/dashboard/disputes/'.$dispute->id
        );

        AuditLogger::log('dispute.assigned', $dispute, ['referee_id' => $referee->id]);

        return $dispute->fresh();
    }

    public function updateStatus(Dispute $dispute, User $actor, string $status): Dispute
    {
        if (! $this->isOfficial($dispute, $actor)) {
            abort(403);
        }

        $allowed = [
            DisputeStatus::UnderReview->value,
            DisputeStatus::WaitingForEvidence->value,
            DisputeStatus::Escalated->value,
        ];

        if (! in_array($status, $allowed, true)) {
            throw ValidationException::withMessages(['status' => 'Invalid dispute status.']);
        }

        $dispute->update([
            'status' => $status,
            'escalated_at' => $status === DisputeStatus::Escalated->value ? now() : $dispute->escalated_at,
        ]);

        AuditLogger::log('dispute.status.updated', $dispute, ['status' => $status]);

        return $dispute->fresh();
    }

    public function resolve(Dispute $dispute, User $actor, string $decision, string $notes): Dispute
    {
        if (! $this->isOfficial($dispute, $actor)) {
            abort(403, 'You are not authorized to resolve this dispute.');
        }

        if (in_array($dispute->status, [DisputeStatus::Resolved->value, DisputeStatus::Rejected->value], true)) {
            throw ValidationException::withMessages(['dispute' => 'This dispute is already closed.']);
        }

        if (! in_array($decision, [DisputeStatus::Resolved->value, DisputeStatus::Rejected->value], true)) {
            throw ValidationException::withMessages(['decision' => 'Decision must be resolved or rejected.']);
        }

        $status = $decision === 'rejected' ? DisputeStatus::Rejected->value : DisputeStatus::Resolved->value;

        DB::transaction(function () use ($dispute, $actor, $decision, $notes, $status) {
            $dispute->update([
                'status' => $status,
                'decision' => $decision,
                'resolution_notes' => $notes,
                'resolved_by' => $actor->id,
                'resolved_at' => now(),
            ]);

            NotificationService::notify(
                $dispute->raiser,
                'dispute.resolved',
                'Dispute resolved',
                'Your dispute "'.$dispute->title.'" has been '.$status.'. '.$notes,
                ['dispute_id' => $dispute->id],
                '/dashboard/disputes/'.$dispute->id
            );

            if ($dispute->against_id) {
                $against = User::find($dispute->against_id);

                if ($against) {
                    NotificationService::notify(
                        $against,
                        'dispute.resolved',
                        'Dispute resolved',
                        'A dispute involving you has been '.$status.'.',
                        ['dispute_id' => $dispute->id],
                        '/dashboard/disputes/'.$dispute->id
                    );
                }
            }

            AuditLogger::log('dispute.resolved', $dispute, ['decision' => $decision]);
        });

        return $dispute->fresh();
    }

    public function escalate(Dispute $dispute, User $actor, string $reason = ''): Dispute
    {
        if (! $this->isOfficial($dispute, $actor) && $dispute->raised_by !== $actor->id) {
            abort(403);
        }

        $dispute->update([
            'status' => DisputeStatus::Escalated->value,
            'escalated_at' => now(),
        ]);

        $admins = User::role(['admin', 'super_admin'])->get();

        NotificationService::notifyMany(
            $admins,
            'dispute.escalated',
            'Dispute escalated',
            $dispute->title.($reason ? ': '.$reason : ''),
            ['dispute_id' => $dispute->id],
            '/admin/disputes'
        );

        AuditLogger::log('dispute.escalated', $dispute, ['reason' => $reason]);

        return $dispute->fresh();
    }

    public function assertCanView(Dispute $dispute, User $user): void
    {
        if ($user->isAdministrator()
            || $dispute->raised_by === $user->id
            || $dispute->against_id === $user->id
            || $dispute->assigned_to === $user->id
            || ($dispute->tournament && $dispute->tournament->organizer_id === $user->id)
            || ($dispute->match && ($user->isReferee() || $dispute->match->isParticipant($user->id)))) {
            return;
        }

        abort(403, 'You are not authorized to view this dispute.');
    }

    public function isOfficial(Dispute $dispute, User $user): bool
    {
        return $user->isAdministrator()
            || $dispute->assigned_to === $user->id
            || ($dispute->tournament && $dispute->tournament->organizer_id === $user->id)
            || ($dispute->match && $dispute->match->referee_id === $user->id);
    }

    private function organizer(Dispute $dispute): ?User
    {
        return $dispute->tournament?->organizer;
    }
}

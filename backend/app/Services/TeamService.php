<?php

namespace App\Services;

use App\Events\TeamActivity;
use App\Models\Team;
use App\Models\TeamApplication;
use App\Models\TeamInvitation;
use App\Models\TeamMember;
use App\Models\TeamMessage;
use App\Models\TeamRosterHistory;
use App\Models\User;
use App\Notifications\PlatformNotification;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class TeamService
{
    public function create(User $owner, array $data): Team
    {
        return DB::transaction(function () use ($owner, $data) {
            $team = Team::create([
                'owner_id' => $owner->id,
                'captain_id' => $owner->id,
                'game_id' => $data['game_id'],
                'name' => $data['name'],
                'slug' => $this->uniqueSlug($data['name']),
                'logo_url' => $data['logo_url'] ?? null,
                'banner_url' => $data['banner_url'] ?? null,
                'country' => $data['country'] ?? null,
                'region' => $data['region'] ?? null,
                'description' => $data['description'] ?? null,
                'socials' => $data['socials'] ?? null,
                'contact_email' => $data['contact_email'] ?? $owner->email,
                'contact_phone' => $data['contact_phone'] ?? null,
                'status' => 'active',
            ]);

            TeamMember::create([
                'team_id' => $team->id,
                'user_id' => $owner->id,
                'role' => 'owner',
                'is_starter' => true,
                'status' => 'active',
                'joined_at' => now(),
            ]);

            $this->recordHistory($team, $owner->id, 'team_created', $owner);

            AuditLogger::log('team.created', $team, ['name' => $team->name]);

            return $team->fresh(['game', 'members.user']);
        });
    }

    public function update(Team $team, User $actor, array $data): Team
    {
        $this->assertCanManage($team, $actor);

        $team->update(collect($data)->only([
            'name', 'logo_url', 'banner_url', 'country', 'region', 'description',
            'socials', 'contact_email', 'contact_phone', 'status',
        ])->all());

        AuditLogger::log('team.updated', $team, ['by' => $actor->id]);

        return $team->fresh();
    }

    public function invite(Team $team, User $actor, array $data): TeamInvitation
    {
        $this->assertCanManage($team, $actor);
        $this->assertRosterEditable($team);

        $user = null;

        if (! empty($data['user_id'])) {
            $user = User::findOrFail($data['user_id']);
        } elseif (! empty($data['email'])) {
            $user = User::where('email', $data['email'])->first();
        } else {
            throw ValidationException::withMessages(['user_id' => 'A player or email is required.']);
        }

        if ($user) {
            $this->assertCanJoinTeam($team, $user);
        }

        $duplicate = TeamInvitation::where('team_id', $team->id)
            ->where('status', 'pending')
            ->when($user, fn ($query) => $query->where('user_id', $user->id))
            ->when(! $user, fn ($query) => $query->where('email', $data['email']))
            ->exists();

        if ($duplicate) {
            throw ValidationException::withMessages(['invitation' => 'An invitation is already pending.']);
        }

        if ($team->activeMembers()->count() >= $team->game->max_roster) {
            throw ValidationException::withMessages(['roster' => 'The roster is already at maximum size.']);
        }

        $invitation = TeamInvitation::create([
            'team_id' => $team->id,
            'user_id' => $user?->id,
            'email' => $user?->email ?? $data['email'],
            'invited_by' => $actor->id,
            'status' => 'pending',
            'message' => $data['message'] ?? null,
            'expires_at' => now()->addDays(7),
        ]);

        if ($user) {
            NotificationService::notify(
                $user,
                'team.invitation',
                'Team invitation',
                $actor->displayName().' invited you to join '.$team->name.'.',
                ['team_id' => $team->id, 'invitation_id' => $invitation->id],
                '/dashboard/team'
            );
            BroadcastService::emit(new TeamActivity($team->id, 'invitation_sent', ['user_id' => $user->id]));
        }

        AuditLogger::log('team.invitation.sent', $invitation);

        return $invitation;
    }

    public function respondToInvitation(TeamInvitation $invitation, User $user, bool $accept): TeamInvitation
    {
        return DB::transaction(function () use ($invitation, $user, $accept) {
            if ($invitation->status !== 'pending') {
                throw ValidationException::withMessages(['invitation' => 'This invitation is no longer pending.']);
            }

            if ($invitation->expires_at && $invitation->expires_at->isPast()) {
                $invitation->update(['status' => 'expired', 'responded_at' => now()]);

                throw ValidationException::withMessages(['invitation' => 'This invitation has expired.']);
            }

            if ($invitation->user_id && $invitation->user_id !== $user->id) {
                abort(403);
            }

            if (! $invitation->user_id && $invitation->email
                && strcasecmp($invitation->email, (string) $user->email) !== 0) {
                abort(403, 'This invitation was issued to a different email address.');
            }

            if (! $accept) {
                $invitation->update(['status' => 'declined', 'responded_at' => now()]);

                return $invitation->fresh();
            }

            $team = $invitation->team()->with('game')->firstOrFail();
            $this->assertCanJoinTeam($team, $user);

            if ($invitation->user_id === null) {
                $invitation->update(['user_id' => $user->id]);
            }

            $this->addMember($team, $user, 'player');

            $invitation->update(['status' => 'accepted', 'responded_at' => now()]);

            NotificationService::notify(
                $team->owner,
                'team.application',
                'Player joined your team',
                $user->displayName().' accepted your invitation to join '.$team->name.'.',
                ['team_id' => $team->id],
                '/teams/'.$team->slug
            );

            AuditLogger::log('team.invitation.accepted', $invitation);

            return $invitation->fresh();
        });
    }

    public function apply(Team $team, User $user, ?string $message = null): TeamApplication
    {
        $this->assertCanJoinTeam($team, $user);

        $application = TeamApplication::updateOrCreate(
            ['team_id' => $team->id, 'user_id' => $user->id],
            ['status' => 'pending', 'message' => $message, 'reviewed_by' => null, 'reviewed_at' => null]
        );

        $team->owner?->notify(new PlatformNotification(
            'team.application',
            'New team application',
            $user->displayName().' applied to join '.$team->name.'.',
            ['team_id' => $team->id, 'application_id' => $application->id],
            '/dashboard/team'
        ));

        AuditLogger::log('team.application.submitted', $application);

        return $application;
    }

    public function reviewApplication(TeamApplication $application, User $actor, bool $approve): TeamApplication
    {
        return DB::transaction(function () use ($application, $actor, $approve) {
            $team = $application->team()->with('game')->firstOrFail();
            $this->assertCanManage($team, $actor);
            $this->assertRosterEditable($team);

            if ($application->status !== 'pending') {
                throw ValidationException::withMessages(['application' => 'This application has already been reviewed.']);
            }

            if ($approve) {
                $this->assertCanJoinTeam($team, $application->user);
                $this->addMember($team, $application->user, 'player');
                $application->update(['status' => 'approved', 'reviewed_by' => $actor->id, 'reviewed_at' => now()]);
            } else {
                $application->update(['status' => 'rejected', 'reviewed_by' => $actor->id, 'reviewed_at' => now()]);
            }

            NotificationService::notify(
                $application->user,
                'team.application',
                'Team application '.($approve ? 'approved' : 'rejected'),
                'Your application to '.$team->name.' was '.($approve ? 'approved' : 'rejected').'.',
                ['team_id' => $team->id],
                '/teams/'.$team->slug
            );

            AuditLogger::log('team.application.'.($approve ? 'approved' : 'rejected'), $application);

            return $application->fresh();
        });
    }

    public function removeMember(Team $team, User $actor, User $member, ?string $reason = null): void
    {
        DB::transaction(function () use ($team, $actor, $member, $reason) {
            $isSelf = $actor->id === $member->id;

            if (! $isSelf) {
                $this->assertCanManage($team, $actor);
            }

            $this->assertRosterEditable($team);

            if ($team->owner_id === $member->id) {
                throw ValidationException::withMessages(['member' => 'The team owner cannot be removed. Transfer ownership first.']);
            }

            $membership = $team->members()->where('user_id', $member->id)->whereNull('left_at')->first();

            if (! $membership) {
                throw ValidationException::withMessages(['member' => 'This player is not an active team member.']);
            }

            $membership->update(['status' => 'inactive', 'left_at' => now(), 'is_starter' => false]);

            if ($team->captain_id === $member->id) {
                $team->update(['captain_id' => $team->owner_id]);
            }

            $this->recordHistory($team, $member->id, 'member_removed', $actor, ['reason' => $reason]);

            NotificationService::notify(
                $member,
                'team.application',
                'Removed from team',
                'You have been removed from '.$team->name.'.',
                ['team_id' => $team->id]
            );

            BroadcastService::emit(new TeamActivity($team->id, 'member_removed', ['user_id' => $member->id]));
            AuditLogger::log('team.member.removed', $team, ['member_id' => $member->id]);
        });
    }

    public function updateMember(Team $team, User $actor, User $member, array $data): TeamMember
    {
        $this->assertCanManage($team, $actor);
        $this->assertRosterEditable($team);

        $membership = $team->members()->where('user_id', $member->id)->whereNull('left_at')->firstOrFail();

        if ($membership->role === 'owner' && ($data['role'] ?? null) === 'player') {
            throw ValidationException::withMessages(['role' => 'Owner role cannot be changed directly.']);
        }

        $membership->update(collect($data)->only(['role', 'position', 'jersey_number', 'is_starter', 'status'])->all());

        $this->recordHistory($team, $member->id, 'member_updated', $actor, $data);
        AuditLogger::log('team.member.updated', $membership);

        return $membership->fresh();
    }

    public function setCaptain(Team $team, User $actor, User $captain): Team
    {
        $this->assertOwner($team, $actor);

        if (! $team->isMember($captain->id)) {
            throw ValidationException::withMessages(['captain' => 'The captain must be an active team member.']);
        }

        $team->update(['captain_id' => $captain->id]);
        $team->members()->where('user_id', $captain->id)->update(['role' => 'captain']);

        $this->recordHistory($team, $captain->id, 'captain_assigned', $actor);
        AuditLogger::log('team.captain.assigned', $team, ['captain_id' => $captain->id]);

        return $team->fresh();
    }

    public function transferOwnership(Team $team, User $actor, User $newOwner): Team
    {
        $this->assertOwner($team, $actor);

        if (! $team->isMember($newOwner->id)) {
            throw ValidationException::withMessages(['owner' => 'The new owner must be an active team member.']);
        }

        DB::transaction(function () use ($team, $actor, $newOwner) {
            $team->members()->where('user_id', $newOwner->id)->update(['role' => 'owner']);
            $team->members()->where('user_id', $actor->id)->update(['role' => 'player']);
            $team->update(['owner_id' => $newOwner->id, 'captain_id' => $newOwner->id]);

            $this->recordHistory($team, $newOwner->id, 'ownership_transferred', $actor, ['previous_owner_id' => $actor->id]);

            NotificationService::notify(
                $newOwner,
                'team.application',
                'You own a team',
                'Ownership of '.$team->name.' has been transferred to you.',
                ['team_id' => $team->id],
                '/teams/'.$team->slug
            );

            AuditLogger::log('team.ownership.transferred', $team, ['new_owner_id' => $newOwner->id]);
        });

        return $team->fresh();
    }

    public function toggleRosterLock(Team $team, User $actor, bool $locked): Team
    {
        $this->assertOwner($team, $actor);

        $team->update(['roster_locked' => $locked]);
        $this->recordHistory($team, $actor->id, $locked ? 'roster_locked' : 'roster_unlocked', $actor);
        AuditLogger::log('team.roster.lock.'.($locked ? 'on' : 'off'), $team);

        return $team->fresh();
    }

    public function postMessage(Team $team, User $user, string $body): TeamMessage
    {
        if (! $team->isMember($user->id) && ! $user->isAdministrator()) {
            abort(403, 'Only team members can post in team chat.');
        }

        $message = TeamMessage::create([
            'team_id' => $team->id,
            'user_id' => $user->id,
            'body' => $body,
        ]);

        BroadcastService::emit(new TeamActivity($team->id, 'message', [
            'message_id' => $message->id,
            'user_id' => $user->id,
            'body' => $body,
        ]));

        return $message;
    }

    public function uniqueSlug(string $name): string
    {
        $base = Str::slug($name);
        $slug = $base;
        $i = 1;

        while (Team::withTrashed()->where('slug', $slug)->exists()) {
            $slug = $base.'-'.(++$i);
        }

        return $slug;
    }

    private function addMember(Team $team, User $user, string $role): TeamMember
    {
        $max = $team->game->max_roster;

        if ($team->activeMembers()->count() >= $max) {
            throw ValidationException::withMessages(['roster' => 'The roster is full.']);
        }

        $existing = TeamMember::where('team_id', $team->id)
            ->where('user_id', $user->id)
            ->first();

        if ($existing) {
            $existing->update([
                'role' => $role,
                'is_starter' => true,
                'status' => 'active',
                'left_at' => null,
                'joined_at' => now(),
            ]);
            $member = $existing;
        } else {
            $member = TeamMember::create([
                'team_id' => $team->id,
                'user_id' => $user->id,
                'role' => $role,
                'is_starter' => true,
                'status' => 'active',
                'joined_at' => now(),
            ]);
        }

        $this->recordHistory($team, $user->id, 'member_added', $user);
        BroadcastService::emit(new TeamActivity($team->id, 'member_added', ['user_id' => $user->id]));

        return $member;
    }

    private function assertCanManage(Team $team, User $actor): void
    {
        if ($actor->isAdministrator() || $team->canManage($actor->id)) {
            return;
        }

        abort(403, 'Only the team owner or captain can perform this action.');
    }

    private function assertOwner(Team $team, User $actor): void
    {
        if ($actor->isAdministrator() || $team->owner_id === $actor->id) {
            return;
        }

        abort(403, 'Only the team owner can perform this action.');
    }

    private function assertCanJoinTeam(Team $team, User $user): void
    {
        $membership = $team->members()
            ->where('user_id', $user->id)
            ->whereNull('left_at')
            ->whereIn('status', ['active', 'benched'])
            ->exists();

        if ($membership) {
            throw ValidationException::withMessages(['team' => 'This player is already on the team.']);
        }

        $otherTeam = TeamMember::where('user_id', $user->id)
            ->whereNull('left_at')
            ->whereIn('status', ['active', 'benched'])
            ->whereHas('team', fn ($query) => $query->where('game_id', $team->game_id)->whereNull('deleted_at'))
            ->exists();

        if ($otherTeam) {
            throw ValidationException::withMessages([
                'team' => 'This player already belongs to another team in the same game.',
            ]);
        }

        if (! $user->isActive()) {
            throw ValidationException::withMessages(['team' => 'Suspended accounts cannot join teams.']);
        }

        $this->assertRosterEditable($team);
    }

    private function assertRosterEditable(Team $team): void
    {
        if ($team->roster_locked) {
            throw ValidationException::withMessages(['roster' => 'The team roster is locked.']);
        }

        $activeLock = $team->participants()
            ->whereHas('tournament', function ($query) {
                $query->whereIn('status', ['live', 'registration_closed'])
                    ->where('starts_at', '<=', now())
                    ->where(function ($sub) {
                        $sub->whereNull('ends_at')->orWhere('ends_at', '>=', now());
                    });
            })
            ->where('status', 'active')
            ->exists();

        if ($activeLock) {
            throw ValidationException::withMessages([
                'roster' => 'The roster is locked while an active tournament is in progress.',
            ]);
        }
    }

    private function recordHistory(Team $team, int $userId, string $action, User $performer, array $meta = []): void
    {
        TeamRosterHistory::create([
            'team_id' => $team->id,
            'user_id' => $userId,
            'action' => $action,
            'performed_by' => $performer->id,
            'meta' => $meta ?: null,
        ]);
    }
}

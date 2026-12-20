<?php

namespace App\Services;

use App\Enums\RegistrationStatus;
use App\Enums\TournamentStatus;
use App\Models\Team;
use App\Models\Tournament;
use App\Models\TournamentParticipant;
use App\Models\TournamentRegistration;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class RegistrationService
{
    public function __construct(private readonly PaymentService $payments) {}

    public function register(Tournament $tournament, User $user, array $data): TournamentRegistration
    {
        return DB::transaction(function () use ($tournament, $user, $data) {
            /** @var Tournament $locked */
            $locked = Tournament::whereKey($tournament->id)->lockForUpdate()->firstOrFail();

            $this->assertRegistrationOpen($locked);

            $team = null;
            $roster = [];

            if (in_array($locked->participant_type, ['team', 'squad', 'duo', 'trio'], true)) {
                if (empty($data['team_id'])) {
                    throw ValidationException::withMessages(['team_id' => 'A team is required for this tournament.']);
                }

                $team = Team::with(['activeMembers.user', 'game'])->findOrFail($data['team_id']);

                if ($team->game_id !== $locked->game_id) {
                    throw ValidationException::withMessages(['team_id' => 'This team does not compete in the tournament game.']);
                }

                if (! $user->isAdministrator() && ! $team->canManage($user->id)) {
                    throw ValidationException::withMessages(['team_id' => 'Only the team owner or captain can register this team.']);
                }

                if ($team->status !== 'active') {
                    throw ValidationException::withMessages(['team_id' => 'This team is not eligible to compete.']);
                }

                $roster = $this->validateRoster($locked, $team, $data['roster'] ?? []);
            }

            $duplicate = TournamentRegistration::where('tournament_id', $locked->id)
                ->when($team, fn ($query) => $query->where('team_id', $team->id))
                ->when(! $team, fn ($query) => $query->where('user_id', $user->id))
                ->whereNotIn('status', [RegistrationStatus::Withdrawn->value, RegistrationStatus::Rejected->value])
                ->exists();

            if ($duplicate) {
                throw ValidationException::withMessages(['registration' => 'This participant is already registered for the tournament.']);
            }

            if (! $team) {
                $roster = [$user->id];
            }

            $this->assertNoConflictingRosters($locked, $team, $roster);

            $occupied = TournamentRegistration::where('tournament_id', $locked->id)
                ->whereIn('status', [
                    RegistrationStatus::Pending->value,
                    RegistrationStatus::Approved->value,
                    RegistrationStatus::CorrectionRequested->value,
                ])
                ->count();

            $isFull = $occupied >= $locked->max_participants;
            $waitlistEnabled = (bool) ($locked->settings['waitlist_enabled'] ?? true);

            if ($isFull && ! $waitlistEnabled) {
                throw ValidationException::withMessages(['registration' => 'The tournament is full.']);
            }

            $registration = TournamentRegistration::create([
                'tournament_id' => $locked->id,
                'user_id' => $team ? null : $user->id,
                'team_id' => $team?->id,
                'registered_by' => $user->id,
                'status' => $isFull ? RegistrationStatus::Waitlisted->value : RegistrationStatus::Pending->value,
                'roster' => ['users' => $roster, 'game_profile' => $data['game_profile'] ?? []],
                'notes' => $data['notes'] ?? null,
            ]);

            if (! $isFull) {
                $this->payments->createEntryFeePayment($registration, $data['payment_gateway'] ?? 'manual');
                $registration->refresh();

                if ((float) $locked->entry_fee <= 0 && (bool) ($locked->settings['auto_approve'] ?? false)) {
                    $this->approve($registration, $user);
                }
            }

            AuditLogger::log('tournament.registration.created', $registration, [
                'tournament_id' => $locked->id,
                'team_id' => $team?->id,
            ]);
            AuditLogger::activity(
                'tournament_registered',
                ($team?->name ?? $user->displayName()).' registered for '.$locked->title,
                $registration,
                [],
                $user
            );

            NotificationService::notify(
                $user,
                'registration.received',
                'Registration received',
                'Your registration for '.$locked->title.' has been received and is '.$registration->status.'.',
                ['registration_id' => $registration->id],
                '/dashboard/tournaments'
            );

            return $registration->fresh(['tournament', 'team']);
        });
    }

    public function approve(TournamentRegistration $registration, User $reviewer): TournamentRegistration
    {
        return DB::transaction(function () use ($registration, $reviewer) {
            /** @var Tournament $tournament */
            $tournament = Tournament::whereKey($registration->tournament_id)->lockForUpdate()->firstOrFail();
            $registration->refresh();

            if ($registration->status === RegistrationStatus::Approved->value) {
                return $registration;
            }

            if ($registration->status === RegistrationStatus::Withdrawn->value) {
                throw ValidationException::withMessages(['registration' => 'Withdrawn registrations cannot be approved.']);
            }

            if ((float) $tournament->entry_fee > 0
                && ! in_array($registration->payment_status, ['paid', 'waived'], true)) {
                throw ValidationException::withMessages(['payment' => 'Entry fee payment must be verified before approval.']);
            }

            $approved = TournamentRegistration::where('tournament_id', $tournament->id)
                ->where('status', RegistrationStatus::Approved->value)
                ->count();

            if ($approved >= $tournament->max_participants + $tournament->reserve_slots) {
                throw ValidationException::withMessages(['capacity' => 'The tournament participant capacity has been reached.']);
            }

            $participant = $this->createParticipant($registration, $tournament);

            $registration->update([
                'status' => RegistrationStatus::Approved->value,
                'seed' => $registration->seed ?? ($approved + 1),
                'reviewed_by' => $reviewer->id,
                'reviewed_at' => now(),
            ]);

            if ($registration->seed) {
                $participant->update(['seed' => $registration->seed]);
            }

            $recipient = $registration->registered_by ? User::find($registration->registered_by) : $registration->user;

            if ($recipient) {
                NotificationService::notify(
                    $recipient,
                    'registration.approved',
                    'Registration approved',
                    'You are confirmed for '.$tournament->title.'.',
                    ['registration_id' => $registration->id, 'tournament_id' => $tournament->id],
                    '/tournaments/'.$tournament->slug
                );
            }

            AuditLogger::log('tournament.registration.approved', $registration, ['reviewer_id' => $reviewer->id]);

            return $registration->fresh(['tournament', 'team']);
        });
    }

    public function reject(TournamentRegistration $registration, User $reviewer, ?string $reason = null): TournamentRegistration
    {
        return DB::transaction(function () use ($registration, $reviewer, $reason) {
            $registration->update([
                'status' => RegistrationStatus::Rejected->value,
                'notes' => $reason ?? $registration->notes,
                'reviewed_by' => $reviewer->id,
                'reviewed_at' => now(),
            ]);

            $registration->participant?->update(['status' => 'withdrawn']);
            $this->promoteWaitlist($registration->tournament);

            $recipient = $registration->registered_by ? User::find($registration->registered_by) : $registration->user;
            if ($recipient) {
                NotificationService::notify(
                    $recipient,
                    'registration.rejected',
                    'Registration not approved',
                    'Your registration for '.$registration->tournament->title.' was not approved.'.($reason ? ' Reason: '.$reason : ''),
                    ['registration_id' => $registration->id],
                    '/dashboard/tournaments'
                );
            }

            AuditLogger::log('tournament.registration.rejected', $registration, ['reason' => $reason]);

            return $registration->fresh();
        });
    }

    public function requestCorrection(TournamentRegistration $registration, User $reviewer, string $message): TournamentRegistration
    {
        $registration->update([
            'status' => RegistrationStatus::CorrectionRequested->value,
            'notes' => $message,
            'reviewed_by' => $reviewer->id,
            'reviewed_at' => now(),
        ]);

        $recipient = $registration->registered_by ? User::find($registration->registered_by) : $registration->user;
        if ($recipient) {
            NotificationService::notify(
                $recipient,
                'registration.rejected',
                'Registration needs corrections',
                'Your registration for '.$registration->tournament->title.' requires corrections: '.$message,
                ['registration_id' => $registration->id],
                '/dashboard/tournaments'
            );
        }

        AuditLogger::log('tournament.registration.correction_requested', $registration, ['message' => $message]);

        return $registration->fresh();
    }

    public function withdraw(TournamentRegistration $registration, User $actor): TournamentRegistration
    {
        return DB::transaction(function () use ($registration, $actor) {
            $participant = $registration->participant;

            if ($participant && $participant->matchParticipants()
                ->whereHas('match', fn ($query) => $query->where('status', 'completed'))
                ->exists()) {
                throw ValidationException::withMessages([
                    'registration' => 'Participants with completed matches cannot withdraw. Contact the organizer.',
                ]);
            }

            $registration->update([
                'status' => RegistrationStatus::Withdrawn->value,
                'reviewed_by' => $actor->id,
                'reviewed_at' => now(),
            ]);

            $participant?->update(['status' => 'withdrawn']);

            $payment = $registration->entryFeePayment;

            if ($payment && $payment->status === 'pending') {
                $payment->update(['status' => 'cancelled']);
                $payment->transaction?->update(['status' => 'cancelled']);
                $registration->update(['payment_status' => 'cancelled']);
            }

            $this->promoteWaitlist($registration->tournament);

            AuditLogger::log('tournament.registration.withdrawn', $registration, ['actor_id' => $actor->id]);

            return $registration->fresh();
        });
    }

    public function promoteWaitlist(Tournament $tournament): ?TournamentRegistration
    {
        $approved = $tournament->registrations()
            ->whereIn('status', [RegistrationStatus::Approved->value, RegistrationStatus::Pending->value])
            ->count();

        if ($approved >= $tournament->max_participants) {
            return null;
        }

        $next = $tournament->registrations()
            ->where('status', RegistrationStatus::Waitlisted->value)
            ->orderBy('created_at')
            ->first();

        if (! $next) {
            return null;
        }

        $next->update(['status' => RegistrationStatus::Pending->value]);

        if ((float) $tournament->entry_fee > 0) {
            $this->payments->createEntryFeePayment($next->fresh());
        }

        NotificationService::notify(
            $next->registered_by ? User::find($next->registered_by) : $next->user,
            'registration.received',
            'You have a tournament slot',
            'A slot has opened for '.$tournament->title.'. Your registration is now pending review.',
            ['registration_id' => $next->id],
            '/dashboard/tournaments'
        );

        return $next;
    }

    public function setSeed(TournamentRegistration $registration, int $seed): void
    {
        DB::transaction(function () use ($registration, $seed) {
            $registration->update(['seed' => $seed]);
            $registration->participant?->update(['seed' => $seed]);
        });
    }

    public function lockRegistration(Tournament $tournament): void
    {
        $tournament->update([
            'status' => TournamentStatus::RegistrationClosed->value,
        ]);

        AuditLogger::log('tournament.registration.locked', $tournament);
    }

    private function createParticipant(TournamentRegistration $registration, Tournament $tournament): TournamentParticipant
    {
        return TournamentParticipant::updateOrCreate(
            [
                'tournament_id' => $tournament->id,
                'team_id' => $registration->team_id,
                'user_id' => $registration->user_id,
            ],
            [
                'registration_id' => $registration->id,
                'participant_type' => $registration->team_id ? 'team' : 'user',
                'seed' => $registration->seed,
                'status' => 'active',
            ]
        );
    }

    private function assertRegistrationOpen(Tournament $tournament): void
    {
        if (! $tournament->isRegistrationOpen()) {
            throw ValidationException::withMessages(['tournament' => 'Registration is not open for this tournament.']);
        }
    }

    private function validateRoster(Tournament $tournament, Team $team, array $roster): array
    {
        $memberIds = $team->activeMembers->pluck('user_id')->map(fn ($id) => (int) $id)->all();
        $game = $tournament->game;

        $rosterIds = $roster === []
            ? $memberIds
            : array_values(array_unique(array_map('intval', $roster)));

        $invalid = array_diff($rosterIds, $memberIds);

        if ($invalid !== []) {
            throw ValidationException::withMessages(['roster' => 'Roster contains players who are not active members of this team.']);
        }

        if (count($rosterIds) < $game->min_roster) {
            throw ValidationException::withMessages([
                'roster' => "This game requires at least {$game->min_roster} players.",
            ]);
        }

        if (count($rosterIds) > $game->max_roster) {
            throw ValidationException::withMessages([
                'roster' => "Rosters may contain at most {$game->max_roster} players.",
            ]);
        }

        $inactive = User::whereIn('id', $rosterIds)->where('status', '!=', 'active')->exists();

        if ($inactive) {
            throw ValidationException::withMessages(['roster' => 'All roster players must have active accounts.']);
        }

        return $rosterIds;
    }

    private function assertNoConflictingRosters(Tournament $tournament, ?Team $team, array $roster): void
    {
        if (! $team) {
            return;
        }

        $conflicts = TournamentRegistration::where('tournament_id', $tournament->id)
            ->whereNotNull('team_id')
            ->where('team_id', '!=', $team->id)
            ->whereIn('status', [
                RegistrationStatus::Pending->value,
                RegistrationStatus::Approved->value,
                RegistrationStatus::CorrectionRequested->value,
            ])
            ->get()
            ->flatMap(fn (TournamentRegistration $registration) => $registration->roster['users'] ?? [])
            ->intersect($roster);

        if ($conflicts->isNotEmpty()) {
            $names = User::whereIn('id', $conflicts)->pluck('name')->join(', ');

            throw ValidationException::withMessages([
                'roster' => 'The following players are already registered with another team: '.$names,
            ]);
        }
    }
}

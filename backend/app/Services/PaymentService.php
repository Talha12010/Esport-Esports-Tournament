<?php

namespace App\Services;

use App\Models\EntryFeePayment;
use App\Models\PaymentTransaction;
use App\Models\PrizePayout;
use App\Models\Refund;
use App\Models\Tournament;
use App\Models\TournamentParticipant;
use App\Models\TournamentRegistration;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PaymentService
{
    public function createEntryFeePayment(TournamentRegistration $registration, string $gateway = 'manual'): ?EntryFeePayment
    {
        $amount = (float) $registration->tournament->entry_fee;

        if ($amount <= 0) {
            $registration->update(['payment_status' => 'not_required']);

            return null;
        }

        return DB::transaction(function () use ($registration, $amount, $gateway) {
            $transaction = PaymentTransaction::create([
                'user_id' => $registration->registered_by ?? $registration->user_id,
                'payable_type' => TournamentRegistration::class,
                'payable_id' => $registration->id,
                'gateway' => $gateway,
                'reference' => 'AX-ENTRY-'.$registration->id.'-'.strtoupper(bin2hex(random_bytes(4))),
                'amount' => $amount,
                'currency' => $registration->tournament->currency,
                'status' => 'pending',
                'payload' => ['type' => 'entry_fee', 'tournament_id' => $registration->tournament_id],
            ]);

            $registration->update(['payment_status' => 'pending']);

            return EntryFeePayment::create([
                'tournament_registration_id' => $registration->id,
                'payment_transaction_id' => $transaction->id,
                'amount' => $amount,
                'currency' => $registration->tournament->currency,
                'status' => 'pending',
            ]);
        });
    }

    public function verifyEntryFee(EntryFeePayment $payment, User $verifier, ?string $evidencePath = null): EntryFeePayment
    {
        return DB::transaction(function () use ($payment, $verifier, $evidencePath) {
            $payment->update([
                'status' => 'paid',
                'verified_by' => $verifier->id,
                'verified_at' => now(),
                'evidence_path' => $evidencePath ?? $payment->evidence_path,
            ]);

            $payment->transaction?->update(['status' => 'paid', 'paid_at' => now()]);
            $payment->registration->update(['payment_status' => 'paid']);

            AuditLogger::log('payment.entry_fee.verified', $payment, ['registration_id' => $payment->tournament_registration_id]);

            NotificationService::notify(
                $payment->registration->registeredBy ?? $payment->registration->user,
                'payment.updated',
                'Entry fee verified',
                'Your entry fee for '.$payment->registration->tournament->title.' has been verified.',
                ['registration_id' => $payment->tournament_registration_id],
                '/dashboard/tournaments'
            );

            return $payment->fresh();
        });
    }

    public function requestRefund(TournamentRegistration $registration, User $user, string $reason, ?float $amount = null): Refund
    {
        $transaction = PaymentTransaction::where('payable_type', TournamentRegistration::class)
            ->where('payable_id', $registration->id)
            ->where('status', 'paid')
            ->first();

        if (! $transaction) {
            throw ValidationException::withMessages(['registration' => 'No completed payment found for this registration.']);
        }

        if ($registration->tournament->starts_at && $registration->tournament->starts_at->isPast()) {
            throw ValidationException::withMessages(['registration' => 'Refunds cannot be requested after the tournament has started.']);
        }

        return Refund::create([
            'payment_transaction_id' => $transaction->id,
            'tournament_registration_id' => $registration->id,
            'requested_by' => $user->id,
            'amount' => $amount ?? $transaction->amount,
            'currency' => $transaction->currency,
            'reason' => $reason,
            'status' => 'requested',
        ]);
    }

    public function processRefund(Refund $refund, User $processor, string $status, ?string $notes = null): Refund
    {
        if (! in_array($status, ['approved', 'rejected', 'paid'], true)) {
            throw ValidationException::withMessages(['status' => 'Invalid refund status.']);
        }

        $refund->update([
            'status' => $status,
            'processed_by' => $processor->id,
            'processed_at' => now(),
            'notes' => $notes,
        ]);

        if ($status === 'paid') {
            $refund->transaction?->update(['status' => 'refunded']);

            if ($refund->registration) {
                $refund->registration->update(['payment_status' => 'refunded']);
            }
        }

        AuditLogger::log('payment.refund.'.$status, $refund);
        NotificationService::notify(
            $refund->requester,
            'payment.updated',
            'Refund '.$status,
            'Your refund request has been marked as '.$status.'.',
            ['refund_id' => $refund->id],
            '/dashboard/tournaments'
        );

        return $refund->fresh();
    }

    public function createPrizePayouts(Tournament $tournament): int
    {
        $created = 0;

        DB::transaction(function () use ($tournament, &$created) {
            $placements = $this->finalPlacements($tournament);

            foreach ($tournament->prizeDistributions as $distribution) {
                $participant = $placements[$distribution->placement] ?? null;

                if (! $participant) {
                    continue;
                }

                $recipient = $participant->team_id
                    ? ['type' => 'team', 'id' => $participant->team_id]
                    : ['type' => 'user', 'id' => $participant->user_id];

                $payout = PrizePayout::firstOrCreate(
                    [
                        'tournament_prize_distribution_id' => $distribution->id,
                        'recipient_type' => $recipient['type'],
                        'recipient_id' => $recipient['id'],
                    ],
                    [
                        'tournament_id' => $tournament->id,
                        'amount' => $distribution->amount,
                        'currency' => $distribution->currency,
                        'status' => 'pending',
                    ]
                );

                if ($payout->wasRecentlyCreated) {
                    $created++;
                }
            }
        });

        return $created;
    }

    /**
     * @return array<int, TournamentParticipant>
     */
    private function finalPlacements(Tournament $tournament): array
    {
        $placements = [];

        $final = $tournament->matches()
            ->whereIn('bracket_type', ['grand_final', 'main', 'winners'])
            ->where('status', 'completed')
            ->orderByDesc('round')
            ->latest('completed_at')
            ->first();

        if ($final) {
            if ($final->winner) {
                $placements[1] = $final->winner;
            }

            $runnerUp = $final->participants()
                ->where('tournament_participant_id', '!=', $final->winner_participant_id)
                ->first()?->tournamentParticipant;

            if ($runnerUp) {
                $placements[2] = $runnerUp;
            }
        }

        $thirdPlace = $tournament->matches()
            ->where('bracket_type', 'third_place')
            ->where('status', 'completed')
            ->first();

        if ($thirdPlace?->winner) {
            $placements[3] = $thirdPlace->winner;
        }

        $standings = $tournament->standings()
            ->whereNull('stage_id')
            ->whereNull('group_id')
            ->whereNotNull('placement')
            ->orderBy('placement')
            ->get();

        foreach ($standings as $standing) {
            if ($standing->participant) {
                $placements[$standing->placement] ??= $standing->participant;
            }
        }

        return $placements;
    }

    public function markPrizePayout(PrizePayout $payout, User $verifier, string $status, ?string $reference = null): PrizePayout
    {
        if (! in_array($status, ['pending', 'processing', 'paid', 'failed'], true)) {
            throw ValidationException::withMessages(['status' => 'Invalid payout status.']);
        }

        if ($payout->status === 'paid' && $status === 'paid') {
            throw ValidationException::withMessages(['payout' => 'This payout is already recorded as paid.']);
        }

        $payout->update([
            'status' => $status,
            'transaction_reference' => $reference ?? $payout->transaction_reference,
            'paid_at' => $status === 'paid' ? now() : null,
            'verified_by' => $status === 'paid' ? $verifier->id : $payout->verified_by,
        ]);

        if ($status === 'paid') {
            $payout->distribution->update(['status' => 'paid']);
        }

        AuditLogger::log('payment.prize.'.$status, $payout);

        return $payout->fresh();
    }
}

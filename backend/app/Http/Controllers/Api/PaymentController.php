<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\EntryFeePayment;
use App\Models\PaymentTransaction;
use App\Models\PrizePayout;
use App\Models\Refund;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\Tournament;
use App\Models\TournamentRegistration;
use App\Services\PaymentService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PaymentController extends Controller
{
    public function __construct(private readonly PaymentService $payments)
    {
    }

    public function plans()
    {
        return $this->ok(SubscriptionPlan::where('is_active', true)->orderBy('price')->get());
    }

    public function mySubscription(Request $request)
    {
        $subscription = Subscription::with('plan')
            ->where('user_id', $request->user()->id)
            ->latest()
            ->first();

        return $this->ok($subscription);
    }

    public function subscribe(Request $request)
    {
        $data = $request->validate([
            'subscription_plan_id' => ['required', 'exists:subscription_plans,id'],
        ]);

        $plan = SubscriptionPlan::findOrFail($data['subscription_plan_id']);

        $existing = Subscription::where('user_id', $request->user()->id)
            ->where('status', 'active')
            ->where(fn ($query) => $query->whereNull('ends_at')->orWhere('ends_at', '>=', now()))
            ->first();

        if ($existing) {
            return response()->json(['success' => false, 'message' => 'You already have an active subscription.'], 422);
        }

        $subscription = Subscription::create([
            'user_id' => $request->user()->id,
            'subscription_plan_id' => $plan->id,
            'status' => 'active',
            'starts_at' => now(),
            'ends_at' => $plan->interval === 'yearly' ? now()->addYear() : now()->addMonth(),
        ]);

        return $this->ok($subscription->load('plan'), 'Subscription activated.', 201);
    }

    public function cancelSubscription(Request $request, Subscription $subscription)
    {
        abort_unless($subscription->user_id === $request->user()->id, 403);

        $subscription->update(['status' => 'cancelled', 'cancelled_at' => now()]);

        return $this->ok($subscription->fresh(), 'Subscription cancelled.');
    }

    public function verifyEntryFee(Request $request, EntryFeePayment $payment)
    {
        $this->assertCanManageTournament($payment->registration->tournament);
        $data = $request->validate(['evidence_path' => ['nullable', 'string', 'max:500']]);

        $updated = $this->payments->verifyEntryFee($payment, $request->user(), $data['evidence_path'] ?? null);

        return $this->ok($updated->load('registration.tournament'), 'Entry fee verified.');
    }

    public function requestRefund(Request $request, TournamentRegistration $registration)
    {
        $user = $request->user();

        abort_unless(
            $user->isAdministrator()
            || $registration->registered_by === $user->id
            || $registration->user_id === $user->id
            || $this->canManageTournament($registration->tournament),
            403
        );

        $data = $request->validate([
            'reason' => ['required', 'string', 'max:1000'],
            'amount' => ['nullable', 'numeric', 'min:0'],
        ]);

        $refund = $this->payments->requestRefund(
            $registration,
            $user,
            $data['reason'],
            isset($data['amount']) ? (float) $data['amount'] : null
        );

        return $this->ok($refund, 'Refund requested.', 201);
    }

    public function refunds(Request $request)
    {
        $user = $request->user();

        $query = Refund::with(['registration.tournament', 'requester', 'processor']);

        if (! $user->isAdministrator()) {
            $query->where(fn ($builder) => $builder
                ->where('requested_by', $user->id)
                ->orWhereHas('registration.tournament', fn ($tournament) => $tournament->where('organizer_id', $user->id)));
        }

        return $this->ok($query->latest()->paginate(30));
    }

    public function processRefund(Request $request, Refund $refund)
    {
        $user = $request->user();

        abort_unless(
            $user->isAdministrator()
            || $this->canManageTournament($refund->registration->tournament),
            403
        );

        $data = $request->validate([
            'status' => ['required', Rule::in(['approved', 'rejected', 'paid'])],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $updated = $this->payments->processRefund($refund, $user, $data['status'], $data['notes'] ?? null);

        return $this->ok($updated, 'Refund updated.');
    }

    public function tournamentPayouts(Request $request, Tournament $tournament)
    {
        $this->assertCanManageTournament($tournament);

        return $this->ok(
            PrizePayout::with('distribution')
                ->where('tournament_id', $tournament->id)
                ->latest()
                ->get()
        );
    }

    public function generatePayouts(Tournament $tournament)
    {
        $this->assertCanManageTournament($tournament);

        $created = $this->payments->createPrizePayouts($tournament);

        return $this->ok(['created' => $created], 'Prize payouts generated.', 201);
    }

    public function markPayout(Request $request, PrizePayout $payout)
    {
        $this->assertCanManageTournament($payout->tournament);

        $data = $request->validate([
            'status' => ['required', Rule::in(['pending', 'processing', 'paid', 'failed'])],
            'reference' => ['nullable', 'string', 'max:255'],
        ]);

        $updated = $this->payments->markPrizePayout($payout, $request->user(), $data['status'], $data['reference'] ?? null);

        return $this->ok($updated, 'Payout updated.');
    }

    public function transactions(Request $request)
    {
        $this->requireAdmin();

        $transactions = PaymentTransaction::with('user')
            ->when($request->filled('status'), fn ($query) => $query->where('status', $request->string('status')))
            ->when($request->filled('gateway'), fn ($query) => $query->where('gateway', $request->string('gateway')))
            ->latest()
            ->paginate(50);

        return $this->ok($transactions);
    }
}

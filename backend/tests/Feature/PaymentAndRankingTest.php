<?php

namespace Tests\Feature;

use App\Models\EntryFeePayment;
use App\Models\Game;
use App\Models\GameMatch;
use App\Models\MatchParticipant;
use App\Models\PlayerStatistic;
use App\Models\PrizePayout;
use App\Models\Refund;
use App\Models\Standing;
use App\Models\Team;
use App\Models\Tournament;
use App\Models\TournamentParticipant;
use App\Models\TournamentPrizeDistribution;
use App\Models\TournamentRegistration;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PaymentAndRankingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Notification::fake();
    }

    private function makeTeam(Game $game, User $owner): Team
    {
        $team = Team::factory()->create([
            'game_id' => $game->id,
            'owner_id' => $owner->id,
            'captain_id' => $owner->id,
        ]);

        $team->members()->create([
            'user_id' => $owner->id,
            'role' => 'owner',
            'status' => 'active',
            'joined_at' => now(),
        ]);

        return $team;
    }

    public function test_entry_fee_verification_approval_and_refund_flow(): void
    {
        $organizer = User::factory()->organizer()->create();
        $owner = User::factory()->player()->create();
        $game = Game::factory()->create(['min_roster' => 1, 'max_roster' => 10]);
        $team = $this->makeTeam($game, $owner);
        $tournament = Tournament::factory()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
            'entry_fee' => 25,
        ]);

        Sanctum::actingAs($owner);
        $this->postJson("/api/v1/tournaments/{$tournament->id}/register", [
            'team_id' => $team->id,
        ])->assertCreated();

        $registration = TournamentRegistration::latest('id')->firstOrFail();
        $payment = EntryFeePayment::where('tournament_registration_id', $registration->id)->firstOrFail();

        Sanctum::actingAs($organizer);
        $this->postJson("/api/v1/entry-fees/{$payment->id}/verify")->assertOk();
        $this->postJson("/api/v1/registrations/{$registration->id}/approve")->assertOk();

        $this->assertSame('paid', $registration->fresh()->payment_status);
        $this->assertSame('paid', $payment->fresh()->transaction->status);

        Sanctum::actingAs($owner);
        $this->postJson("/api/v1/registrations/{$registration->id}/refunds", [
            'reason' => 'Schedule conflict',
        ])->assertCreated();

        $refund = Refund::latest('id')->firstOrFail();
        $this->assertSame('requested', $refund->status);
        $this->assertSame(25.0, (float) $refund->amount);

        Sanctum::actingAs($organizer);
        $this->patchJson("/api/v1/refunds/{$refund->id}", ['status' => 'paid'])
            ->assertOk()
            ->assertJsonPath('data.status', 'paid');

        $this->assertSame('refunded', $registration->fresh()->payment_status);
        $this->assertSame('refunded', $payment->fresh()->transaction->status);
    }

    public function test_prize_payouts_are_generated_for_standings(): void
    {
        $organizer = User::factory()->organizer()->create();
        $game = Game::factory()->create();
        $tournament = Tournament::factory()->solo()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
        ]);

        $participants = TournamentParticipant::factory()->count(3)->solo()->create([
            'tournament_id' => $tournament->id,
        ]);

        $amounts = [1 => ['Champion', 500], 2 => ['Runner-up', 300], 3 => ['Third place', 200]];

        foreach ($amounts as $placement => [$label, $amount]) {
            TournamentPrizeDistribution::create([
                'tournament_id' => $tournament->id,
                'placement' => $placement,
                'label' => $label,
                'amount' => $amount,
                'currency' => 'USD',
            ]);

            Standing::create([
                'tournament_id' => $tournament->id,
                'tournament_participant_id' => $participants[$placement - 1]->id,
                'placement' => $placement,
                'points' => 10 - $placement,
            ]);
        }

        Sanctum::actingAs($organizer);

        $this->postJson("/api/v1/tournaments/{$tournament->id}/payouts/generate")
            ->assertCreated()
            ->assertJsonPath('data.created', 3);

        $this->assertSame(3, PrizePayout::where('tournament_id', $tournament->id)->count());

        $payout = PrizePayout::where('tournament_id', $tournament->id)->firstOrFail();

        $this->patchJson("/api/v1/payouts/{$payout->id}", ['status' => 'paid'])
            ->assertOk()
            ->assertJsonPath('data.status', 'paid');

        $this->assertSame('paid', $payout->distribution->fresh()->status);
    }

    public function test_payout_status_validation_rejects_unknown_values(): void
    {
        $organizer = User::factory()->organizer()->create();
        $game = Game::factory()->create();
        $tournament = Tournament::factory()->solo()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
        ]);

        $distribution = TournamentPrizeDistribution::create([
            'tournament_id' => $tournament->id,
            'placement' => 1,
            'label' => 'Champion',
            'amount' => 100,
            'currency' => 'USD',
        ]);

        $payout = PrizePayout::create([
            'tournament_id' => $tournament->id,
            'tournament_prize_distribution_id' => $distribution->id,
            'recipient_type' => 'user',
            'recipient_id' => User::factory()->create()->id,
            'amount' => 100,
            'currency' => 'USD',
            'status' => 'pending',
        ]);

        Sanctum::actingAs($organizer);

        $this->patchJson("/api/v1/payouts/{$payout->id}", ['status' => 'delivered'])
            ->assertUnprocessable();
    }

    public function test_rankings_rebuild_from_completed_matches(): void
    {
        $admin = User::factory()->admin()->create();
        $game = Game::factory()->create();
        $organizer = User::factory()->organizer()->create();
        $playerA = User::factory()->player()->create();
        $playerB = User::factory()->player()->create();

        $tournament = Tournament::factory()->solo()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
            'format' => 'single_elimination',
        ]);

        $participantA = TournamentParticipant::factory()->solo()->create([
            'tournament_id' => $tournament->id,
            'user_id' => $playerA->id,
        ]);

        $participantB = TournamentParticipant::factory()->solo()->create([
            'tournament_id' => $tournament->id,
            'user_id' => $playerB->id,
        ]);

        $match = GameMatch::factory()->completed($participantA)->create([
            'tournament_id' => $tournament->id,
            'round' => 1,
            'completed_at' => now(),
        ]);

        MatchParticipant::factory()->create([
            'match_id' => $match->id,
            'tournament_participant_id' => $participantA->id,
            'side' => 1,
            'score' => 2,
            'is_winner' => true,
        ]);

        MatchParticipant::factory()->create([
            'match_id' => $match->id,
            'tournament_participant_id' => $participantB->id,
            'side' => 2,
            'score' => 0,
        ]);

        Sanctum::actingAs($admin);
        $this->postJson('/api/v1/admin/rankings/rebuild')->assertOk();

        $stat = PlayerStatistic::where('user_id', $playerA->id)->where('game_id', $game->id)->first();
        $this->assertNotNull($stat);
        $this->assertSame(1, (int) $stat->matches_played);
        $this->assertSame(1, (int) $stat->wins);

        $response = $this->getJson("/api/v1/rankings/players?scope=game&game_id={$game->id}");
        $response->assertOk();
        $this->assertNotEmpty($response->json('data'));
    }

    public function test_non_admin_cannot_rebuild_rankings(): void
    {
        $player = User::factory()->player()->create();

        Sanctum::actingAs($player);

        $this->postJson('/api/v1/admin/rankings/rebuild')->assertForbidden();
    }
}

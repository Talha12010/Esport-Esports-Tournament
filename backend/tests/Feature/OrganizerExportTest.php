<?php

namespace Tests\Feature;

use App\Models\Game;
use App\Models\Tournament;
use App\Models\TournamentRegistration;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrganizerExportTest extends TestCase
{
    use RefreshDatabase;

    public function test_organizer_can_export_participants_as_csv(): void
    {
        $organizer = User::factory()->organizer()->create();
        $entrant = User::factory()->player()->create(['email' => 'entrant@example.com']);
        $game = Game::factory()->create();
        $tournament = Tournament::factory()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
        ]);

        TournamentRegistration::factory()->create([
            'tournament_id' => $tournament->id,
            'user_id' => $entrant->id,
            'status' => 'approved',
            'payment_status' => 'not_required',
        ]);

        Sanctum::actingAs($organizer);

        $response = $this->get("/api/v1/tournaments/{$tournament->id}/export/participants");

        $response->assertOk();
        $this->assertStringContainsString('text/csv', (string) $response->headers->get('Content-Type'));

        $content = $response->streamedContent();
        $this->assertStringContainsString('Entry type', $content);
        $this->assertStringContainsString('entrant@example.com', $content);
        $this->assertStringContainsString('approved', $content);
    }

    public function test_other_organizers_cannot_export_participants(): void
    {
        $organizer = User::factory()->organizer()->create();
        $outsider = User::factory()->organizer()->create();
        $tournament = Tournament::factory()->create(['organizer_id' => $organizer->id]);

        Sanctum::actingAs($outsider);

        $this->getJson("/api/v1/tournaments/{$tournament->id}/export/participants")->assertForbidden();
    }

    public function test_players_cannot_export_participants(): void
    {
        $organizer = User::factory()->organizer()->create();
        $player = User::factory()->player()->create();
        $tournament = Tournament::factory()->create(['organizer_id' => $organizer->id]);

        Sanctum::actingAs($player);

        $this->getJson("/api/v1/tournaments/{$tournament->id}/export/participants")->assertForbidden();
    }

    public function test_organizer_can_export_analytics_as_csv(): void
    {
        $organizer = User::factory()->organizer()->create();
        $game = Game::factory()->create();
        $tournament = Tournament::factory()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
            'title' => 'Summer Clash',
        ]);

        Sanctum::actingAs($organizer);

        $response = $this->get('/api/v1/organizer/export/analytics');

        $response->assertOk();
        $this->assertStringContainsString('text/csv', (string) $response->headers->get('Content-Type'));

        $content = $response->streamedContent();
        $this->assertStringContainsString('Tournament', $content);
        $this->assertStringContainsString('Summer Clash', $content);
        $this->assertStringContainsString('Entry revenue', $content);
    }

    public function test_analytics_export_excludes_other_organizers_tournaments(): void
    {
        $organizer = User::factory()->organizer()->create();
        $other = User::factory()->organizer()->create();
        Tournament::factory()->create(['organizer_id' => $other->id, 'title' => 'Foreign Cup']);

        Sanctum::actingAs($organizer);

        $content = $this->get('/api/v1/organizer/export/analytics')->streamedContent();

        $this->assertStringNotContainsString('Foreign Cup', $content);
    }

    public function test_players_cannot_export_organizer_analytics(): void
    {
        $player = User::factory()->player()->create();

        Sanctum::actingAs($player);

        $this->getJson('/api/v1/organizer/export/analytics')->assertForbidden();
    }
}

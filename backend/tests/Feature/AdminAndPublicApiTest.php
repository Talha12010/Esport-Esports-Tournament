<?php

namespace Tests\Feature;

use App\Models\AdvertisingCampaign;
use App\Models\Game;
use App\Models\GameMatch;
use App\Models\NewsPost;
use App\Models\SystemSetting;
use App\Models\Team;
use App\Models\Tournament;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminAndPublicApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_dashboard_requires_administrator(): void
    {
        $player = User::factory()->player()->create();

        Sanctum::actingAs($player);
        $this->getJson('/api/v1/admin/dashboard')->assertForbidden();

        $admin = User::factory()->admin()->create();
        Sanctum::actingAs($admin);

        $this->getJson('/api/v1/admin/dashboard')
            ->assertOk()
            ->assertJsonStructure(['data' => ['users', 'teams', 'tournaments']]);
    }

    public function test_admin_can_suspend_a_user(): void
    {
        $admin = User::factory()->admin()->create();
        $user = User::factory()->player()->create(['password' => 'Password123!']);

        Sanctum::actingAs($admin);

        $this->patchJson("/api/v1/admin/users/{$user->id}", [
            'status' => 'suspended',
            'suspension_reason' => 'Abusive behaviour',
        ])->assertOk()->assertJsonPath('data.status', 'suspended');

        $this->postJson('/api/v1/login', [
            'identifier' => $user->email,
            'password' => 'Password123!',
        ])->assertUnprocessable();
    }

    public function test_admin_can_update_platform_settings(): void
    {
        $admin = User::factory()->admin()->create();

        Sanctum::actingAs($admin);

        $this->putJson('/api/v1/admin/settings', [
            'settings' => [
                'site_name' => 'ARENA X',
                'registration_enabled' => true,
            ],
        ])->assertOk();

        $this->assertSame('ARENA X', SystemSetting::get('site_name'));
        $this->assertTrue(SystemSetting::get('registration_enabled'));
    }

    public function test_games_index_hides_inactive_games_from_public(): void
    {
        Game::factory()->create(['name' => 'Active Game']);
        Game::factory()->inactive()->create(['name' => 'Hidden Game']);

        $response = $this->getJson('/api/v1/games');
        $response->assertOk();
        $this->assertSame(['Active Game'], collect($response->json('data'))->pluck('name')->all());

        $admin = User::factory()->admin()->create();
        Sanctum::actingAs($admin);

        $response = $this->getJson('/api/v1/games?include_inactive=1');
        $this->assertCount(2, $response->json('data'));
    }

    public function test_tournament_index_hides_drafts_and_organizer_can_see_own(): void
    {
        $organizer = User::factory()->organizer()->create();
        $public = Tournament::factory()->create(['organizer_id' => $organizer->id, 'title' => 'Public Cup']);
        $draft = Tournament::factory()->draft()->create(['organizer_id' => $organizer->id, 'title' => 'Secret Cup']);

        $response = $this->getJson('/api/v1/tournaments');
        $response->assertOk();
        $titles = collect($response->json('data'))->pluck('title');
        $this->assertTrue($titles->contains('Public Cup'));
        $this->assertFalse($titles->contains('Secret Cup'));

        $this->getJson("/api/v1/tournaments/{$draft->id}")->assertNotFound();

        Sanctum::actingAs($organizer);
        $this->getJson("/api/v1/tournaments/{$draft->id}")->assertOk();

        $response = $this->getJson('/api/v1/tournaments?mine=1');
        $this->assertTrue(collect($response->json('data'))->pluck('title')->contains('Secret Cup'));
    }

    public function test_news_listing_hides_drafts_from_public(): void
    {
        $author = User::factory()->admin()->create();

        $published = NewsPost::factory()->create([
            'author_id' => $author->id,
            'title' => 'Published Story',
            'status' => 'published',
            'published_at' => now(),
        ]);

        $draft = NewsPost::factory()->create([
            'author_id' => $author->id,
            'title' => 'Draft Story',
            'status' => 'draft',
            'published_at' => null,
        ]);

        $response = $this->getJson('/api/v1/news');
        $titles = collect($response->json('data'))->pluck('title');
        $this->assertTrue($titles->contains('Published Story'));
        $this->assertFalse($titles->contains('Draft Story'));

        $this->getJson("/api/v1/news/{$published->slug}")->assertOk();
        $this->getJson("/api/v1/news/{$draft->slug}")->assertNotFound();

        $this->getJson('/api/v1/news?all=1')->assertForbidden();

        Sanctum::actingAs($author);
        $response = $this->getJson('/api/v1/news?all=1');
        $this->assertTrue(collect($response->json('data'))->pluck('title')->contains('Draft Story'));
    }

    public function test_search_returns_matching_entities_and_records_history(): void
    {
        $team = Team::factory()->create(['name' => 'Phantom Wolves']);

        $response = $this->getJson('/api/v1/search?q=Phantom');

        $response->assertOk();
        $this->assertNotEmpty($response->json('data.results.teams'));
        $this->assertSame('Phantom', $response->json('data.query'));

        $this->assertDatabaseHas('search_histories', [
            'query' => 'Phantom',
            'user_id' => null,
        ]);
    }

    public function test_advertisements_can_be_listed_and_tracked(): void
    {
        $admin = User::factory()->admin()->create();

        Sanctum::actingAs($admin);
        $created = $this->postJson('/api/v1/admin/advertisements', [
            'title' => 'Summer Sale',
            'advertiser_name' => 'Acme Energy',
            'placement' => 'home',
            'status' => 'active',
        ])->assertCreated()->json('data');

        Sanctum::actingAs($admin);
        $ads = $this->getJson('/api/v1/advertisements');
        $ads->assertOk();
        $this->assertCount(1, $ads->json('data'));

        $this->postJson("/api/v1/advertisements/{$created['id']}/track", ['type' => 'impression'])
            ->assertOk();

        $this->assertSame(1, AdvertisingCampaign::findOrFail($created['id'])->impressions);
    }

    public function test_scoreboard_visibility_rules(): void
    {
        $organizer = User::factory()->organizer()->create();
        $game = Game::factory()->create();
        $private = Tournament::factory()->private()->create([
            'organizer_id' => $organizer->id,
            'game_id' => $game->id,
        ]);

        $this->getJson("/api/v1/tournaments/{$private->id}/scoreboard")->assertForbidden();

        Sanctum::actingAs($organizer);
        $this->getJson("/api/v1/tournaments/{$private->id}/scoreboard")
            ->assertOk()
            ->assertJsonStructure(['data' => ['tournament', 'standings', 'live_matches', 'recent_results']]);

        $public = Tournament::factory()->create(['game_id' => $game->id]);
        $match = GameMatch::factory()->create(['tournament_id' => $public->id]);

        $this->getJson("/api/v1/matches/{$match->id}/scoreboard")
            ->assertOk()
            ->assertJsonStructure(['data' => ['match', 'tournament', 'scoreboard', 'events']]);
    }
}

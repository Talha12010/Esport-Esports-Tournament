<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Models\Game;
use App\Models\NewsPost;
use App\Models\Sponsor;
use App\Models\SponsorshipPackage;
use App\Models\SubscriptionPlan;
use App\Models\SystemSetting;
use App\Models\Team;
use App\Models\TeamMember;
use App\Models\Tournament;
use App\Models\TournamentAnnouncement;
use App\Models\TournamentParticipant;
use App\Models\TournamentPrizeDistribution;
use App\Models\TournamentRegistration;
use App\Models\TournamentRule;
use App\Models\TournamentSponsor;
use App\Models\User;
use App\Models\UserProfile;
use App\Services\BracketService;
use App\Services\RankingService;
use App\Services\ResultService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class DemoSeeder extends Seeder
{
    public function run(): void
    {
        config(['broadcasting.default' => 'log']);

        $admin = $this->createUser('Arena X Admin', 'admin', 'admin@arenax.gg', UserRole::SuperAdmin->value, 'United States', 'NA');
        $this->createUser('Platform Moderator', 'moderator', 'moderator@arenax.gg', UserRole::Admin->value, 'Germany', 'EU');
        $organizer = $this->createUser('Nova Competition', 'nova_ops', 'organizer@arenax.gg', UserRole::Organizer->value, 'United Kingdom', 'EU');
        $referee = $this->createUser('Dana Reef', 'dana_ref', 'referee@arenax.gg', UserRole::Referee->value, 'Canada', 'NA');

        $sponsorUser = $this->createUser('Vortex Partnerships', 'vortex', 'sponsor@arenax.gg', UserRole::Sponsor->value, 'United States', 'NA');

        $countries = ['United States', 'United Kingdom', 'Germany', 'Brazil', 'India', 'Philippines', 'Indonesia', 'Canada', 'Sweden', 'South Korea', 'Japan', 'Australia', 'France', 'Spain', 'Pakistan', 'Turkey'];
        $regions = ['NA' => ['United States', 'Canada'], 'EU' => ['United Kingdom', 'Germany', 'Sweden', 'France', 'Spain', 'Turkey'], 'APAC' => ['India', 'Philippines', 'Indonesia', 'South Korea', 'Japan', 'Australia'], 'SA' => ['Brazil'], 'MENA' => ['Pakistan']];

        $players = [];

        for ($i = 1; $i <= 40; $i++) {
            $country = $countries[($i - 1) % count($countries)];
            $region = 'Global';

            foreach ($regions as $key => $group) {
                if (in_array($country, $group, true)) {
                    $region = $key;
                }
            }

            $players[] = $this->createUser(
                'Player '.str_pad((string) $i, 2, '0', STR_PAD_LEFT),
                'pro'.str_pad((string) $i, 2, '0', STR_PAD_LEFT),
                'player'.str_pad((string) $i, 2, '0', STR_PAD_LEFT).'@arenax.gg',
                UserRole::Player->value,
                $country,
                $region
            );
        }

        $valorant = Game::where('slug', 'valorant')->firstOrFail();
        $cs2 = Game::where('slug', 'counter-strike-2')->firstOrFail();
        $pubg = Game::where('slug', 'pubg-mobile')->firstOrFail();
        $dota = Game::where('slug', 'dota-2')->firstOrFail();

        $valorantTeams = $this->createTeams($players, 0, 8, 5, $valorant, [
            'Nova Esports', 'Crimson Vipers', 'Void Legion', 'Neon Kings',
            'Frostbyte', 'Titan Core', 'Phantom Five', 'Zenith Gaming',
        ]);

        $cs2Teams = $this->createTeams($players, 0, 4, 5, $cs2, [
            'Boreal', 'Sable Collective', 'Kinetic', 'Rift Esports',
        ]);

        $pubgTeams = $this->createTeams($players, 0, 8, 4, $pubg, [
            'Storm Riders', 'Ember Squad', 'Apex Wolves', 'Ghost Protocol',
            'Solar Flare', 'Iron Battalion', 'Nomad Union', 'Cyber Tide',
        ]);

        $masters = Tournament::create([
            'organizer_id' => $organizer->id,
            'game_id' => $valorant->id,
            'title' => 'Arena X Valorant Masters',
            'slug' => 'arena-x-valorant-masters',
            'description' => 'Eight elite squads. One crown. The Arena X Valorant Masters brings together the most explosive tactical FPS talent for a double-header weekend of elite competition.',
            'region' => 'Global',
            'platform' => 'PC',
            'category' => 'masters',
            'participant_type' => 'team',
            'format' => 'single_elimination',
            'status' => 'registration_open',
            'max_participants' => 8,
            'min_participants' => 4,
            'registration_starts_at' => now()->subDays(5),
            'registration_ends_at' => now()->addDays(3),
            'starts_at' => now()->addDays(5),
            'ends_at' => now()->addDays(7),
            'entry_fee' => 0,
            'currency' => 'USD',
            'prize_pool' => 5000,
            'settings' => ['best_of' => 'bo3', 'auto_approve' => true, 'third_place_match' => true, 'waitlist_enabled' => true],
            'rules_summary' => 'Best-of-three series across a map veto. Standard competitive ruleset with referee oversight.',
            'is_featured' => true,
            'published_at' => now()->subDays(5),
        ]);

        $this->addRules($masters);
        $this->registerTeams($masters, $valorantTeams);
        $this->addPrizes($masters, [1 => 2500, 2 => 1500, 3 => 1000]);

        $cs2Open = Tournament::create([
            'organizer_id' => $organizer->id,
            'game_id' => $cs2->id,
            'title' => 'Arena X CS2 Open #1',
            'slug' => 'arena-x-cs2-open-1',
            'description' => 'The first Arena X Counter-Strike 2 open bracket. Four squads, single elimination, one champion.',
            'region' => 'EU',
            'platform' => 'PC',
            'category' => 'open',
            'participant_type' => 'team',
            'format' => 'single_elimination',
            'status' => 'completed',
            'max_participants' => 4,
            'min_participants' => 2,
            'registration_starts_at' => now()->subDays(14),
            'registration_ends_at' => now()->subDays(10),
            'starts_at' => now()->subDays(3),
            'ends_at' => now()->subDays(2),
            'entry_fee' => 0,
            'currency' => 'USD',
            'prize_pool' => 2000,
            'settings' => ['best_of' => 'bo3', 'auto_approve' => true, 'auto_verify_results' => true],
            'rules_summary' => 'Single elimination. All series best-of-three. Standard CS2 competitive rules.',
            'published_at' => now()->subDays(14),
            'completed_at' => now()->subDays(2),
        ]);

        $this->addRules($cs2Open);
        $this->registerTeams($cs2Open, $cs2Teams);
        $this->addPrizes($cs2Open, [1 => 1200, 2 => 800]);

        $invitational = Tournament::create([
            'organizer_id' => $organizer->id,
            'game_id' => $pubg->id,
            'title' => 'Arena X PUBG Mobile Invitational',
            'slug' => 'arena-x-pubg-mobile-invitational',
            'description' => 'Three rounds. Eight squads. Erangel to Miramar. The Arena X PUBG Mobile Invitational is live now.',
            'region' => 'APAC',
            'platform' => 'Mobile',
            'category' => 'invitational',
            'participant_type' => 'team',
            'format' => 'battle_royale',
            'status' => 'live',
            'max_participants' => 8,
            'min_participants' => 4,
            'registration_starts_at' => now()->subDays(12),
            'registration_ends_at' => now()->subDays(4),
            'starts_at' => now()->subHours(2),
            'ends_at' => now()->addHours(4),
            'entry_fee' => 0,
            'currency' => 'USD',
            'prize_pool' => 3000,
            'settings' => ['rounds' => 3, 'auto_approve' => true, 'auto_verify_results' => true],
            'rules_summary' => 'Three-round battle royale. Placement points plus one point per elimination. Highest total after three rounds wins.',
            'is_featured' => true,
            'published_at' => now()->subDays(12),
        ]);

        $this->addRules($invitational);
        $this->registerTeams($invitational, $pubgTeams);
        $this->addPrizes($invitational, [1 => 1800, 2 => 900, 3 => 300]);

        $dotaClash = Tournament::create([
            'organizer_id' => $organizer->id,
            'game_id' => $dota->id,
            'title' => 'Arena X Dota 2 Clash',
            'slug' => 'arena-x-dota-2-clash',
            'description' => 'A new Dota 2 clash is forming. Assemble your five, register your squad and prepare for the draft.',
            'region' => 'Global',
            'platform' => 'PC',
            'category' => 'community',
            'participant_type' => 'team',
            'format' => 'double_elimination',
            'status' => 'registration_open',
            'max_participants' => 16,
            'min_participants' => 4,
            'registration_starts_at' => now()->subDay(),
            'registration_ends_at' => now()->addDays(12),
            'starts_at' => now()->addDays(14),
            'ends_at' => now()->addDays(16),
            'entry_fee' => 25,
            'currency' => 'USD',
            'prize_pool' => 4000,
            'settings' => ['best_of' => 'bo3', 'reset_final' => true, 'waitlist_enabled' => true],
            'rules_summary' => 'Double elimination with a best-of-three grand final and bracket reset. Entry fee is per team.',
            'is_featured' => true,
            'published_at' => now(),
        ]);

        $this->addRules($dotaClash);
        $this->addPrizes($dotaClash, [1 => 2000, 2 => 1200, 3 => 800]);

        TournamentAnnouncement::create([
            'tournament_id' => $masters->id,
            'user_id' => $organizer->id,
            'title' => 'Masters registration now open',
            'body' => 'Registration for the Arena X Valorant Masters is officially open. Captains can register their roster from the tournament page. Registration closes in three days.',
            'is_pinned' => true,
        ]);

        TournamentAnnouncement::create([
            'tournament_id' => $invitational->id,
            'user_id' => $organizer->id,
            'title' => 'Round 1 results and Round 2 rooms',
            'body' => 'Round 1 is in the books. Room credentials for Round 2 have been published to team captains. Good luck!',
            'is_pinned' => true,
        ]);

        $brackets = app(BracketService::class);
        $brackets->generateForTournament($cs2Open);
        $brackets->generateForTournament($invitational);

        $this->simulateCs2Results($cs2Open, $organizer);

        $resultService = app(ResultService::class);
        $roundOne = $invitational->matches()->where('round', 1)->first();

        if ($roundOne) {
            $entries = $roundOne->participants()->orderBy('id')->get()->values()->map(
                fn ($participant, $index) => [
                    'participant_id' => $participant->tournament_participant_id,
                    'score' => max(0, 10 - $index),
                    'placement' => $index + 1,
                    'eliminations' => max(1, 9 - $index),
                ]
            )->all();

            $resultService->submit($roundOne, $organizer, [
                'participants' => $entries,
                'notes' => 'Round 1 official results.',
            ]);
        }

        $roundTwo = $invitational->matches()->where('round', 2)->first();

        if ($roundTwo) {
            $roundTwo->update(['status' => 'live', 'scheduled_at' => now()->subMinutes(20)]);
        }

        $packages = [
            ['name' => 'Title Sponsor', 'slug' => 'title', 'level' => 'title', 'price' => 25000, 'benefits' => ['Naming rights', 'Main stage logo', 'Broadcast integration']],
            ['name' => 'Platinum Sponsor', 'slug' => 'platinum', 'level' => 'platinum', 'price' => 10000, 'benefits' => ['Homepage placement', 'Tournament page logo']],
            ['name' => 'Gold Sponsor', 'slug' => 'gold', 'level' => 'gold', 'price' => 5000, 'benefits' => ['Bracket branding', 'Announcement mention']],
            ['name' => 'Community Partner', 'slug' => 'community', 'level' => 'partner', 'price' => 0, 'benefits' => ['Community listings']],
        ];

        foreach ($packages as $package) {
            SponsorshipPackage::updateOrCreate(['slug' => $package['slug']], $package + ['currency' => 'USD', 'is_active' => true]);
        }

        $sponsor = Sponsor::updateOrCreate(
            ['slug' => 'vortex-energy'],
            [
                'user_id' => $sponsorUser->id,
                'company_name' => 'Vortex Energy',
                'logo_url' => null,
                'website' => 'https://example.com/vortex',
                'description' => 'Official energy drink partner of Arena X. Fuel for the next generation of competitors.',
                'contact_name' => 'Alex Vane',
                'contact_email' => 'partners@example.com',
                'contact_phone' => '+1 555 0100',
                'category' => 'beverage',
                'status' => 'approved',
            ]
        );

        $titlePackage = SponsorshipPackage::where('slug', 'title')->first();

        TournamentSponsor::updateOrCreate(
            ['tournament_id' => $masters->id, 'sponsor_id' => $sponsor->id],
            ['package_id' => $titlePackage?->id, 'placement' => 'main', 'starts_at' => now(), 'ends_at' => now()->addMonths(2)]
        );

        foreach ([
            ['Arena X announces 2026 competitive calendar', 'arena-x-2026-calendar', 'Arena X reveals a stacked 2026 calendar across nine titles, with expanded open circuits and a new global finals series.', 'The 2026 Arena X competitive calendar is here. From regional open circuits to the Arena X Global Finals, this season is built to give more players a path to the stage.'],
            ['How to prepare your roster for Masters', 'prepare-roster-for-masters', 'Roster locks, eligibility checks and the five things every captain should confirm before registration closes.', 'Captains should confirm player eligibility, in-game IDs, substitute designations and availability before the registration deadline.'],
            ['Inside the Arena X anti-cheat and fair play policy', 'arena-x-fair-play-policy', 'A transparent look at how officials review evidence, handle disputes and protect competitive integrity.', 'Competitive integrity is a shared responsibility. Our referees review every piece of submitted evidence and maintain a complete audit trail.'],
        ] as [$title, $slug, $excerpt, $body]) {
            NewsPost::updateOrCreate(
                ['slug' => $slug],
                [
                    'author_id' => $admin->id,
                    'title' => $title,
                    'excerpt' => $excerpt,
                    'body' => $body,
                    'status' => 'published',
                    'published_at' => now()->subDays(rand(1, 5)),
                ]
            );
        }

        foreach ([
            ['site_name', 'ARENA X', 'string', 'general', true],
            ['site_tagline', 'Compete. Rise. Reign.', 'string', 'general', true],
            ['support_email', 'support@arenax.gg', 'string', 'general', true],
            ['default_timezone', 'UTC', 'string', 'regional', false],
            ['default_currency', 'USD', 'string', 'regional', false],
            ['maintenance_mode', '0', 'boolean', 'system', true],
            ['ranking_algorithm', 'points', 'string', 'competition', false],
            ['ranking_elo_k', '24', 'integer', 'competition', false],
            ['max_upload_mb', '10', 'integer', 'system', false],
            ['platform_commission_percent', '5', 'string', 'payments', false],
        ] as [$key, $value, $type, $group, $public]) {
            SystemSetting::updateOrCreate(['key' => $key], ['value' => $value, 'type' => $type, 'group' => $group, 'is_public' => $public]);
        }

        foreach ([
            ['Free', 'free', 0, ['1 active tournament', 'Community support']],
            ['Pro Organizer', 'pro', 49, ['Unlimited tournaments', 'Analytics exports', 'Priority support']],
            ['Elite Organizer', 'elite', 149, ['Everything in Pro', 'Sponsor marketplace', 'Dedicated success manager']],
        ] as [$name, $slug, $price, $features]) {
            SubscriptionPlan::updateOrCreate(['slug' => $slug], ['name' => $name, 'price' => $price, 'currency' => 'USD', 'interval' => 'monthly', 'features' => $features, 'is_active' => true]);
        }

        app(RankingService::class)->rebuildAll();

        $this->command?->info('Demo data seeded: '.count($players).' players, 20 teams, 4 tournaments.');
    }

    private function createUser(string $name, string $username, string $email, string $role, string $country, string $region): User
    {
        $user = User::firstOrCreate(
            ['email' => $email],
            [
                'name' => $name,
                'username' => $username,
                'password' => Hash::make('Password123!'),
                'status' => 'active',
                'email_verified_at' => now(),
            ]
        );

        if (! $user->hasAnyRole(array_map(fn ($r) => $r->value, UserRole::cases()))) {
            $user->assignRole($role);
        }

        UserProfile::updateOrCreate(
            ['user_id' => $user->id],
            [
                'full_name' => $name,
                'country' => $country,
                'region' => $region,
                'timezone' => 'UTC',
                'profile_visibility' => 'public',
                'gaming_platform' => 'PC',
                'in_game_username' => $username,
                'in_game_id' => strtoupper($username).'-'.rand(1000, 9999),
                'bio' => 'Competitive player on Arena X.',
            ]
        );

        return $user;
    }

    private function createTeams(array $players, int $offset, int $count, int $size, Game $game, array $names): array
    {
        $teams = [];

        for ($i = 0; $i < $count; $i++) {
            $roster = array_slice($players, ($offset + $i * $size) % max(1, count($players) - $size), $size);

            if (count($roster) < $size) {
                $roster = array_slice($players, 0, $size);
            }

            $owner = $roster[0];

            if (! $owner->hasRole(UserRole::TeamOwner->value)) {
                $owner->assignRole(UserRole::TeamOwner->value);
            }

            $team = Team::updateOrCreate(
                ['slug' => Str::slug($names[$i])],
                [
                    'owner_id' => $owner->id,
                    'captain_id' => $owner->id,
                    'game_id' => $game->id,
                    'name' => $names[$i],
                    'country' => $owner->profile?->country,
                    'region' => $owner->profile?->region,
                    'description' => $names[$i].' competes in '.$game->name.' on Arena X.',
                    'contact_email' => $owner->email,
                    'status' => 'active',
                ]
            );

            foreach ($roster as $index => $player) {
                TeamMember::updateOrCreate(
                    ['team_id' => $team->id, 'user_id' => $player->id],
                    [
                        'role' => $index === 0 ? 'owner' : 'player',
                        'position' => $game->positions[$index % max(1, count($game->positions))] ?? null,
                        'is_starter' => true,
                        'status' => 'active',
                        'joined_at' => now()->subMonths(2),
                    ]
                );
            }

            $teams[] = $team->fresh(['activeMembers.user']);
        }

        return $teams;
    }

    private function registerTeams(Tournament $tournament, array $teams): void
    {
        foreach (array_values($teams) as $index => $team) {
            $registration = TournamentRegistration::updateOrCreate(
                ['tournament_id' => $tournament->id, 'team_id' => $team->id],
                [
                    'registered_by' => $team->owner_id,
                    'user_id' => null,
                    'status' => 'approved',
                    'seed' => $index + 1,
                    'roster' => ['users' => $team->activeMembers->pluck('user_id')->all()],
                    'payment_status' => 'not_required',
                    'reviewed_at' => now(),
                    'reviewed_by' => $tournament->organizer_id,
                ]
            );

            TournamentParticipant::updateOrCreate(
                ['tournament_id' => $tournament->id, 'team_id' => $team->id],
                [
                    'registration_id' => $registration->id,
                    'participant_type' => 'team',
                    'user_id' => null,
                    'seed' => $index + 1,
                    'status' => 'active',
                ]
            );
        }
    }

    private function addRules(Tournament $tournament): void
    {
        foreach ([
            ['general', 'Tournament format', 'Matches are played according to the published format. Officials may adjust scheduling for operational reasons.'],
            ['fair_play', 'Fair play', 'Cheating, account sharing, match fixing and abusive conduct are prohibited and may result in disqualification.'],
            ['disputes', 'Disputes', 'Disputes must be filed through the platform within 30 minutes of the match ending and include supporting evidence.'],
        ] as $index => [$section, $title, $content]) {
            TournamentRule::updateOrCreate(
                ['tournament_id' => $tournament->id, 'title' => $title],
                ['section' => $section, 'content' => $content, 'sort_order' => $index + 1]
            );
        }
    }

    private function addPrizes(Tournament $tournament, array $amounts): void
    {
        foreach ($amounts as $placement => $amount) {
            TournamentPrizeDistribution::updateOrCreate(
                ['tournament_id' => $tournament->id, 'placement' => $placement],
                [
                    'label' => match ($placement) {
                        1 => 'Champion', 2 => 'Runner-up', 3 => 'Third place', default => 'Place #'.$placement
                    },
                    'amount' => $amount,
                    'currency' => $tournament->currency,
                    'status' => 'pending',
                ]
            );
        }
    }

    private function simulateCs2Results(Tournament $tournament, User $organizer): void
    {
        $resultService = app(ResultService::class);
        $maxRound = (int) $tournament->matches()->max('round');

        for ($round = 1; $round <= $maxRound; $round++) {
            $matches = $tournament->matches()
                ->where('round', $round)
                ->orderBy('position')
                ->get();

            foreach ($matches as $match) {
                $match->refresh();

                if ($match->status === 'completed' || $match->participants()->count() < 2) {
                    continue;
                }

                $participants = $match->participants()->orderBy('side')->get()->values();
                $winnerSide = $round === $maxRound ? 2 : 1;
                $winner = $participants[$winnerSide - 1] ?? $participants->first();

                $entries = $participants->map(function ($participant, $index) use ($winner) {
                    return [
                        'participant_id' => $participant->tournament_participant_id,
                        'score' => $participant->id === $winner->id ? 2 : 1,
                        'placement' => $participant->id === $winner->id ? 1 : 2,
                        'eliminations' => 0,
                    ];
                })->all();

                try {
                    $resultService->submit($match, $organizer, [
                        'participants' => $entries,
                        'notes' => 'Seeded demo result.',
                    ]);
                } catch (\Throwable $exception) {
                    $this->command?->warn('Could not seed result for match '.$match->id.': '.$exception->getMessage());
                }
            }
        }
    }
}

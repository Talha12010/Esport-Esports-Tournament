<?php

namespace Database\Seeders;

use App\Models\Game;
use App\Models\GamePlayerField;
use App\Models\GameRule;
use App\Models\GameScoringConfig;
use Illuminate\Database\Seeder;

class GameSeeder extends Seeder
{
    public function run(): void
    {
        $games = [
            [
                'name' => 'PUBG Mobile', 'slug' => 'pubg-mobile', 'game_type' => 'battle_royale',
                'description' => 'Mobile battle royale where squads fight to be the last team standing across Erangel, Miramar and more.',
                'team_size' => 4, 'min_roster' => 4, 'max_roster' => 6, 'scoring_type' => 'placement',
                'platforms' => ['Android', 'iOS'], 'positions' => ['IGL', 'Fragger', 'Support', 'Sniper'],
                'match_types' => ['Squad', 'Duo', 'Solo'], 'sort_order' => 1,
            ],
            [
                'name' => 'PUBG: Battlegrounds', 'slug' => 'pubg-pc', 'game_type' => 'battle_royale',
                'description' => 'The original tactical battle royale on PC. Drop in, loot up and outlast every squad.',
                'team_size' => 4, 'min_roster' => 4, 'max_roster' => 6, 'scoring_type' => 'placement',
                'platforms' => ['PC'], 'positions' => ['IGL', 'Fragger', 'Support', 'Sniper'],
                'match_types' => ['Squad', 'Duo', 'Solo'], 'sort_order' => 2,
            ],
            [
                'name' => 'Valorant', 'slug' => 'valorant', 'game_type' => 'tactical_shooter',
                'description' => 'A 5v5 character-based tactical shooter where precise gunplay meets unique agent abilities.',
                'team_size' => 5, 'min_roster' => 5, 'max_roster' => 7, 'scoring_type' => 'head_to_head',
                'platforms' => ['PC'], 'positions' => ['Duelist', 'Controller', 'Initiator', 'Sentinel', 'Flex'],
                'match_types' => ['Bo1', 'Bo3', 'Bo5'], 'sort_order' => 3,
            ],
            [
                'name' => 'Counter-Strike 2', 'slug' => 'counter-strike-2', 'game_type' => 'tactical_shooter',
                'description' => 'The next era of the world\'s premier tactical FPS. Five versus five, economy and utility mastery.',
                'team_size' => 5, 'min_roster' => 5, 'max_roster' => 7, 'scoring_type' => 'head_to_head',
                'platforms' => ['PC'], 'positions' => ['Entry', 'AWPer', 'Support', 'IGL', 'Lurker'],
                'match_types' => ['Bo1', 'Bo3', 'Bo5'], 'sort_order' => 4,
            ],
            [
                'name' => 'Dota 2', 'slug' => 'dota-2', 'game_type' => 'moba',
                'description' => 'A deeply strategic 5v5 MOBA with over a hundred heroes and endless draft possibilities.',
                'team_size' => 5, 'min_roster' => 5, 'max_roster' => 7, 'scoring_type' => 'head_to_head',
                'platforms' => ['PC'], 'positions' => ['Carry', 'Mid', 'Offlane', 'Support', 'Hard Support'],
                'match_types' => ['Bo1', 'Bo3', 'Bo5'], 'sort_order' => 5,
            ],
            [
                'name' => 'Mobile Legends: Bang Bang', 'slug' => 'mobile-legends', 'game_type' => 'moba',
                'description' => 'Fast-paced mobile MOBA action. Five players, three lanes and one objective: the enemy base.',
                'team_size' => 5, 'min_roster' => 5, 'max_roster' => 6, 'scoring_type' => 'head_to_head',
                'platforms' => ['Android', 'iOS'], 'positions' => ['Gold', 'EXP', 'Mid', 'Roamer', 'Jungler'],
                'match_types' => ['Bo1', 'Bo3', 'Bo5', 'Bo7'], 'sort_order' => 6,
            ],
            [
                'name' => 'Free Fire', 'slug' => 'free-fire', 'game_type' => 'battle_royale',
                'description' => 'A quick-paced mobile battle royale with 50 players, fast matches and signature characters.',
                'team_size' => 4, 'min_roster' => 4, 'max_roster' => 5, 'scoring_type' => 'placement',
                'platforms' => ['Android', 'iOS'], 'positions' => ['Rusher', 'Sniper', 'Support', 'IGL'],
                'match_types' => ['Squad', 'Duo', 'Solo'], 'sort_order' => 7,
            ],
            [
                'name' => 'Call of Duty', 'slug' => 'call-of-duty', 'game_type' => 'tactical_shooter',
                'description' => 'Arcade-grade competitive FPS. Fast movement, respawn modes and Search & Destroy drama.',
                'team_size' => 4, 'min_roster' => 4, 'max_roster' => 6, 'scoring_type' => 'head_to_head',
                'platforms' => ['PC', 'PlayStation', 'Xbox'], 'positions' => ['SMG', 'AR', 'Flex', 'Objective'],
                'match_types' => ['Bo3', 'Bo5'], 'sort_order' => 8,
            ],
            [
                'name' => 'Fortnite', 'slug' => 'fortnite', 'game_type' => 'battle_royale',
                'description' => 'Build, battle and be the last squad standing in Epic\'s ever-evolving battle royale.',
                'team_size' => 4, 'min_roster' => 2, 'max_roster' => 4, 'scoring_type' => 'placement',
                'platforms' => ['PC', 'PlayStation', 'Xbox', 'Switch'], 'positions' => ['Fragger', 'Support', 'IGL', 'Builder'],
                'match_types' => ['Squad', 'Duo', 'Solo'], 'sort_order' => 9,
            ],
            [
                'name' => 'Other / Custom', 'slug' => 'other', 'game_type' => 'other',
                'description' => 'Custom community game configurations managed by platform administrators.',
                'team_size' => 1, 'min_roster' => 1, 'max_roster' => 10, 'scoring_type' => 'head_to_head',
                'platforms' => ['PC', 'Mobile', 'Console'], 'positions' => ['Player'],
                'match_types' => ['Bo1', 'Bo3'], 'sort_order' => 99, 'is_active' => false,
            ],
        ];

        foreach ($games as $data) {
            $game = Game::updateOrCreate(['slug' => $data['slug']], $data);

            GameScoringConfig::updateOrCreate(
                ['game_id' => $game->id, 'is_default' => true],
                [
                    'name' => $game->scoring_type === 'placement' ? 'Standard Battle Royale' : 'Standard Head-to-Head',
                    'config' => $game->scoring_type === 'placement'
                        ? [
                            'type' => 'placement',
                            'placement_points' => ['1' => 15, '2' => 12, '3' => 10, '4' => 8, '5' => 6, '6' => 4, '7' => 2, '8' => 1],
                            'elimination_points' => 1,
                            'elimination_points_enabled' => true,
                        ]
                        : [
                            'type' => 'head_to_head',
                            'win_points' => 3,
                            'draw_points' => 1,
                            'loss_points' => 0,
                            'best_of' => ['bo1', 'bo3', 'bo5'],
                        ],
                ]
            );

            foreach (['In-game username' => 'in_game_username', 'In-game player ID' => 'in_game_id'] as $label => $key) {
                GamePlayerField::updateOrCreate(
                    ['game_id' => $game->id, 'key' => $key],
                    ['label' => $label, 'type' => 'text', 'required' => true, 'sort_order' => $key === 'in_game_username' ? 1 : 2]
                );
            }

            GameRule::updateOrCreate(
                ['game_id' => $game->id, 'title' => 'Fair play'],
                [
                    'section' => 'fair_play',
                    'content' => 'All participants must compete honestly. Cheating, scripting, teaming and account sharing are prohibited and result in disqualification.',
                    'sort_order' => 1,
                ]
            );
            GameRule::updateOrCreate(
                ['game_id' => $game->id, 'title' => 'Match setup'],
                [
                    'section' => 'match_rules',
                    'content' => 'Players must join the official room within 10 minutes of the scheduled start. Match officials may adjust settings for connectivity issues.',
                    'sort_order' => 2,
                ]
            );
        }
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\GameResource;
use App\Models\Game;
use App\Models\GamePlayerField;
use App\Models\GameRule;
use App\Models\GameScoringConfig;
use App\Models\GamePlatform;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class GameController extends Controller
{
    public function index(Request $request)
    {
        $query = Game::query()->withCount('tournaments');

        if ($request->boolean('include_inactive')) {
            $this->requireAdmin();
        } else {
            $query->where('is_active', true);
        }

        if ($search = $request->string('q')->toString()) {
            $query->where(fn ($builder) => $builder
                ->where('name', 'like', "%{$search}%")
                ->orWhere('slug', 'like', "%{$search}%"));
        }

        return GameResource::collection($query->orderBy('sort_order')->orderBy('name')->paginate(50));
    }

    public function show(string $game)
    {
        $model = $this->resolveGame($game);

        if (! $model->is_active && ! request()->user()?->isAdministrator()) {
            abort(404);
        }

        return $this->ok(new GameResource($model->load([
            'scoringConfigs',
            'rules',
            'playerFields',
        ])));
    }

    public function store(Request $request)
    {
        $this->requireAdmin();
        $data = $this->validated($request);

        $game = DB::transaction(function () use ($data) {
            $game = Game::create(collect($data)->except([
                'scoring_configs', 'rules', 'player_fields', 'game_platforms',
            ])->all() + [
                'slug' => Str::slug($data['name']),
            ]);

            $this->syncRelations($game, $data);

            AuditLogger::log('game.created', $game, ['name' => $game->name]);

            return $game;
        });

        return $this->ok(new GameResource($game->load(['scoringConfigs', 'rules', 'playerFields'])), 'Game created.', 201);
    }

    public function update(Request $request, Game $game)
    {
        $this->requireAdmin();
        $data = $this->validated($request, $game);

        DB::transaction(function () use ($game, $data) {
            $payload = collect($data)->except([
                'scoring_configs', 'rules', 'player_fields', 'game_platforms',
            ])->all();

            if (isset($payload['name']) && $payload['name'] !== $game->name) {
                $payload['slug'] = Str::slug($payload['name']);
            }

            $game->update($payload);
            $this->syncRelations($game, $data);

            AuditLogger::log('game.updated', $game, ['fields' => array_keys($payload)]);
        });

        return $this->ok(new GameResource($game->fresh()->load(['scoringConfigs', 'rules', 'playerFields'])), 'Game updated.');
    }

    public function destroy(Game $game)
    {
        $this->requireAdmin();

        if ($game->tournaments()->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'Games with tournaments cannot be deleted. Deactivate the game instead.',
            ], 422);
        }

        $game->delete();
        AuditLogger::log('game.deleted', $game);

        return $this->ok(null, 'Game deleted.');
    }

    private function resolveGame(string $game): Game
    {
        return Game::where('slug', $game)->when(is_numeric($game), fn ($query) => $query->orWhere('id', (int) $game))->firstOrFail();
    }

    private function validated(Request $request, ?Game $game = null): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'logo_url' => ['nullable', 'url', 'max:500'],
            'banner_url' => ['nullable', 'url', 'max:500'],
            'description' => ['nullable', 'string'],
            'game_type' => ['nullable', 'string', 'max:30'],
            'team_size' => ['nullable', 'integer', 'min:1', 'max:100'],
            'min_roster' => ['nullable', 'integer', 'min:1', 'max:100'],
            'max_roster' => ['nullable', 'integer', 'min:1', 'max:100'],
            'platforms' => ['nullable', 'array'],
            'platforms.*' => ['string', 'max:40'],
            'positions' => ['nullable', 'array'],
            'positions.*' => ['string', 'max:40'],
            'match_types' => ['nullable', 'array'],
            'match_types.*' => ['string', 'max:40'],
            'scoring_type' => ['nullable', Rule::in(['head_to_head', 'placement', 'points'])],
            'is_active' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'scoring_configs' => ['nullable', 'array'],
            'scoring_configs.*.name' => ['required_with:scoring_configs', 'string', 'max:120'],
            'scoring_configs.*.config' => ['required_with:scoring_configs', 'array'],
            'scoring_configs.*.is_default' => ['nullable', 'boolean'],
            'rules' => ['nullable', 'array'],
            'rules.*.section' => ['nullable', 'string', 'max:60'],
            'rules.*.title' => ['required_with:rules', 'string', 'max:160'],
            'rules.*.content' => ['required_with:rules', 'string'],
            'rules.*.sort_order' => ['nullable', 'integer', 'min:0'],
            'player_fields' => ['nullable', 'array'],
            'player_fields.*.key' => ['required_with:player_fields', 'string', 'max:60'],
            'player_fields.*.label' => ['required_with:player_fields', 'string', 'max:120'],
            'player_fields.*.type' => ['nullable', 'string', 'max:20'],
            'player_fields.*.required' => ['nullable', 'boolean'],
            'player_fields.*.options' => ['nullable', 'array'],
            'player_fields.*.sort_order' => ['nullable', 'integer', 'min:0'],
            'game_platforms' => ['nullable', 'array'],
            'game_platforms.*' => ['string', 'max:40'],
        ]);

        if ($game) {
            $data['name'] = $data['name'] ?? $game->name;
        }

        return $data;
    }

    private function syncRelations(Game $game, array $data): void
    {
        if (array_key_exists('scoring_configs', $data)) {
            $game->scoringConfigs()->delete();

            foreach ($data['scoring_configs'] ?? [] as $config) {
                GameScoringConfig::create([
                    'game_id' => $game->id,
                    'name' => $config['name'],
                    'config' => $config['config'],
                    'is_default' => (bool) ($config['is_default'] ?? false),
                ]);
            }
        }

        if (array_key_exists('rules', $data)) {
            $game->rules()->delete();

            foreach (array_values($data['rules'] ?? []) as $index => $rule) {
                GameRule::create([
                    'game_id' => $game->id,
                    'section' => $rule['section'] ?? 'general',
                    'title' => $rule['title'],
                    'content' => $rule['content'],
                    'sort_order' => $rule['sort_order'] ?? $index + 1,
                ]);
            }
        }

        if (array_key_exists('player_fields', $data)) {
            $game->playerFields()->delete();

            foreach (array_values($data['player_fields'] ?? []) as $index => $field) {
                GamePlayerField::create([
                    'game_id' => $game->id,
                    'key' => $field['key'],
                    'label' => $field['label'],
                    'type' => $field['type'] ?? 'text',
                    'required' => (bool) ($field['required'] ?? false),
                    'options' => $field['options'] ?? null,
                    'sort_order' => $field['sort_order'] ?? $index + 1,
                ]);
            }
        }

        if (array_key_exists('game_platforms', $data)) {
            $game->platforms()->delete();

            foreach (array_unique($data['game_platforms'] ?? []) as $platform) {
                GamePlatform::create([
                    'game_id' => $game->id,
                    'name' => $platform,
                    'slug' => Str::slug($platform),
                ]);
            }
        }
    }
}

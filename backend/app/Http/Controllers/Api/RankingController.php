<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\GameResource;
use App\Http\Resources\RankingResource;
use App\Models\Game;
use App\Models\Ranking;
use App\Models\RankingHistory;
use App\Services\RankingService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class RankingController extends Controller
{
    public function players(Request $request)
    {
        return $this->rankings($request, 'user');
    }

    public function teams(Request $request)
    {
        return $this->rankings($request, 'team');
    }

    public function games(Request $request)
    {
        $games = Game::where('is_active', true)
            ->withCount('tournaments')
            ->orderBy('sort_order')
            ->get();

        $gameId = $request->filled('game') ? (int) $request->input('game') : null;
        $limit = min(25, max(1, (int) $request->input('limit', 10)));

        $payload = $games->when($gameId, fn ($collection) => $collection->where('id', $gameId))->map(function (Game $game) use ($limit) {
            $players = Ranking::with(['subject.profile', 'game'])
                ->where('subject_type', 'user')
                ->where('game_id', $game->id)
                ->where('scope', 'game')
                ->orderBy('rank')
                ->limit($limit)
                ->get();

            $teams = Ranking::with(['subject', 'game'])
                ->where('subject_type', 'team')
                ->where('game_id', $game->id)
                ->where('scope', 'game')
                ->orderBy('rank')
                ->limit($limit)
                ->get();

            return [
                'game' => new GameResource($game),
                'players' => RankingResource::collection($players),
                'teams' => RankingResource::collection($teams),
            ];
        })->values();

        return $this->ok($payload);
    }

    public function history(Request $request)
    {
        $query = RankingHistory::query()
            ->when($request->filled('subject_type'), fn ($builder) => $builder->where('subject_type', $request->string('subject_type')))
            ->when($request->filled('subject_id'), fn ($builder) => $builder->where('subject_id', (int) $request->input('subject_id')))
            ->when($request->filled('game_id'), fn ($builder) => $builder->where('game_id', (int) $request->input('game_id')))
            ->when($request->filled('scope'), fn ($builder) => $builder->where('scope', $request->string('scope')));

        return $this->ok($query->latest('recorded_at')->paginate(50));
    }

    public function me(Request $request)
    {
        $user = $request->user();

        $playerRankings = Ranking::with('game')
            ->where('subject_type', 'user')
            ->where('subject_id', $user->id)
            ->orderBy('scope')
            ->get();

        $teams = $user->teams()->pluck('teams.id');

        $teamRankings = Ranking::with(['game', 'subject'])
            ->where('subject_type', 'team')
            ->whereIn('subject_id', $teams)
            ->orderBy('scope')
            ->get();

        return $this->ok([
            'player' => RankingResource::collection($playerRankings),
            'teams' => RankingResource::collection($teamRankings),
        ]);
    }

    public function rebuild(Request $request, RankingService $service)
    {
        $this->requireAdmin();

        $data = $request->validate([
            'game_id' => ['nullable', 'exists:games,id'],
        ]);

        if (! empty($data['game_id'])) {
            $service->rebuildGame(Game::findOrFail($data['game_id']));
        } else {
            $service->rebuildAll();
        }

        return $this->ok(null, 'Rankings rebuilt.');
    }

    private function rankings(Request $request, string $subjectType)
    {
        $data = $request->validate([
            'scope' => ['nullable', Rule::in(['game', 'country', 'global'])],
            'game_id' => ['nullable', 'exists:games,id'],
            'country' => ['nullable', 'string', 'max:80'],
            'q' => ['nullable', 'string', 'max:100'],
        ]);

        $scope = $data['scope'] ?? 'global';
        $query = Ranking::query()
            ->with(['game', 'subject'])
            ->where('subject_type', $subjectType)
            ->where('scope', $scope);

        if ($scope === 'game') {
            $gameId = $data['game_id'] ?? null;

            if (! $gameId) {
                abort(422, 'A game_id is required for game scope rankings.');
            }

            $query->where('game_id', $gameId);
        }

        if ($scope === 'country') {
            $country = $data['country'] ?? null;

            if (! $country) {
                abort(422, 'A country is required for country scope rankings.');
            }

            $query->where('scope_value', $country);
        }

        if ($scope === 'global') {
            $query->whereNull('game_id');
        }

        if ($search = $data['q'] ?? null) {
            $query->whereHasMorph('subject', [\App\Models\User::class, \App\Models\Team::class], function ($builder) use ($search) {
                if ($builder->getModel() instanceof \App\Models\User) {
                    $builder->where('name', 'like', "%{$search}%")->orWhere('username', 'like', "%{$search}%");
                } else {
                    $builder->where('name', 'like', "%{$search}%");
                }
            });
        }

        return RankingResource::collection($query->orderBy('rank')->paginate(50)->withQueryString());
    }
}

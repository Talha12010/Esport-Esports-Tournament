<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Game;
use App\Models\NewsPost;
use App\Models\SearchHistory;
use App\Models\Team;
use App\Models\Tournament;
use App\Models\User;
use Illuminate\Http\Request;

class SearchController extends Controller
{
    public function search(Request $request)
    {
        $data = $request->validate([
            'q' => ['required', 'string', 'min:2', 'max:100'],
            'type' => ['nullable', 'string', 'max:20'],
        ]);

        $term = $data['q'];
        $type = $data['type'] ?? null;
        $results = [];

        if (! $type || $type === 'games') {
            $results['games'] = Game::where('is_active', true)
                ->where('name', 'like', "%{$term}%")
                ->limit(5)
                ->get(['id', 'name', 'slug', 'logo_url', 'game_type']);
        }

        if (! $type || $type === 'tournaments') {
            $results['tournaments'] = Tournament::with('game:id,name,slug')
                ->whereNotIn('status', ['draft', 'private'])
                ->where(fn ($query) => $query->where('title', 'like', "%{$term}%")->orWhere('description', 'like', "%{$term}%"))
                ->limit(8)
                ->get(['id', 'title', 'slug', 'game_id', 'status', 'starts_at', 'banner_url', 'prize_pool']);
        }

        if (! $type || $type === 'teams') {
            $results['teams'] = Team::with('game:id,name,slug')
                ->where('name', 'like', "%{$term}%")
                ->limit(8)
                ->get(['id', 'name', 'slug', 'game_id', 'logo_url', 'country', 'region']);
        }

        if (! $type || $type === 'players') {
            $results['players'] = User::with('profile:id,user_id,country,avatar_url')
                ->where(fn ($query) => $query->where('username', 'like', "%{$term}%")->orWhere('name', 'like', "%{$term}%"))
                ->limit(8)
                ->get(['id', 'name', 'username', 'avatar_url']);
        }

        if (! $type || $type === 'news') {
            $results['news'] = NewsPost::published()
                ->where(fn ($query) => $query->where('title', 'like', "%{$term}%")->orWhere('excerpt', 'like', "%{$term}%"))
                ->limit(5)
                ->get(['id', 'title', 'slug', 'excerpt', 'image_url', 'published_at']);
        }

        $count = collect($results)->flatten(1)->count();

        SearchHistory::create([
            'user_id' => $request->user()?->id,
            'query' => $term,
            'results_count' => $count,
        ]);

        return $this->ok([
            'query' => $term,
            'results' => $results,
            'total' => $count,
        ]);
    }

    public function history(Request $request)
    {
        $history = SearchHistory::where('user_id', $request->user()->id)
            ->latest()
            ->limit(20)
            ->get();

        return $this->ok($history);
    }

    public function clearHistory(Request $request)
    {
        SearchHistory::where('user_id', $request->user()->id)->delete();

        return $this->ok(null, 'Search history cleared.');
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Follow;
use App\Models\Team;
use App\Models\Tournament;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class FollowController extends Controller
{
    private const TYPES = [
        'tournament' => Tournament::class,
        'team' => Team::class,
        'user' => User::class,
    ];

    public function index(Request $request)
    {
        $follows = Follow::with('followable')
            ->where('follower_id', $request->user()->id)
            ->when($request->filled('type'), fn ($query) => $query->where('followable_type', self::TYPES[$request->string('type')->toString()] ?? ''))
            ->latest()
            ->get();

        return $this->ok($follows);
    }

    public function toggle(Request $request)
    {
        $data = $request->validate([
            'followable_type' => ['required', Rule::in(array_keys(self::TYPES))],
            'followable_id' => ['required', 'integer'],
        ]);

        $modelClass = self::TYPES[$data['followable_type']];
        /** @var Model $model */
        $model = $modelClass::findOrFail($data['followable_id']);

        $existing = Follow::where('follower_id', $request->user()->id)
            ->where('followable_type', $modelClass)
            ->where('followable_id', $model->getKey())
            ->first();

        if ($existing) {
            $existing->delete();

            return $this->ok(['following' => false], 'Unfollowed.');
        }

        $follow = Follow::create([
            'follower_id' => $request->user()->id,
            'followable_type' => $modelClass,
            'followable_id' => $model->getKey(),
        ]);

        return $this->ok(['following' => true, 'follow' => $follow], 'Following.', 201);
    }

    public function destroy(Request $request, Follow $follow)
    {
        abort_unless($follow->follower_id === $request->user()->id, 403);

        $follow->delete();

        return $this->ok(null, 'Unfollowed.');
    }

    public function followers(string $type, int $id)
    {
        $modelClass = self::TYPES[$type] ?? null;

        abort_unless($modelClass, 404);

        $followers = Follow::with('follower.profile')
            ->where('followable_type', $modelClass)
            ->where('followable_id', $id)
            ->paginate(30);

        return $this->ok($followers);
    }
}

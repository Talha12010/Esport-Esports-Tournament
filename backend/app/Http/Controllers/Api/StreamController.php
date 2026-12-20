<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\StreamResource;
use App\Models\BroadcastOverlay;
use App\Models\Stream;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class StreamController extends Controller
{
    public function index(Request $request)
    {
        $streams = Stream::with(['tournament.game', 'match'])
            ->when($request->filled('tournament'), fn ($query) => $query->where('tournament_id', (int) $request->input('tournament')))
            ->when($request->filled('status'), fn ($query) => $query->where('status', $request->string('status')))
            ->orderByDesc('scheduled_at')
            ->paginate(20);

        return StreamResource::collection($streams);
    }

    public function show(Stream $stream)
    {
        return $this->ok(new StreamResource($stream->load(['tournament.game', 'match.participants.tournamentParticipant.team'])));
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'tournament_id' => ['required', 'exists:tournaments,id'],
            'match_id' => ['nullable', 'exists:matches,id'],
            'provider' => ['nullable', 'string', 'max:30'],
            'title' => ['required', 'string', 'max:160'],
            'url' => ['required', 'url', 'max:500'],
            'embed_url' => ['nullable', 'url', 'max:500'],
            'thumbnail_url' => ['nullable', 'url', 'max:500'],
            'scheduled_at' => ['nullable', 'date'],
            'status' => ['nullable', Rule::in(['scheduled', 'live', 'ended'])],
            'meta' => ['nullable', 'array'],
        ]);

        $tournament = \App\Models\Tournament::findOrFail($data['tournament_id']);
        $this->assertCanManageTournament($tournament);

        $stream = Stream::create($data);

        AuditLogger::log('stream.created', $stream);

        return $this->ok(new StreamResource($stream->load('tournament.game')), 'Stream created.', 201);
    }

    public function update(Request $request, Stream $stream)
    {
        $this->assertCanManageTournament($stream->tournament);

        $data = $request->validate([
            'match_id' => ['nullable', 'exists:matches,id'],
            'provider' => ['nullable', 'string', 'max:30'],
            'title' => ['sometimes', 'string', 'max:160'],
            'url' => ['sometimes', 'url', 'max:500'],
            'embed_url' => ['nullable', 'url', 'max:500'],
            'thumbnail_url' => ['nullable', 'url', 'max:500'],
            'scheduled_at' => ['nullable', 'date'],
            'started_at' => ['nullable', 'date'],
            'ended_at' => ['nullable', 'date'],
            'status' => ['nullable', Rule::in(['scheduled', 'live', 'ended'])],
            'meta' => ['nullable', 'array'],
        ]);

        $stream->update($data);
        AuditLogger::log('stream.updated', $stream);

        return $this->ok(new StreamResource($stream->fresh()), 'Stream updated.');
    }

    public function destroy(Stream $stream)
    {
        $this->assertCanManageTournament($stream->tournament);
        $stream->delete();
        AuditLogger::log('stream.deleted', $stream);

        return $this->ok(null, 'Stream deleted.');
    }

    public function overlays(Request $request)
    {
        $data = $request->validate(['tournament_id' => ['required', 'exists:tournaments,id']]);
        $tournament = \App\Models\Tournament::findOrFail($data['tournament_id']);
        $this->assertCanManageTournament($tournament);

        return $this->ok($tournament->overlays()->with('match')->get());
    }

    public function storeOverlay(Request $request)
    {
        $data = $request->validate([
            'tournament_id' => ['required', 'exists:tournaments,id'],
            'match_id' => ['nullable', 'exists:matches,id'],
            'name' => ['required', 'string', 'max:120'],
            'layout' => ['nullable', 'array'],
            'theme' => ['nullable', 'string', 'max:30'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $tournament = \App\Models\Tournament::findOrFail($data['tournament_id']);
        $this->assertCanManageTournament($tournament);

        $overlay = BroadcastOverlay::create([
            ...$data,
            'token' => Str::random(48),
            'is_active' => (bool) ($data['is_active'] ?? true),
        ]);

        AuditLogger::log('broadcast.overlay.created', $overlay);

        return $this->ok($overlay, 'Overlay created.', 201);
    }

    public function updateOverlay(Request $request, BroadcastOverlay $overlay)
    {
        $this->assertCanManageTournament($overlay->tournament);

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'match_id' => ['nullable', 'exists:matches,id'],
            'layout' => ['nullable', 'array'],
            'theme' => ['nullable', 'string', 'max:30'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $overlay->update($data);

        return $this->ok($overlay->fresh(), 'Overlay updated.');
    }

    public function destroyOverlay(BroadcastOverlay $overlay)
    {
        $this->assertCanManageTournament($overlay->tournament);
        $overlay->delete();

        return $this->ok(null, 'Overlay deleted.');
    }

    public function publicOverlay(string $token)
    {
        $overlay = BroadcastOverlay::with([
            'match.participants.tournamentParticipant.team',
            'match.participants.tournamentParticipant.user',
            'match.tournament.game',
            'tournament',
        ])->where('token', $token)->where('is_active', true)->firstOrFail();

        return $this->ok($overlay);
    }
}

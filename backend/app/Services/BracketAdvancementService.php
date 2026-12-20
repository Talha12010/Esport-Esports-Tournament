<?php

namespace App\Services;

use App\Models\Bracket;
use App\Models\BracketAdvancement;
use App\Models\BracketNode;
use App\Models\GameMatch;
use App\Models\MatchEvent;
use App\Models\MatchParticipant;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BracketAdvancementService
{
    /**
     * Attach the verified outcome of a match to its bracket successors and
     * resolve any downstream byes/no-contests.
     */
    public function handleVerified(GameMatch $match): void
    {
        DB::transaction(function () use ($match) {
            $node = BracketNode::where('match_id', $match->id)->first();

            if (! $node) {
                return;
            }

            $this->attachToSuccessors($node, $match);
            $this->settle($node->bracket()->firstOrFail());
        });
    }

    public function settle(Bracket $bracket): void
    {
        $guard = 0;

        do {
            $changed = false;
            $nodes = $bracket->nodes()->with(['match.participants'])->get();

            foreach ($nodes as $node) {
                /** @var BracketNode $node */
                $match = $node->match;

                if (! $match || in_array($match->status, ['completed', 'cancelled'], true)) {
                    continue;
                }

                if (! $this->sourcesResolved($node)) {
                    continue;
                }

                $count = $match->participants()->count();

                if ($count >= 2) {
                    if (in_array($match->status, ['scheduled', 'postponed'], true)) {
                        $match->update(['status' => 'ready']);
                        $node->update(['status' => 'ready']);
                    }

                    continue;
                }

                if ($count === 0) {
                    $this->closeMatch($match, $node, 'cancelled', 'No participants available for this bracket slot.');
                } else {
                    $this->completeBye($match, $node);
                }

                $changed = true;
            }
        } while ($changed && ++$guard < 100);
    }

    private function sourcesResolved(BracketNode $node): bool
    {
        foreach (['source_a_node_id', 'source_b_node_id'] as $column) {
            $sourceId = $node->{$column};

            if (! $sourceId) {
                continue;
            }

            $source = BracketNode::with('match')->find($sourceId);

            if (! $source || ! $source->match || ! in_array($source->match->status, ['completed', 'cancelled'], true)) {
                return false;
            }
        }

        return true;
    }

    private function attachToSuccessors(BracketNode $node, GameMatch $match): void
    {
        $winnerId = $match->winner_participant_id;
        $loserId = null;

        if ($winnerId) {
            $loserId = $match->participants()
                ->where('tournament_participant_id', '!=', $winnerId)
                ->value('tournament_participant_id');
        }

        $targets = BracketNode::with('match')
            ->where('bracket_id', $node->bracket_id)
            ->where(function ($query) use ($node) {
                $query->where('source_a_node_id', $node->id)
                    ->orWhere('source_b_node_id', $node->id);
            })
            ->get();

        foreach ($targets as $target) {
            $isSourceA = $target->source_a_node_id === $node->id;
            $slot = $isSourceA ? 1 : 2;
            $type = $isSourceA ? $target->source_a_type : $target->source_b_type;
            $participantId = $type === 'loser' ? $loserId : $winnerId;

            if (! $participantId) {
                continue;
            }

            $targetMatch = $target->match;

            if (! $targetMatch || in_array($targetMatch->status, ['completed', 'cancelled'], true)) {
                continue;
            }

            BracketAdvancement::updateOrCreate(
                ['bracket_node_id' => $target->id, 'slot' => $slot],
                [
                    'match_id' => $targetMatch->id,
                    'tournament_participant_id' => $participantId,
                    'advancement_type' => $type,
                ]
            );

            MatchParticipant::firstOrCreate(
                [
                    'match_id' => $targetMatch->id,
                    'tournament_participant_id' => $participantId,
                ],
                [
                    'side' => $slot,
                    'status' => 'active',
                ]
            );

            $target->update(['status' => 'pending']);

            MatchEvent::create([
                'match_id' => $targetMatch->id,
                'type' => 'participant_advanced',
                'payload' => [
                    'participant_id' => $participantId,
                    'from_match_id' => $match->id,
                    'slot' => $slot,
                    'advancement_type' => $type,
                ],
                'occurred_at' => now(),
            ]);
        }
    }

    private function completeBye(GameMatch $match, BracketNode $node): void
    {
        $participantId = $match->participants()->value('tournament_participant_id');

        if (! $participantId) {
            $this->closeMatch($match, $node, 'cancelled', 'No participants available.');

            return;
        }

        $metadata = $match->metadata ?? [];
        $metadata['bye'] = true;

        $match->update([
            'status' => 'completed',
            'winner_participant_id' => $participantId,
            'completed_at' => now(),
            'metadata' => $metadata,
        ]);

        $node->update(['status' => 'completed']);

        MatchEvent::create([
            'match_id' => $match->id,
            'type' => 'bye',
            'payload' => ['participant_id' => $participantId],
            'occurred_at' => now(),
        ]);

        $this->attachToSuccessors($node, $match->fresh());
    }

    private function closeMatch(GameMatch $match, BracketNode $node, string $status, string $reason): void
    {
        $metadata = $match->metadata ?? [];
        $metadata['cancelled_reason'] = $reason;

        $match->update([
            'status' => $status,
            'metadata' => $metadata,
            'completed_at' => now(),
        ]);

        $node->update(['status' => $status]);
    }

    /**
     * Reverse direct advancements when an authorized user reopens a verified result.
     * Downstream completed matches must be reopened first.
     */
    public function reverse(GameMatch $match): void
    {
        DB::transaction(function () use ($match) {
            $node = BracketNode::where('match_id', $match->id)->first();

            if (! $node) {
                return;
            }

            $targets = BracketNode::with('match')
                ->where('bracket_id', $node->bracket_id)
                ->where(function ($query) use ($node) {
                    $query->where('source_a_node_id', $node->id)
                        ->orWhere('source_b_node_id', $node->id);
                })
                ->get();

            foreach ($targets as $target) {
                if ($target->match && in_array($target->match->status, ['completed', 'cancelled'], true)) {
                    throw new ValidationException([
                        'result' => 'A downstream match has already been completed. Reopen later matches in reverse order first.',
                    ]);
                }
            }

            foreach ($targets as $target) {
                $isSourceA = $target->source_a_node_id === $node->id;
                $slot = $isSourceA ? 1 : 2;

                BracketAdvancement::where('bracket_node_id', $target->id)
                    ->where('slot', $slot)
                    ->delete();

                if ($target->match) {
                    MatchParticipant::where('match_id', $target->match->id)
                        ->where('side', $slot)
                        ->delete();

                    if ($target->match->status === 'ready') {
                        $target->match->update(['status' => 'scheduled']);
                    }
                }

                $target->update(['status' => 'pending']);
            }
        });
    }
}

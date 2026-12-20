<?php

namespace App\Services;

use App\Enums\DisputeStatus;
use App\Enums\MatchStatus;
use App\Enums\ResultStatus;
use App\Enums\TournamentStatus;
use App\Events\BracketUpdated;
use App\Events\DisputeCreated;
use App\Events\MatchUpdated;
use App\Events\ResultUpdated;
use App\Events\TournamentUpdated;
use App\Jobs\RecalculateRankings;
use App\Models\Dispute;
use App\Models\GameMatch;
use App\Models\MatchEvent;
use App\Models\MatchParticipant;
use App\Models\MatchResult;
use App\Models\MatchRound;
use App\Models\MatchScore;
use App\Models\ResultVerification;
use App\Models\TeamAchievement;
use App\Models\Tournament;
use App\Models\TournamentParticipant;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ResultService
{
    public function __construct(
        private readonly BracketService $brackets,
        private readonly BracketAdvancementService $advancement,
        private readonly StandingsService $standings,
        private readonly ScoringService $scoring,
        private readonly PaymentService $payments,
    ) {}

    public function submit(GameMatch $match, User $user, array $data): MatchResult
    {
        return DB::transaction(function () use ($match, $user, $data) {
            /** @var GameMatch $locked */
            $locked = GameMatch::whereKey($match->id)->lockForUpdate()->firstOrFail();

            $this->assertCanSubmit($locked, $user);

            if (in_array($locked->status, [MatchStatus::Completed->value, MatchStatus::Cancelled->value], true)) {
                throw ValidationException::withMessages(['match' => 'This match is already closed.']);
            }

            if ($locked->results()->whereIn('status', [
                ResultStatus::Submitted->value,
                ResultStatus::Accepted->value,
                ResultStatus::Verified->value,
            ])->exists()) {
                throw ValidationException::withMessages(['match' => 'A result is already awaiting verification or verified.']);
            }

            $normalized = $this->normalizeParticipants($locked, $data);
            $submittedParticipantId = $this->participantForUser($locked, $user)?->tournament_participant_id;

            $result = MatchResult::create([
                'match_id' => $locked->id,
                'submitted_by' => $user->id,
                'submitted_participant_id' => $submittedParticipantId,
                'status' => ResultStatus::Submitted->value,
                'payload' => [
                    'participants' => $normalized,
                    'rounds' => $data['rounds'] ?? [],
                    'notes' => $data['notes'] ?? null,
                    'is_draw' => (bool) ($data['is_draw'] ?? false),
                    'source' => $user->isReferee() || $user->isAdministrator() || $locked->tournament->organizer_id === $user->id
                        ? 'official'
                        : 'participant',
                ],
                'notes' => $data['notes'] ?? null,
            ]);

            $this->applyScores($locked, $result, $normalized, $data['rounds'] ?? []);

            $scored = $locked->participants()
                ->get()
                ->map(fn (MatchParticipant $participant) => [
                    'participant_id' => $participant->tournament_participant_id,
                    'score' => $participant->score,
                    'placement' => $participant->placement,
                    'eliminations' => $participant->eliminations,
                ])
                ->all();

            $winnerId = $this->scoring->determineWinner(
                $locked->fresh(['scores']),
                $scored,
                isset($data['winner_participant_id']) ? (int) $data['winner_participant_id'] : null
            );

            if ((bool) ($data['is_draw'] ?? false)) {
                $winnerId = null;
            }

            if (! $winnerId && ! ($data['is_draw'] ?? false)) {
                throw ValidationException::withMessages(['winner' => 'A winner could not be determined from the submitted result.']);
            }

            $result->update(['winner_participant_id' => $winnerId]);

            $this->markMatchOutcome($locked, $winnerId, (bool) ($data['is_draw'] ?? false), ResultStatus::Submitted->value);

            AuditLogger::log('match.result.submitted', $result, ['match_id' => $locked->id]);
            $this->notifyOpponents($locked, $submittedParticipantId, $user);

            DB::afterCommit(function () use ($locked) {
                BroadcastService::emit(new ResultUpdated($locked->fresh(), 'submitted'));
            });

            if ((bool) ($locked->tournament->settings['auto_verify_results'] ?? false)
                && ($user->isAdministrator() || $user->isReferee() || $locked->tournament->organizer_id === $user->id)) {
                $this->finalize($result->fresh(), $user);
            }

            return $result->fresh(['match', 'submitter']);
        });
    }

    public function accept(MatchResult $result, User $user): MatchResult
    {
        return DB::transaction(function () use ($result, $user) {
            $result = MatchResult::whereKey($result->id)->lockForUpdate()->firstOrFail();
            $match = $result->match;

            $this->assertCanReviewAsOpponent($match, $result, $user);

            if ($result->status !== ResultStatus::Submitted->value) {
                throw ValidationException::withMessages(['result' => 'This result is not awaiting an opponent response.']);
            }

            $result->update(['status' => ResultStatus::Accepted->value]);
            $match->update(['status' => MatchStatus::UnderReview->value]);

            ResultVerification::create([
                'match_result_id' => $result->id,
                'actor_id' => $user->id,
                'action' => 'accepted',
                'notes' => 'Opponent accepted the submitted result.',
            ]);

            $requiresReferee = (bool) ($match->tournament->settings['require_referee_verification'] ?? false)
                || (bool) $match->referee_id;

            if ($requiresReferee) {
                $this->notifyOfficials($match, $user);
            } else {
                $this->finalize($result, $user);
            }

            AuditLogger::log('match.result.accepted', $result, ['user_id' => $user->id]);

            return $result->fresh();
        });
    }

    public function dispute(MatchResult $result, User $user, string $reason, string $category = 'match_result'): Dispute
    {
        return DB::transaction(function () use ($result, $user, $reason, $category) {
            $result = MatchResult::whereKey($result->id)->lockForUpdate()->firstOrFail();
            $match = $result->match;

            $this->assertCanReviewAsOpponent($match, $result, $user);

            if (in_array($result->status, [ResultStatus::Verified->value, ResultStatus::Rejected->value], true)) {
                throw ValidationException::withMessages(['result' => 'This result can no longer be disputed.']);
            }

            $result->update(['status' => ResultStatus::Disputed->value]);
            $match->update(['status' => MatchStatus::Disputed->value]);

            $dispute = Dispute::create([
                'tournament_id' => $match->tournament_id,
                'match_id' => $match->id,
                'raised_by' => $user->id,
                'assigned_to' => $match->referee_id,
                'category' => $category,
                'title' => 'Result dispute: '.$match->tournament->title,
                'description' => $reason,
                'status' => DisputeStatus::Submitted->value,
            ]);

            ResultVerification::create([
                'match_result_id' => $result->id,
                'actor_id' => $user->id,
                'action' => 'disputed',
                'notes' => $reason,
            ]);

            $this->notifyOfficials($match, $user, 'Result disputed', $reason);

            AuditLogger::log('match.result.disputed', $result, ['dispute_id' => $dispute->id]);
            BroadcastService::emit(new DisputeCreated($dispute));

            return $dispute;
        });
    }

    public function verify(MatchResult $result, User $verifier, ?string $notes = null): MatchResult
    {
        if (! $this->canVerify($result->match, $verifier)) {
            abort(403, 'You are not authorized to verify this result.');
        }

        return DB::transaction(function () use ($result, $verifier, $notes) {
            return $this->finalize($result, $verifier, $notes);
        });
    }

    public function reject(MatchResult $result, User $verifier, string $notes): MatchResult
    {
        if (! $this->canVerify($result->match, $verifier)) {
            abort(403, 'You are not authorized to reject this result.');
        }

        return DB::transaction(function () use ($result, $verifier, $notes) {
            $result = MatchResult::whereKey($result->id)->lockForUpdate()->firstOrFail();

            if ($result->status === ResultStatus::Verified->value) {
                throw ValidationException::withMessages(['result' => 'Verified results must be reopened before rejection.']);
            }

            $result->update(['status' => ResultStatus::Rejected->value]);
            $result->match->update(['status' => MatchStatus::PendingResult->value]);

            ResultVerification::create([
                'match_result_id' => $result->id,
                'actor_id' => $verifier->id,
                'action' => 'rejected',
                'notes' => $notes,
            ]);

            NotificationService::notify(
                $result->submitter,
                'result.rejected',
                'Result rejected',
                'The result you submitted for a match in '.$result->match->tournament->title.' was rejected. '.$notes,
                ['match_id' => $result->match_id],
                '/dashboard/matches'
            );

            AuditLogger::log('match.result.rejected', $result, ['notes' => $notes]);

            return $result->fresh();
        });
    }

    public function reopen(MatchResult $result, User $actor, string $reason): MatchResult
    {
        if (! $this->canVerify($result->match, $actor)) {
            abort(403, 'You are not authorized to reopen this result.');
        }

        return DB::transaction(function () use ($result, $actor, $reason) {
            $result = MatchResult::whereKey($result->id)->lockForUpdate()->firstOrFail();
            $match = $result->match;

            if ($result->status !== ResultStatus::Verified->value) {
                throw ValidationException::withMessages(['result' => 'Only verified results can be reopened.']);
            }

            if ($match->tournament->matches()->where('bracket_type', 'reset_final')->exists()) {
                throw ValidationException::withMessages(['result' => 'A grand final reset match exists and must be resolved first.']);
            }

            $this->advancement->reverse($match);

            $result->update([
                'status' => ResultStatus::Reopened->value,
                'verified_by' => null,
                'verified_at' => null,
                'locked_at' => null,
            ]);

            $match->participants()->update(['is_winner' => false]);
            $match->update([
                'status' => MatchStatus::UnderReview->value,
                'winner_participant_id' => null,
                'completed_at' => null,
            ]);

            ResultVerification::create([
                'match_result_id' => $result->id,
                'actor_id' => $actor->id,
                'action' => 'reopened',
                'notes' => $reason,
            ]);

            $tournament = $match->tournament;

            if ($tournament->status === TournamentStatus::Completed->value) {
                $tournament->update(['status' => TournamentStatus::Live->value, 'completed_at' => null]);
            }

            $this->standings->recalculateTournament($tournament);
            RecalculateRankings::dispatch();

            AuditLogger::log('match.result.reopened', $result, ['reason' => $reason]);
            $this->notifyParticipants($match, 'Result reopened', 'A verified result for your match in '.$tournament->title.' has been reopened for review.');

            DB::afterCommit(function () use ($match) {
                BroadcastService::emit(new MatchUpdated($match->fresh(), 'reopened'));
            });

            return $result->fresh();
        });
    }

    public function recordForfeit(GameMatch $match, User $actor, int $winnerTournamentParticipantId, string $reason): GameMatch
    {
        if (! $this->canVerify($match, $actor)) {
            abort(403, 'You are not authorized to record a forfeit.');
        }

        $participant = $match->participants()
            ->where('tournament_participant_id', $winnerTournamentParticipantId)
            ->first();

        if (! $participant) {
            throw ValidationException::withMessages(['winner' => 'The selected participant is not part of this match.']);
        }

        return DB::transaction(function () use ($match, $actor, $winnerTournamentParticipantId, $reason) {
            $match = GameMatch::whereKey($match->id)->lockForUpdate()->firstOrFail();

            if (in_array($match->status, [MatchStatus::Completed->value, MatchStatus::Cancelled->value], true)) {
                throw ValidationException::withMessages(['match' => 'This match is already closed.']);
            }

            $result = MatchResult::create([
                'match_id' => $match->id,
                'submitted_by' => $actor->id,
                'status' => ResultStatus::Submitted->value,
                'winner_participant_id' => $winnerTournamentParticipantId,
                'notes' => $reason,
                'payload' => ['type' => 'forfeit', 'reason' => $reason],
            ]);

            $this->markMatchOutcome($match, $winnerTournamentParticipantId, false, ResultStatus::Submitted->value);

            $this->finalize($result, $actor, 'Forfeit recorded: '.$reason);

            return $match->fresh();
        });
    }

    private function finalize(MatchResult $result, User $actor, ?string $notes = null): MatchResult
    {
        $result = MatchResult::whereKey($result->id)->lockForUpdate()->firstOrFail();
        $match = $result->match()->lockForUpdate()->firstOrFail();

        if ($result->status === ResultStatus::Verified->value) {
            return $result;
        }

        if (! $result->winner_participant_id && ! (bool) ($result->payload['is_draw'] ?? false)) {
            throw ValidationException::withMessages(['result' => 'This result cannot be verified without a winner or draw.']);
        }

        $result->update([
            'status' => ResultStatus::Verified->value,
            'verified_by' => $actor->id,
            'verified_at' => now(),
            'locked_at' => now(),
        ]);

        $result->match->participants()->update(['is_winner' => false]);

        if ($result->winner_participant_id) {
            $match->participants()
                ->where('tournament_participant_id', $result->winner_participant_id)
                ->update(['is_winner' => true]);
        }

        $match->update([
            'status' => MatchStatus::Completed->value,
            'winner_participant_id' => $result->winner_participant_id,
            'started_at' => $match->started_at ?? now(),
            'completed_at' => now(),
        ]);

        ResultVerification::create([
            'match_result_id' => $result->id,
            'actor_id' => $actor->id,
            'action' => 'verified',
            'notes' => $notes,
        ]);

        MatchEvent::create([
            'match_id' => $match->id,
            'type' => 'result_verified',
            'payload' => [
                'winner_participant_id' => $result->winner_participant_id,
                'verified_by' => $actor->id,
            ],
            'created_by' => $actor->id,
            'occurred_at' => now(),
        ]);

        $match = $match->fresh();
        $this->advancement->handleVerified($match);

        $reset = $this->brackets->ensureResetFinalIfNeeded($match);
        $this->standings->recalculateTournament($match->tournament);
        RecalculateRankings::dispatch();
        $this->maybeCompleteTournament($match->tournament);

        AuditLogger::log('match.result.verified', $result, ['match_id' => $match->id]);
        $this->notifyParticipants(
            $match,
            'Result verified',
            'The result for your match in '.$match->tournament->title.' has been verified.'
        );

        DB::afterCommit(function () use ($match, $reset) {
            BroadcastService::emit(new MatchUpdated($match->fresh(), 'completed'));
            BroadcastService::emit(new ResultUpdated($match, 'verified'));

            $bracket = $match->tournament->brackets()->first();

            if ($bracket) {
                BroadcastService::emit(new BracketUpdated($bracket));
            }

            if ($reset) {
                BroadcastService::emit(new MatchUpdated($reset->fresh(), 'ready'));
            }
        });

        return $result->fresh(['match', 'verifier']);
    }

    private function maybeCompleteTournament(Tournament $tournament): void
    {
        $open = $tournament->matches()
            ->whereNotIn('status', [MatchStatus::Completed->value, MatchStatus::Cancelled->value])
            ->count();

        if ($open > 0) {
            return;
        }

        $completed = $tournament->matches()->where('status', MatchStatus::Completed->value)->count();

        if ($completed === 0) {
            return;
        }

        $settings = $tournament->settings ?? [];

        if ($tournament->format === 'swiss') {
            $rounds = (int) ($settings['swiss_rounds'] ?? 0);
            $maxRound = (int) $tournament->matches()->max('round');

            if ($rounds > 0 && $maxRound < $rounds) {
                return;
            }
        }

        if ($tournament->format === 'group_playoffs') {
            $hasPlayoffs = $tournament->stages()->where('format', 'single_elimination')->exists();

            if (! $hasPlayoffs) {
                return;
            }
        }

        if ($tournament->status === TournamentStatus::Completed->value) {
            return;
        }

        $tournament->update([
            'status' => TournamentStatus::Completed->value,
            'completed_at' => now(),
        ]);

        $champion = $this->championParticipant($tournament);

        if ($champion) {
            if ($champion->team_id) {
                TeamAchievement::firstOrCreate([
                    'team_id' => $champion->team_id,
                    'tournament_id' => $tournament->id,
                    'title' => $tournament->title.' — Champion',
                ], [
                    'placement' => 1,
                    'description' => 'Won '.$tournament->title,
                    'awarded_at' => now(),
                ]);
            }

            if ($champion->team?->owner) {
                NotificationService::notify(
                    $champion->team->owner,
                    'tournament.completed',
                    'Tournament victory',
                    $champion->team->name.' won '.$tournament->title.'!',
                    ['tournament_id' => $tournament->id],
                    '/tournaments/'.$tournament->slug
                );
            }
        }

        $this->payments->createPrizePayouts($tournament);

        AuditLogger::log('tournament.completed', $tournament);

        DB::afterCommit(function () use ($tournament) {
            BroadcastService::emit(new TournamentUpdated($tournament->fresh(), 'completed'));
        });
    }

    private function applyScores(GameMatch $match, MatchResult $result, array $participants, array $rounds): void
    {
        $matchParticipantMap = $match->participants()->get()->keyBy('tournament_participant_id');

        if ($rounds !== []) {
            foreach ($rounds as $roundData) {
                $round = MatchRound::updateOrCreate(
                    [
                        'match_id' => $match->id,
                        'round_number' => (int) ($roundData['round_number'] ?? 1),
                    ],
                    [
                        'map' => $roundData['map'] ?? null,
                        'status' => 'completed',
                        'ended_at' => now(),
                    ]
                );

                foreach ($roundData['scores'] ?? [] as $scoreData) {
                    $participant = $matchParticipantMap->get((int) ($scoreData['participant_id'] ?? 0));

                    if (! $participant) {
                        continue;
                    }

                    $points = $this->scoring->isBattleRoyale($match->tournament)
                        ? $this->scoring->battleRoyalePoints(
                            $match->tournament,
                            isset($scoreData['placement']) ? (int) $scoreData['placement'] : null,
                            (int) ($scoreData['eliminations'] ?? 0)
                        )
                        : (float) ($scoreData['score'] ?? 0);

                    MatchScore::updateOrCreate(
                        [
                            'match_round_id' => $round->id,
                            'match_participant_id' => $participant->id,
                        ],
                        [
                            'match_id' => $match->id,
                            'score' => (int) ($scoreData['score'] ?? 0),
                            'placement' => $scoreData['placement'] ?? null,
                            'eliminations' => (int) ($scoreData['eliminations'] ?? 0),
                            'points' => $points,
                        ]
                    );
                }
            }
        }

        foreach ($participants as $entry) {
            $participant = $matchParticipantMap->get((int) $entry['participant_id']);

            if (! $participant) {
                continue;
            }

            if ($rounds !== []) {
                $scores = MatchScore::where('match_id', $match->id)
                    ->where('match_participant_id', $participant->id)
                    ->get();

                $aggregateScore = (int) $scores->sum('score');
                $aggregateEliminations = (int) $scores->sum('eliminations');
                $placement = $scores->whereNotNull('placement')->min('placement');
            } else {
                $aggregateScore = (int) ($entry['score'] ?? 0);
                $aggregateEliminations = (int) ($entry['eliminations'] ?? 0);
                $placement = isset($entry['placement']) ? (int) $entry['placement'] : null;
            }

            $participant->update([
                'score' => $aggregateScore,
                'placement' => $placement,
                'eliminations' => $aggregateEliminations,
            ]);
        }
    }

    private function markMatchOutcome(GameMatch $match, ?int $winnerId, bool $isDraw, string $resultStatus): void
    {
        $metadata = $match->metadata ?? [];
        $metadata['is_draw'] = $isDraw;

        $match->update([
            'status' => $resultStatus === ResultStatus::Submitted->value
                ? MatchStatus::PendingResult->value
                : MatchStatus::Completed->value,
            'metadata' => $metadata,
        ]);
    }

    private function normalizeParticipants(GameMatch $match, array $data): array
    {
        $matchParticipantIds = $match->participants()->pluck('tournament_participant_id')->map(fn ($id) => (int) $id)->all();
        $entries = $data['participants'] ?? [];

        if ($entries === []) {
            throw ValidationException::withMessages(['participants' => 'Participant results are required.']);
        }

        $normalized = [];

        foreach ($entries as $entry) {
            $participantId = (int) ($entry['participant_id'] ?? 0);

            if (! in_array($participantId, $matchParticipantIds, true)) {
                throw ValidationException::withMessages(['participants' => 'Submitted participant does not belong to this match.']);
            }

            $normalized[] = [
                'participant_id' => $participantId,
                'score' => (int) ($entry['score'] ?? 0),
                'placement' => isset($entry['placement']) ? (int) $entry['placement'] : null,
                'eliminations' => (int) ($entry['eliminations'] ?? 0),
            ];
        }

        if (count($normalized) < count($matchParticipantIds)) {
            throw ValidationException::withMessages([
                'participants' => 'Results must be submitted for every participant in the match.',
            ]);
        }

        return $normalized;
    }

    private function assertCanSubmit(GameMatch $match, User $user): void
    {
        if ($user->isAdministrator() || $user->isReferee() || $match->referee_id === $user->id) {
            return;
        }

        if ($match->tournament->organizer_id === $user->id) {
            return;
        }

        if ($this->participantForUser($match, $user)) {
            return;
        }

        abort(403, 'You are not authorized to submit a result for this match.');
    }

    private function assertCanReviewAsOpponent(GameMatch $match, MatchResult $result, User $user): void
    {
        if ($user->isAdministrator() || $match->tournament->organizer_id === $user->id) {
            return;
        }

        $participant = $this->participantForUser($match, $user);

        if (! $participant) {
            abort(403, 'You are not a participant in this match.');
        }

        if ($result->submitted_participant_id && $participant->tournament_participant_id === $result->submitted_participant_id) {
            throw ValidationException::withMessages([
                'result' => 'The submitting participant cannot accept or dispute its own result.',
            ]);
        }
    }

    public function participantForUser(GameMatch $match, User $user): ?MatchParticipant
    {
        return $match->participants()
            ->with('tournamentParticipant.team')
            ->get()
            ->first(function (MatchParticipant $matchParticipant) use ($user) {
                $participant = $matchParticipant->tournamentParticipant;

                if (! $participant) {
                    return false;
                }

                if ((int) $participant->user_id === $user->id) {
                    return true;
                }

                return $participant->team_id
                    && $participant->team
                    && $participant->team->activeMembers()->where('user_id', $user->id)->exists();
            });
    }

    private function canVerify(GameMatch $match, User $user): bool
    {
        if ($user->isAdministrator() || $match->tournament->organizer_id === $user->id) {
            return true;
        }

        if ($match->referee_id === $user->id) {
            return true;
        }

        return $match->referees()->where('user_id', $user->id)->exists();
    }

    private function notifyOpponents(GameMatch $match, ?int $submittedParticipantId, User $submitter): void
    {
        $recipients = collect();

        foreach ($match->participants()->with('tournamentParticipant.team')->get() as $matchParticipant) {
            $participant = $matchParticipant->tournamentParticipant;

            if (! $participant || $participant->id === $submittedParticipantId) {
                continue;
            }

            if ($participant->team) {
                $recipients = $recipients->merge($participant->team->activeMembers()->with('user')->get()->pluck('user'));
            } elseif ($participant->user) {
                $recipients->push($participant->user);
            }
        }

        NotificationService::notifyMany(
            $recipients->filter()->unique('id')->reject(fn (User $user) => $user->id === $submitter->id),
            'result.submitted',
            'Match result submitted',
            'A result has been submitted for your match in '.$match->tournament->title.'. Review it in your dashboard.',
            ['match_id' => $match->id],
            '/matches/'.$match->id
        );
    }

    private function notifyOfficials(GameMatch $match, User $exclude, string $title = 'Result awaiting review', string $body = ''): void
    {
        $officials = collect();

        if ($match->referee) {
            $officials->push($match->referee);
        }

        $match->referees()->with('user')->get()->each(fn ($referee) => $officials->push($referee->user));
        $officials->push($match->tournament->organizer);

        NotificationService::notifyMany(
            $officials->filter()->unique('id')->reject(fn (User $user) => $user->id === $exclude->id),
            'result.submitted',
            $title,
            $body ?: 'A match result in '.$match->tournament->title.' needs official review.',
            ['match_id' => $match->id],
            '/dashboard/referee'
        );
    }

    private function notifyParticipants(GameMatch $match, string $title, string $body): void
    {
        $recipients = collect();

        foreach ($match->participants()->with('tournamentParticipant.team')->get() as $matchParticipant) {
            $participant = $matchParticipant->tournamentParticipant;

            if (! $participant) {
                continue;
            }

            if ($participant->team) {
                $recipients = $recipients->merge($participant->team->activeMembers()->with('user')->get()->pluck('user'));
            } elseif ($participant->user) {
                $recipients->push($participant->user);
            }
        }

        NotificationService::notifyMany(
            $recipients->filter()->unique('id'),
            'result.verified',
            $title,
            $body,
            ['match_id' => $match->id],
            '/matches/'.$match->id
        );
    }

    private function championParticipant(Tournament $tournament): ?TournamentParticipant
    {
        $reset = $tournament->matches()->where('bracket_type', 'reset_final')->where('status', 'completed')->latest('completed_at')->first();

        if ($reset?->winner) {
            return $reset->winner;
        }

        $grand = $tournament->matches()->where('bracket_type', 'grand_final')->where('status', 'completed')->latest('completed_at')->first();

        if ($grand?->winner) {
            return $grand->winner;
        }

        $final = $tournament->matches()
            ->whereIn('bracket_type', ['main', 'winners'])
            ->where('status', 'completed')
            ->orderByDesc('round')
            ->latest('completed_at')
            ->first();

        return $final?->winner ?? $tournament->standings()->orderBy('placement')->first()?->participant;
    }
}

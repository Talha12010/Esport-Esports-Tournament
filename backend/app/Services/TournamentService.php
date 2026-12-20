<?php

namespace App\Services;

use App\Enums\TournamentFormat;
use App\Enums\TournamentStatus;
use App\Models\Tournament;
use App\Models\TournamentPrizeDistribution;
use App\Models\TournamentRule;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class TournamentService
{
    public function create(User $organizer, array $data): Tournament
    {
        return DB::transaction(function () use ($organizer, $data) {
            $tournament = Tournament::create([
                'organizer_id' => $organizer->id,
                'game_id' => $data['game_id'],
                'title' => $data['title'],
                'slug' => $this->uniqueSlug($data['title']),
                'description' => $data['description'] ?? null,
                'logo_url' => $data['logo_url'] ?? null,
                'banner_url' => $data['banner_url'] ?? null,
                'region' => $data['region'] ?? null,
                'platform' => $data['platform'] ?? null,
                'category' => $data['category'] ?? 'open',
                'participant_type' => $data['participant_type'] ?? 'team',
                'format' => $data['format'] ?? TournamentFormat::SingleElimination->value,
                'status' => $data['status'] ?? TournamentStatus::Draft->value,
                'max_participants' => $data['max_participants'] ?? 16,
                'min_participants' => $data['min_participants'] ?? 2,
                'reserve_slots' => $data['reserve_slots'] ?? 0,
                'registration_starts_at' => $data['registration_starts_at'] ?? null,
                'registration_ends_at' => $data['registration_ends_at'] ?? null,
                'starts_at' => $data['starts_at'] ?? null,
                'ends_at' => $data['ends_at'] ?? null,
                'entry_fee' => $data['entry_fee'] ?? 0,
                'currency' => strtoupper($data['currency'] ?? 'USD'),
                'prize_pool' => $data['prize_pool'] ?? 0,
                'prize_distribution' => $data['prize_distribution'] ?? null,
                'scoring_config_id' => $data['scoring_config_id'] ?? null,
                'settings' => $data['settings'] ?? [],
                'rules_summary' => $data['rules_summary'] ?? null,
                'is_featured' => (bool) ($data['is_featured'] ?? false),
            ]);

            $this->syncRules($tournament, $data['rules'] ?? []);
            $this->syncPrizeDistributions($tournament, $data['prize_distribution'] ?? []);

            AuditLogger::log('tournament.created', $tournament, ['title' => $tournament->title]);
            AuditLogger::activity('tournament_created', "Created tournament {$tournament->title}", $tournament);

            return $tournament->fresh(['game', 'organizer']);
        });
    }

    public function update(Tournament $tournament, array $data): Tournament
    {
        return DB::transaction(function () use ($tournament, $data) {
            $editable = [
                'title', 'description', 'game_id', 'logo_url', 'banner_url', 'region', 'platform',
                'category', 'participant_type', 'format', 'max_participants', 'min_participants',
                'reserve_slots', 'registration_starts_at', 'registration_ends_at', 'starts_at',
                'ends_at', 'entry_fee', 'currency', 'prize_pool', 'scoring_config_id', 'settings',
                'rules_summary', 'is_featured',
            ];

            if ($tournament->matches()->exists()) {
                $editable = array_values(array_diff($editable, [
                    'game_id', 'format', 'participant_type', 'max_participants', 'min_participants',
                ]));
            }

            $payload = collect($data)->only($editable)->all();

            if (isset($payload['title']) && $payload['title'] !== $tournament->title) {
                $payload['slug'] = $this->uniqueSlug($payload['title'], $tournament->id);
            }

            if (isset($payload['currency'])) {
                $payload['currency'] = strtoupper($payload['currency']);
            }

            $tournament->update($payload);

            if (array_key_exists('rules', $data)) {
                $this->syncRules($tournament, $data['rules'] ?? []);
            }

            if (array_key_exists('prize_distribution', $data)) {
                $this->syncPrizeDistributions($tournament, $data['prize_distribution'] ?? []);
            }

            AuditLogger::log('tournament.updated', $tournament, ['changes' => array_keys($payload)]);

            return $tournament->fresh();
        });
    }

    public function publish(Tournament $tournament, string $status): Tournament
    {
        $allowed = [
            TournamentStatus::RegistrationOpen,
            TournamentStatus::Private,
            TournamentStatus::Published,
        ];

        $requested = TournamentStatus::tryFrom($status);

        if (! $requested || ! in_array($requested, $allowed, true)) {
            throw ValidationException::withMessages(['status' => 'Invalid publication status.']);
        }

        if (! $tournament->game_id || ! $tournament->title) {
            throw ValidationException::withMessages(['tournament' => 'Tournament is missing required information.']);
        }

        $tournament->update([
            'status' => $requested->value,
            'published_at' => $tournament->published_at ?? now(),
        ]);

        if ($requested === TournamentStatus::RegistrationOpen) {
            $this->notifyFollowerBase($tournament);
        }

        AuditLogger::log('tournament.published', $tournament, ['status' => $requested->value]);

        return $tournament->fresh();
    }

    public function syncRules(Tournament $tournament, array $rules): void
    {
        $tournament->rules()->delete();

        foreach (array_values($rules) as $index => $rule) {
            if (empty($rule['title']) || empty($rule['content'])) {
                continue;
            }

            TournamentRule::create([
                'tournament_id' => $tournament->id,
                'section' => $rule['section'] ?? 'general',
                'title' => $rule['title'],
                'content' => $rule['content'],
                'sort_order' => $rule['sort_order'] ?? $index + 1,
            ]);
        }
    }

    public function syncPrizeDistributions(Tournament $tournament, array $distributions): void
    {
        if ($distributions === [] && (float) $tournament->prize_pool > 0) {
            $distributions = [
                ['placement' => 1, 'label' => 'Champion', 'percentage' => 50],
                ['placement' => 2, 'label' => 'Runner-up', 'percentage' => 30],
                ['placement' => 3, 'label' => 'Third place', 'percentage' => 20],
            ];
        }

        $placements = collect($distributions)
            ->pluck('placement')
            ->map(fn ($placement) => (int) $placement)
            ->filter()
            ->all();

        foreach ($tournament->prizeDistributions as $existing) {
            if (in_array($existing->placement, $placements, true)) {
                continue;
            }

            if ($existing->payouts()->exists()) {
                throw ValidationException::withMessages([
                    'prize_distributions' => 'Prize distributions with recorded payouts cannot be removed.',
                ]);
            }

            $existing->delete();
        }

        foreach ($distributions as $distribution) {
            $placement = (int) ($distribution['placement'] ?? 0);

            if ($placement < 1) {
                continue;
            }

            $percentage = isset($distribution['percentage']) ? (float) $distribution['percentage'] : null;
            $amount = isset($distribution['amount']) ? (float) $distribution['amount'] : null;

            if ($amount === null && $percentage !== null) {
                $amount = round((float) $tournament->prize_pool * ($percentage / 100), 2);
            }

            TournamentPrizeDistribution::updateOrCreate(
                ['tournament_id' => $tournament->id, 'placement' => $placement],
                [
                    'label' => $distribution['label'] ?? ('Place #'.$placement),
                    'amount' => $amount ?? 0,
                    'percentage' => $percentage,
                    'currency' => $distribution['currency'] ?? $tournament->currency,
                ]
            );
        }
    }

    public function uniqueSlug(string $title, ?int $ignoreId = null): string
    {
        $base = Str::slug($title);
        $slug = $base;
        $counter = 1;

        while (Tournament::withTrashed()
            ->where('slug', $slug)
            ->when($ignoreId, fn ($query) => $query->where('id', '!=', $ignoreId))
            ->exists()) {
            $slug = $base.'-'.(++$counter);
        }

        return $slug;
    }

    private function notifyFollowerBase(Tournament $tournament): void
    {
        $followers = $tournament->followers()->with('follower')->get()->pluck('follower')->filter();

        NotificationService::notifyMany(
            $followers,
            'tournament.announcement',
            'Registrations open: '.$tournament->title,
            'Registration is now open for '.$tournament->title.'.',
            ['tournament_id' => $tournament->id],
            '/tournaments/'.$tournament->slug
        );
    }
}

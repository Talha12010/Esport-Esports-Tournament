# Database

ARENA X uses MySQL 8 in production and SQLite for local development. All schema changes live in `backend/database/migrations`; demo fixtures live in `backend/database/seeders`.

## Conventions

- Primary keys are auto-increment big integers.
- Monetary values use decimal columns with explicit currency fields, sums are cast in PHP (`decimal:2`).
- JSON columns store flexible game scoring configs, tournament settings, match metadata, payment payloads, and overlay layouts.
- Timestamps are UTC in storage; UI formatting uses the browser locale and event timezone settings.
- Foreign keys use `cascadeOnDelete` for dependent records and `nullOnDelete` for historical actor references.
- Sensitive files (match/dispute evidence) are stored on the private disk, never the public disk.

## Domain groups

### Identity and access

| Table | Purpose |
| --- | --- |
| `users` | Accounts, status, suspension fields, last login, optional 2FA columns. |
| `user_profiles` | Public player profile, country/region, bio, social handles, preferences. |
| `user_social_links` | External social accounts. |
| `roles`, `permissions`, `model_has_roles`, `model_has_permissions`, `role_has_permissions` | Spatie role/permission tables. |
| `personal_access_tokens` | Sanctum API tokens. |
| `notifications` | Laravel database notifications. |
| `notification_preferences` | Per-user channel preferences by event. |
| `audit_logs` | Sensitive operation trail (actor, action, subject, meta, IP). |
| `activity_logs` | Human-readable activity feed. |
| `system_settings` | Grouped key/value platform configuration. |
| `search_histories` | User search history. |
| `follows` | Polymorphic follows for players, teams, games, tournaments. |

### Games and catalogue

| Table | Purpose |
| --- | --- |
| `games` | Titles, slug, type, roster rules, platform arrays, scoring type, visibility. |
| `game_platforms` | Supported platforms. |
| `game_scoring_configs` | Named JSON scoring configurations per game. |
| `game_rules` | Rule sections and content. |
| `game_player_fields` | Custom registration fields for participants. |
| `news_posts` | Newsroom articles with status and publish date. |
| `media_files` | Uploaded assets and ownership metadata. |

### Teams

| Table | Purpose |
| --- | --- |
| `teams` | Organization identity, owner, game, status, roster lock. |
| `team_members` | Roster membership, roles (captain, coach, substitute), join status. |
| `team_invitations` | Email/user invitations and responses. |
| `team_applications` | Join requests and review state. |
| `team_messages` | Team chat. |
| `team_roster_histories` | Immutable roster change log. |
| `team_achievements` | Placement and prize history. |
| `team_statistics` | Aggregated results and win rates by game. |

### Tournaments and registration

| Table | Purpose |
| --- | --- |
| `tournaments` | Event configuration, format, schedule, fees, prize pool, JSON settings. |
| `tournament_stages` | Group/swiss/playoff phases. |
| `tournament_groups` | Groups within a stage. |
| `tournament_registrations` | Player/team entries, payment status, seed, review state. |
| `tournament_participants` | Confirmed competitors used by brackets and matches. |
| `tournament_rules` | Event-specific rules. |
| `tournament_announcements` | Organizer announcements. |
| `tournament_prize_distributions` | Placement → amount/percentage definitions. |
| `tournament_sponsors` | Sponsor/package attachment with campaign dates. |
| `standings` | Per-participant points, wins, losses, map/round differential. |
| `rankings`, `ranking_histories` | Global/game/regional ranking snapshots and movement. |
| `player_statistics` | Per-player, per-game aggregates. |

### Competition

| Table | Purpose |
| --- | --- |
| `matches` | Scheduled matches, format, status, referee, winner, room metadata. |
| `match_participants` | Side, score, placement, eliminations, winner flag. |
| `match_rounds` | Round-by-round scores for multi-map series. |
| `match_results` | Submitted result payloads, verification state, notes. |
| `result_verifications` | Verification/rejection audit entries. |
| `brackets` | Generated bracket containers per stage/format. |
| `bracket_nodes` | Bracket positions and match links. |
| `bracket_advancements` | Advancement rules and history. |
| `match_messages` | Match chat. |
| `match_events` | Timeline events (goals, kills, round end). |
| `match_evidence` | Private screenshots/replays with signed URLs. |
| `match_referees` | Referee assignment history. |
| `referee_reports` | Post-match official reports. |

### Disputes

| Table | Purpose |
| --- | --- |
| `disputes` | Category, description, status, assignee, decision, resolution. |
| `dispute_messages` | Public and internal conversation. |
| `dispute_evidence` | Private attachments. |

### Payments, prizes, subscriptions

| Table | Purpose |
| --- | --- |
| `entry_fee_payments` | Tournament entry payments and verification. |
| `payment_transactions` | Gateway transactions, references, payloads, status. |
| `refunds` | Refund requests, decisions, amounts. |
| `prize_payouts` | Generated prize payouts and paid references. |
| `subscription_plans`, `subscriptions` | Organizer plans and billing periods. |

### Sponsorship and advertising

| Table | Purpose |
| --- | --- |
| `sponsors` | Company profile, contact details, approval status. |
| `sponsorship_packages` | Tier definitions, pricing, benefits. |
| `sponsorship_applications` | Sponsor campaign requests and review. |
| `advertising_campaigns` | Ad inventory, placement, budget, status. |
| `advertisement_events` | Impression/click tracking. |

### Streaming

| Table | Purpose |
| --- | --- |
| `streams` | Provider, URL, embed, status, schedule. |
| `stream_events` | Stream lifecycle and audit events. |
| `broadcast_overlays` | Public overlay token, theme, layout JSON, match/tournament target. |

### Platform operations

| Table | Purpose |
| --- | --- |
| `reports` | User-submitted reports with moderation state. |
| `system_settings` | Global configuration. |
| `jobs`, `failed_jobs`, `job_batches` | Queue infrastructure. |
| `cache`, `cache_locks`, `sessions` | Cache/session drivers. |

## Key relationships

- `users` 1→1 `user_profiles`; users ↔ roles via Spatie.
- `teams` 1→N `team_members`; one captain per team; owner is a `users` record.
- `tournaments` N→1 `games`, N→1 organizer (`users`).
- `tournament_registrations` N→1 tournament; participant records are created on approval.
- `brackets` 1→N `bracket_nodes` 1→1 `matches`; verified results advance nodes.
- `matches` 1→N `match_participants` and `match_rounds`; 1→N `match_results` (latest is canonical).
- `disputes` N→1 match/tournament; messages and evidence are scoped to the dispute.
- `payment_transactions` are polymorphic via `payable_type`/`payable_id`.
- `broadcast_overlays` N→1 tournament and optional match; `token` is globally unique.

## Indexing and integrity

- Unique indexes: user email/username, team slug, tournament slug, match bracket positions, registration uniqueness per entrant/tournament, sponsor slug, overlay token, processed `event_id` in the statistics service.
- Composite indexes support frequent filters (`tournament_id + status`, `match_id + side`, `player_id + game_id`, `created_at` on logs/notifications).
- Registration capacity, duplicate registration prevention, result submission, and bracket advancement run inside database transactions with row locking (`lockForUpdate`) to prevent races.
- Prize payouts are generated once per distribution/participant; marking paid records a reference and timestamp.
- Roster changes are rejected while `teams.roster_locked` or outside tournament roster windows.
- Evidence downloads require authorization and signed URLs.

## Local database

```bash
cd backend
touch database/database.sqlite
php artisan migrate:fresh --seed
```

Useful commands:

```bash
php artisan migrate:status
php artisan db:seed --class=DemoSeeder
php artisan migrate:fresh --seed
```

## Moving to MySQL

1. Create the database and user with `utf8mb4`/`utf8mb4_unicode_ci`.
2. Update `DB_*` variables in `backend/.env`.
3. Run `php artisan config:clear && php artisan migrate --force`.
4. Seed demo data only in non-production environments.
5. Point Redis at the production instance for cache and queues.

## Backups

Use `deployment/backup.sh` for nightly `mysqldump` backups with retention. For SQLite development, copy `database/database.sqlite` while the app is stopped. Restore procedure:

```bash
gunzip -c /var/backups/arena-x/arena-x-YYYYmmdd-HHMMSS.sql.gz | mysql -u arena_x -p arena_x
php artisan migrate --force
php artisan optimize:clear
```

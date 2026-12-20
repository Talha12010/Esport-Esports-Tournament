# API Reference

Base URL: `/api/v1` (local: `http://localhost:8000/api/v1`).

## Authentication

- `POST /register` — create account (`name`, `username`, `email`, `password`, `password_confirmation`, optional `country`, `region`). Sends a signed verification email and returns `verification_required: true` until the address is confirmed.
- `POST /login` — `identifier` (email or username) and `password`; returns a Sanctum bearer token and user.
- `POST /logout` — authenticated.
- `GET /me` — current user with roles, profile, and `email_verified`.
- `POST /email/resend` — resend the verification email (authenticated, max 6 requests/hour).
- `PUT /players/profile`, `PUT /me/password`.

Send `Authorization: Bearer <token>` for authenticated endpoints. Public endpoints use optional Sanctum, so a token adds personalized fields but is not required.

### Email verification

Registration emails contain a signed link to `GET /email/verify/{id}/{hash}` (web route, valid for `auth.verification.expire` minutes, 6 requests/hour). A valid link marks the address as verified and redirects to `{FRONTEND_URL}/verify-email?verified=1`; invalid or expired links redirect to `/verify-email?verify_error=1`.

Until the address is verified, sensitive endpoints (team creation, tournament registration, match operations, disputes, payments, organizer/admin actions) return HTTP 403 with `Your email address is not verified.` Profile, password, follow, and notification endpoints stay available so the account can complete verification.

## Response format

Single resources:

```json
{ "success": true, "message": "OK", "data": { } }
```

Paginated collections appear inside `data` with `data`, `links`, and `meta` keys. Validation errors return HTTP 422 with Laravel's `errors` object. Authorization failures return 403; unauthenticated requests return 401.

Rate limits: general API 120 requests/minute, authentication 10 requests/minute per IP + identifier.

## Public endpoints

### Games, players, teams

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/games` | Filters: `q`, `include_inactive` (admin). |
| GET | `/games/{game}` | Slug or ID. |
| GET | `/players` | Filters: `q`, `game`, `country`, pagination. |
| GET | `/players/{player}` | Username or ID. Also `/statistics`, `/matches`. |
| GET | `/teams` | Filters: `q`, `game`, `country`. |
| GET | `/teams/{team}` | Slug or ID. |

### Tournaments and matches

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/tournaments` | Filters: `q`, `status`, `game`, `format`, `region`, `featured`. |
| GET | `/tournaments/{tournament}` | Slug or ID; includes participants, standings, brackets. |
| GET | `/tournaments/{tournament}/participants` | |
| GET | `/tournaments/{tournament}/standings` | |
| GET | `/tournaments/{tournament}/bracket` | Optional `stage_id`. |
| GET | `/tournaments/{tournament}/matches` | Optional `status`, `round`. |
| GET | `/tournaments/{tournament}/announcements` | |
| GET | `/tournaments/{tournament}/scoreboard` | Tournament broadcast payload. |
| GET | `/matches` | Filters: `status`, `tournament`, `date`, pagination. |
| GET | `/matches/live` | Live matches. |
| GET | `/matches/{match}` | Full match with messages/events. |
| GET | `/matches/{match}/scoreboard` | Match broadcast payload. |

### Rankings, news, search, sponsors, streams

| Method | Path |
| --- | --- |
| GET | `/rankings/players`, `/rankings/teams`, `/rankings/games`, `/rankings/history` |
| GET | `/news`, `/news/{post}` |
| GET | `/search?q=&type=` |
| GET | `/sponsors`, `/sponsors/{sponsor}` |
| GET | `/sponsorship-packages` |
| GET | `/advertisements`; POST `/advertisements/{advertisement}/track` |
| GET | `/streams`, `/streams/{stream}` |
| GET | `/overlays/{token}` (public broadcast overlay) |
| GET | `/followers/{type}/{id}` |
| GET | `/subscription-plans` |

## Authenticated player endpoints

| Area | Endpoints |
| --- | --- |
| Profile | `GET /me`, `PUT /players/profile`, `PUT /me/password` |
| Teams | `GET /teams/mine`, `POST /teams`, `PUT/PATCH /teams/{team}`, `POST /teams/{team}/invite`, `POST /teams/{team}/applications`, `GET /teams/{team}/applications`, `PATCH /team-applications/{application}`, `PATCH/DELETE /teams/{team}/members/{member}`, `POST /teams/{team}/captain`, `POST /teams/{team}/transfer-ownership`, `POST /teams/{team}/roster-lock`, `GET|POST /teams/{team}/messages`, `GET /team-invitations`, `POST /team-invitations/{invitation}/respond` |
| Registrations | `POST /tournaments/{tournament}/register`, `GET /my/registrations`, `POST /registrations/{registration}/withdraw` |
| Notifications | `GET /notifications`, `GET /notifications/unread-count`, `GET|PUT /notifications/preferences`, `POST /notifications/read-all`, `POST /notifications/{notification}/read`, `DELETE /notifications/{notification}` |
| Follows | `GET /follows`, `POST /follows/toggle`, `DELETE /follows/{follow}` |
| Search history | `GET /search/history`, `DELETE /search/history` |
| Rankings | `GET /rankings/me` |
| Subscription | `GET /me/subscription`, `POST /subscriptions`, `DELETE /subscriptions/{subscription}` |
| Reports | `POST /reports` |

## Match operations

Any authenticated user can call these; service authorization decides access.

| Method | Path | Body |
| --- | --- | --- |
| GET | `/matches/mine` | Assigned/participating matches. |
| PUT/PATCH | `/matches/{match}` | Match configuration. |
| POST | `/matches/{match}/reschedule` | `scheduled_at`, `reason`. |
| POST | `/matches/{match}/referee` | `referee_id`. |
| POST | `/matches/{match}/room` | `room_credentials`. |
| POST | `/matches/{match}/start` | — |
| POST | `/matches/{match}/cancel` | `reason`. |
| POST | `/matches/{match}/result` | `participants[] = {participant_id, score, placement?, eliminations?}`, `is_draw`, `notes`. `participant_id` is a tournament participant ID. |
| POST | `/matches/{match}/forfeit` | `winner_participant_id`, `reason`. |
| GET/POST | `/matches/{match}/messages` | `body`. |
| GET/POST | `/matches/{match}/evidence` | Multipart upload (`file`, `type`, `description`). |
| POST | `/results/{result}/accept` | — |
| POST | `/results/{result}/verify` | — |
| POST | `/results/{result}/reject` | `reason`. |
| POST | `/results/{result}/reopen` | `reason`. |
| POST | `/results/{result}/dispute` | `reason`, `category`. |

## Disputes

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/disputes` | Filters by `status`, `category`, `tournament`, `match`. |
| POST | `/disputes` | `match_id`, `category`, `title`, `description`. |
| GET | `/disputes/{dispute}` | Conversation, evidence, participants. |
| POST | `/disputes/{dispute}/messages` | `body`, `internal`. |
| POST | `/disputes/{dispute}/assign` | `assigned_to`. |
| PATCH | `/disputes/{dispute}/status` | `status`. |
| POST | `/disputes/{dispute}/resolve` | `decision`, `notes`. |
| POST | `/disputes/{dispute}/escalate` | `reason`. |
| GET/POST | `/disputes/{dispute}/evidence` | Signed download URLs; multipart upload. |

## Organizer endpoints

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/organizer/dashboard` | Aggregated event, registration, match, and revenue metrics. |
| GET | `/organizer/export/analytics` | CSV export of the organizer's tournaments, registrations, matches, and entry revenue. |
| GET | `/organizer/referees` | Available officials. |
| POST | `/tournaments` | Create event (see create schema below). |
| PUT/PATCH/DELETE | `/tournaments/{tournament}` | Update/delete owned event. |
| POST | `/tournaments/{tournament}/publish` | `status`: `published`, `registration_open`, `private`. |
| GET | `/tournaments/{tournament}/registrations` | Filters: `status`, `payment_status`. |
| GET | `/tournaments/{tournament}/export/participants` | CSV export of entrants (filter: `status`). |
| POST | `/registrations/{registration}/approve` | — |
| POST | `/registrations/{registration}/reject` | `reason`. |
| POST | `/registrations/{registration}/request-correction` | `message`. |
| POST | `/tournaments/{tournament}/registrations/lock` | — |
| PATCH | `/registrations/{registration}/seed` | `seed`. |
| POST | `/tournaments/{tournament}/generate-bracket` | `stage_id?`, `settings?`, `force?`. |
| POST | `/tournaments/{tournament}/next-swiss-round` | `stage_id?`, `settings?`. |
| POST | `/tournaments/{tournament}/group-playoffs` | `settings?`. |
| DELETE | `/brackets/{bracket}` | Removes generated bracket. |
| POST | `/tournaments/{tournament}/announcements` | `title`, `body`, `notify`. |
| GET | `/tournaments/{tournament}/analytics` | Registration/match/revenue summary. |
| GET | `/tournaments/{tournament}/payouts`; POST `/tournaments/{tournament}/payouts/generate`; PATCH `/payouts/{payout}` | Prize payouts (`status`, `reference`). |
| POST | `/tournaments/{tournament}/sponsors`; DELETE `/tournaments/{tournament}/sponsors/{sponsor}` | Attach/detach sponsor. |
| GET | `/sponsorship-applications`; PATCH `/sponsorship-applications/{application}` | Organizer view/review (`status`: `approved`, `rejected`, `negotiating`; `contract_details`). |
| POST/PUT/PATCH/DELETE | `/streams`, `/streams/{stream}` | Stream management. |
| GET/POST/PUT/PATCH/DELETE | `/broadcast-overlays`, `/broadcast-overlays/{overlay}` | Overlay management. |
| POST | `/entry-fees/{payment}/verify` | Manual payment verification. |
| POST | `/registrations/{registration}/refunds` | `reason`, `amount?`. |
| GET | `/refunds`; PATCH `/refunds/{refund}` | Refund queue. |

### Tournament create/update fields

`game_id`, `title`, `description`, `format`, `participant_type`, `region`, `platform`, `max_participants`, `min_participants`, `entry_fee`, `prize_pool`, `currency`, `registration_starts_at`, `registration_ends_at`, `starts_at`, `ends_at`, `rules_summary`, `status`, and `settings`.

Supported `settings` keys: `auto_approve`, `auto_verify_results`, `best_of`, `double_round_robin`, `draw_points`, `groups`, `qualifiers_per_group`, `require_referee_verification`, `reset_final`, `rounds`, `swiss_rounds`, `third_place_match`, `timezone`, `waitlist_enabled`, `win_points`.

Formats: `single_elimination`, `double_elimination`, `round_robin`, `swiss`, `group_stage`, `group_playoffs`, `league`, `battle_royale`, `custom`.

## Sponsor endpoints

- `GET /sponsors/mine` — own sponsor profile with applications.
- `POST /sponsors/apply` — company and contact details.
- `POST /sponsorships` — `tournament_id`, optional `package_id`, `message`, campaign dates.
- `GET /sponsorships/mine` — own applications.

## Admin endpoints

All require an `admin` or `super_admin` role.

| Area | Endpoints |
| --- | --- |
| Dashboard | `GET /admin/dashboard`, `GET /admin/analytics?days=` |
| Users | `GET /admin/users?q=&role=&status=`, `GET /admin/users/{user}`, `PUT/PATCH /admin/users/{user}` (`status`, `roles`, `suspension_reason`) |
| Teams | `GET /admin/teams`, `PUT/PATCH /admin/teams/{team}` (`status`, `roster_locked`) |
| Tournaments | `GET /admin/tournaments`, `PUT/PATCH /admin/tournaments/{tournament}` (`status`, `is_featured`) |
| Finance | `GET /admin/payments`, `GET /admin/transactions` |
| Moderation | `GET /admin/reports`, `PATCH /admin/reports/{report}` (`investigating`, `resolved`, `dismissed`) |
| Configuration | `GET/PUT /admin/settings` |
| Logs | `GET /admin/audit-logs?action=&user_id=`, `GET /admin/activity-logs?type=` |
| Games | `POST /admin/games`, `PUT/PATCH/DELETE /admin/games/{game}` |
| News | `POST /admin/news`, `PUT/PATCH/DELETE /admin/news/{post}` |
| Sponsors | `GET /admin/sponsors`, `PATCH /admin/sponsors/{sponsor}` |
| Ads | `POST /admin/advertisements` |
| Rankings | `POST /admin/rankings/rebuild` |

## Broadcast and real-time

Reverb/Echo channels:

| Channel | Access | Purpose |
| --- | --- | --- |
| `match.{id}` | Public | Match updates, results, messages, room credentials, evidence. |
| `tournament.{id}` | Public | Bracket, standings, completion updates. |
| `private-App.Models.User.{id}` | Private | User notifications and assignments. |
| `private-team.{id}` | Private | Team invitations, roster, and activity updates. |

Events (listen with a leading dot in Echo): `match.updated`, `match.rescheduled`, `match.room_published`, `match.started`, `match.cancelled`, `match.message`, `match.completed`, `match.reopened`, `match.ready`, `result.submitted`, `result.verified`, `result.updated`, `bracket.updated`, `tournament.updated`, `tournament.completed`, `team.activity`, `dispute.created`, `user.alert`.

Broadcasting auth is handled by Sanctum. Enable the Broadcasting routes with `php artisan install:broadcasting` if not already registered, and allow `broadcasting/*` in CORS for cross-origin SPAs.

## Statistics service API

Base `http://localhost:8001`:

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health` | Liveness. |
| POST | `/api/stats/ingest` | `{events:[{event_id, player_id, game_id, match_id?, outcome, eliminations, placement?, points, opponent_elo?}]}`; idempotent by `event_id`. |
| GET | `/api/stats/players/{player_id}` | Elo and aggregate statistics. |
| GET | `/api/stats/leaderboard?game_id=&limit=` | Elo leaderboard. |

If `STATS_API_TOKEN` is set, include `X-Stats-Token`.

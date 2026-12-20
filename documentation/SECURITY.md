# Security

ARENA X applies defense-in-depth across authentication, authorization, validation, file handling, and auditing. This document describes implemented controls and operational hardening requirements.

## Authentication

- Passwords are hashed with Laravel's bcrypt/Argon driver; plaintext passwords are never logged.
- API authentication uses Laravel Sanctum bearer tokens; the SPA never stores passwords.
- Login throttling: 10 attempts/minute per IP + identifier; general API traffic: 120 requests/minute per user/IP.
- Account status middleware (`active`) blocks suspended, banned, or inactive accounts from authenticated routes.
- The user model hides passwords, remember tokens, and future 2FA secrets. Email verification is available through Laravel's verification infrastructure; enable it in production by implementing the `MustVerifyEmail` contract and mail transport.
- Optional 2FA columns exist (`two_factor_secret`, recovery codes, confirmed timestamp); complete the enrollment UI and verification middleware before advertising 2FA to users.

## Authorization

- Spatie role/permission tables back role checks; roles: `super_admin`, `admin`, `organizer`, `referee`, `team_owner`, `player`, `spectator`, `sponsor`.
- Controllers enforce resource-level ownership via `canManageTournament`, `canManageTeam`, participant checks, and administrator gates.
- Role changes and self-suspension protections are limited to super administrators.
- Tournament modifications, registration decisions, result verification, payouts, sponsors, streams, overlays, and admin endpoints all perform explicit authorization checks.
- Route middleware requires authentication and active status; admin routes additionally restrict by role in the frontend and controller.

## Input and data safety

- Every request is validated with Laravel validation rules (types, enums, lengths, existence, ownership).
- Eloquent parameter binding prevents SQL injection; raw aggregate queries use bound parameters.
- React escapes output by default; no `dangerouslySetInnerHTML` is used for user content.
- JSON fields are cast and normalized before persistence.
- Score/result payloads are validated against match participants; duplicate results and duplicate payouts are prevented.
- Registration, result submission, and bracket advancement use transactions and row locks to prevent race conditions.

## File uploads and evidence

- Match and dispute evidence uploads are validated for type and size and stored on the private disk (`storage/app/private`).
- Access requires participant/official/organizer/admin authorization.
- Downloads use temporary signed URLs (`/api/v1/evidence/{evidence}/download`, `/api/v1/dispute-evidence/{evidence}/download`) that expire.
- Public media (logos, banners) is served from `storage/app/public`; executable uploads are not permitted.

## Payments and prizes

- Monetary operations are transactional and audited.
- Entry-fee payments default to `manual` gateway verification by authorized users; integrate a production provider (Stripe/PayPal) before collecting real money.
- When adding gateway webhooks, verify the provider signature against the raw request body, enforce idempotency using the provider reference, and reject replayed events.
- Refunds are requester-scoped and processed by organizers/admins.
- Prize payouts are generated once per distribution and cannot duplicate; marking paid records a reference and actor.

## Auditing and monitoring

- Sensitive operations call `AuditLogger` (actor, action, subject, metadata, IP) and are visible in **Admin → Logs**.
- Activity logs provide a human-readable timeline.
- Recommended production monitoring: Sentry for exceptions, uptime checks for `/api/v1/health` and the stats `/health`, queue failure alerts, Nginx/Reverb log review, and database backup verification.

## Infrastructure hardening

- Terminate TLS at Nginx; redirect HTTP to HTTPS; use HSTS after validation.
- Keep `APP_DEBUG=false` and `APP_ENV=production`; rotate `APP_KEY` only with a migration plan for encrypted data.
- Restrict MySQL and Redis to localhost or private networking; use strong passwords.
- Run PHP-FPM, queue workers, Reverb, and FastAPI under dedicated, least-privilege users.
- Serve the built SPA from static Nginx; do not expose Vite or Node dev servers.
- Set CSP, `X-Content-Type-Options`, `X-Frame-Options`, and a strict Referrer-Policy at the edge.
- Backups must be encrypted and stored off-server; test restores regularly.
- Keep Composer, npm, PHP, Python, MySQL, Redis, Nginx, and Supervisor patched.

## Secrets

- Never commit `.env` files, Reverb secrets, gateway keys, SMTP credentials, S3 keys, or the statistics API token.
- Use a secret manager or CI/CD variables in production.
- Rotate the statistics `STATS_API_TOKEN` and gateway credentials periodically.
- The demo seeder credentials are for local development only; change passwords before public exposure.

## Known hardening backlog

The following are recommended before a public commercial launch:

1. Complete email verification enforcement and password-reset UX.
2. Finish optional two-factor authentication enrollment/recovery flows.
3. Implement production payment gateway webhooks with signature verification and replay protection.
4. Add automated dependency and container scanning to CI.
5. Add CSP nonces and a formal incident-response/runbook process.
6. Run a third-party penetration test covering result manipulation, evidence access, and privilege escalation.

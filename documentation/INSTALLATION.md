# Installation

## Requirements

| Component | Minimum | Notes |
| --- | --- | --- |
| PHP | 8.3 | 8.4 recommended; extensions: bcmath, ctype, curl, dom, fileinfo, gd, mbstring, openssl, pdo, pdo_mysql (production) or pdo_sqlite (local), tokenizer, xml, zip |
| Composer | 2.x | |
| Node.js | 20.x | npm 10+ |
| MySQL | 8.0 | Production; SQLite is supported locally |
| Redis | 7.x | Production cache/queue; database driver works for local |
| Python | 3.12+ | Optional statistics service |
| Web server | Nginx + PHP-FPM | Production |

## 1. Clone and install backend dependencies

```bash
git clone <repository-url> arena-x
cd arena-x/backend
composer install
```

## 2. Configure the backend

```bash
cp .env.example .env
php artisan key:generate
```

For local SQLite development (default in `.env.example`):

```bash
touch database/database.sqlite
```

For MySQL, update:

```dotenv
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=arena_x
DB_USERNAME=arena_x
DB_PASSWORD=secret
```

### WebSocket variables

Generate Reverb credentials with `php artisan reverb:install` or set them manually:

```dotenv
BROADCAST_CONNECTION=reverb
REVERB_APP_ID=local-app
REVERB_APP_KEY=local-key
REVERB_APP_SECRET=local-secret
REVERB_HOST=localhost
REVERB_PORT=8080
REVERB_SCHEME=http
REVERB_SERVER_HOST=0.0.0.0
REVERB_SERVER_PORT=8080
```

Keep the same values in `frontend/.env`:

```dotenv
VITE_REVERB_APP_KEY=local-key
VITE_REVERB_HOST=localhost
VITE_REVERB_PORT=8080
VITE_REVERB_SCHEME=http
```

### Mail, queues, and storage

- Local mail uses `MAIL_MAILER=log`; review `backend/storage/logs/laravel.log`.
- `QUEUE_CONNECTION=database` is the local default. Run `php artisan queue:work` when testing queued jobs.
- Run `php artisan storage:link` so media under `storage/app/public` is web-accessible.

## 3. Migrate and seed

```bash
php artisan migrate --seed
php artisan storage:link
```

The demo seeder creates games, players, teams, tournaments, brackets, results, rankings, news, sponsors, subscription plans, and system settings.

Demo accounts use password `Password123!`:

| Role | Email |
| --- | --- |
| Super admin | `admin@arenax.gg` |
| Moderator / admin | `moderator@arenax.gg` |
| Organizer | `organizer@arenax.gg` |
| Referee | `referee@arenax.gg` |
| Sponsor | `sponsor@arenax.gg` |

## 4. Run the backend

```bash
php artisan serve --host=127.0.0.1 --port=8000
php artisan reverb:start          # separate terminal
php artisan queue:work            # when queue driver is not sync
```

Health check: http://localhost:8000/api/v1/health

## 5. Configure and run the frontend

```bash
cd ../frontend
npm install
cp .env.example .env
npm run dev
```

`frontend/.env`:

```dotenv
VITE_PROXY_TARGET=http://localhost:8000
VITE_API_URL=/api/v1
VITE_REVERB_APP_KEY=local-key
VITE_REVERB_HOST=localhost
VITE_REVERB_PORT=8080
VITE_REVERB_SCHEME=http
```

The Vite dev server proxies `/api`, `/storage`, and `/broadcasting` to Laravel. Open http://localhost:5173.

## 6. Statistics service (optional)

```bash
cd ../services/statistics
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8001
```

Set `API_TOKEN` in production and pass it as `X-Stats-Token` when calling `/api/stats/*`.

## 7. Verify the installation

```bash
cd backend && php artisan test --compact
cd ../frontend && npm run typecheck && npm run build
cd ../services/statistics && .venv/Scripts/python -m pytest -q   # Windows
```

Manual smoke test:

1. Sign in as `organizer@arenax.gg`.
2. Create a tournament from `/dashboard/organizer/new`.
3. Publish it and register a player/team.
4. Approve registrations and generate a bracket from the tournament manager.
5. Sign in as `referee@arenax.gg`, start a match, and submit a result.
6. Verify the result and confirm standings/rankings update.
7. Open `/scoreboard/match/<id>` and `/overlay/<token>` to validate broadcast views.

## Windows notes

- Use `.venv\Scripts\python` and `.venv\Scripts\activate` for Python.
- Use Git Bash or WSL for shell commands; PowerShell equivalents are fine.
- If SQLite reports a missing file, create `backend/database/database.sqlite`.
- Sanctum bearer tokens are used by the SPA; no cookie domain configuration is required for the default local setup.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Vite manifest not found` | Run `npm run build` in `frontend/` (the SPA is independent, but legacy Laravel views may need it). |
| WebSocket connection refused | Confirm `php artisan reverb:start` is running and frontend Reverb host/port match backend. |
| `419` or session errors | Clear config: `php artisan optimize:clear`. The SPA uses bearer tokens; do not mix cookie and bearer auth. |
| CORS failure | Ensure `FRONTEND_URL` and `config/cors.php` include the frontend origin. |
| Uploads not visible | Run `php artisan storage:link` and check `FILESYSTEM_DISK` / `MEDIA_DISK`. |

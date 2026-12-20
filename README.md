# ARENA X

Professional esports tournament, league, and gaming competition management platform.

ARENA X is a monorepo containing a Laravel API, a React single-page application, and an optional FastAPI statistics service. It covers public discovery, player and team management, tournament operations, bracket generation, match officiating, live scoreboards, disputes, rankings, payments, sponsorship, broadcast overlays, notifications, and platform administration.

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite 6, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Recharts, Laravel Echo + Pusher |
| Backend | PHP 8.3+, Laravel 13, Sanctum, Spatie permissions, Laravel Reverb, queues, scheduler, policies, events |
| Data | MySQL 8 (production), SQLite (local default), Redis (cache/queues) |
| Statistics | Python 3.12, FastAPI, SQLAlchemy, Pydantic |
| Infrastructure | Nginx, PHP-FPM, Supervisor, optional Docker Compose |

## Repository layout

```
frontend/                 React SPA
backend/                  Laravel API and tests
services/statistics/      Optional FastAPI Elo/statistics service
deployment/               Nginx, Supervisor, Docker, backup helper
documentation/            Installation, API, database, deployment, user, security guides
```

## Quick start (local)

Prerequisites: PHP 8.3+ with Composer, Node.js 20+, and optionally Python 3.12+.

### 1. Backend

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
touch database/database.sqlite
php artisan migrate --seed
php artisan storage:link
php artisan serve --host=127.0.0.1 --port=8000
```

The default local `.env` uses SQLite, `QUEUE_CONNECTION=database`, and Reverb broadcast. Set `REVERB_APP_ID`, `REVERB_APP_KEY`, and `REVERB_APP_SECRET` before starting the WebSocket server:

```bash
php artisan reverb:start
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open http://localhost:5173. API requests proxy to `http://localhost:8000` via `VITE_PROXY_TARGET`.

### 3. Statistics service (optional)

```bash
cd services/statistics
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8001
```

Interactive API documentation is available at http://localhost:8001/docs.

## Demo accounts

Seeded by `php artisan migrate --seed` (password: `Password123!`):

| Role | Email |
| --- | --- |
| Super admin | `admin@arenax.gg` |
| Moderator / admin | `moderator@arenax.gg` |
| Organizer | `organizer@arenax.gg` |
| Referee | `referee@arenax.gg` |
| Sponsor | `sponsor@arenax.gg` |

The seeder also creates players, teams, tournaments, brackets, results, rankings, news, sponsors, and platform settings.

## Testing

```bash
cd backend && php artisan test --compact
cd frontend && npm run typecheck && npm run build
cd services/statistics && .venv/Scripts/python -m pytest -q   # Windows
```

## Key URLs

| Area | URL |
| --- | --- |
| Public site | `/` |
| Live matches | `/live` |
| Rankings | `/rankings` |
| Dashboard | `/dashboard` |
| Organizer hub | `/dashboard/organizer` |
| Referee console | `/dashboard/referee` |
| Sponsor hub | `/dashboard/sponsor` |
| Admin panel | `/dashboard/admin` |
| OBS scoreboard (no shell) | `/scoreboard/match/:id`, `/scoreboard/tournament/:id` |
| OBS overlay | `/overlay/:token` |
| API | `/api/v1` |
| Stats service | `http://localhost:8001` |

## Documentation

- [Installation](documentation/INSTALLATION.md)
- [API reference](documentation/API.md)
- [Database](documentation/DATABASE.md)
- [Deployment](documentation/DEPLOYMENT.md)
- [User guide](documentation/USER_GUIDE.md)
- [Security](documentation/SECURITY.md)

## License

Proprietary software prepared for the ARENA X platform. Third-party dependencies retain their respective licenses.

# Deployment

This guide targets an Ubuntu 24.04 VPS and is also applicable to equivalent cloud providers. Docker is optional; a native PHP-FPM deployment is the default recommendation.

## 1. Server packages

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y nginx mysql-server redis-server supervisor git unzip curl \
  php8.3-fpm php8.3-cli php8.3-mysql php8.3-redis php8.3-mbstring php8.3-xml \
  php8.3-curl php8.3-gd php8.3-zip php8.3-bcmath php8.3-intl python3.12 python3.12-venv
```

Install Composer 2 and Node.js 20 (or build frontend in CI). Verify `php -v`, `composer -V`, `node -v`.

## 2. Database and Redis

```sql
CREATE DATABASE arena_x CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'arena_x'@'localhost' IDENTIFIED BY 'strong-password';
GRANT ALL PRIVILEGES ON arena_x.* TO 'arena_x'@'localhost';
FLUSH PRIVILEGES;
```

Secure MySQL (`sudo mysql_secure_installation`) and Redis:

```conf
# /etc/redis/redis.conf
bind 127.0.0.1
requirepass strong-redis-password
```

## 3. Application files

```bash
sudo mkdir -p /var/www/arena-x
sudo chown -R $USER:www-data /var/www/arena-x
cd /var/www/arena-x
git clone <repository-url> .
cd backend
composer install --no-dev --optimize-autoloader
cp .env.example .env
php artisan key:generate
```

Production `.env` essentials:

```dotenv
APP_ENV=production
APP_DEBUG=false
APP_URL=https://api.arenax.example.com
FRONTEND_URL=https://arenax.example.com
SESSION_DOMAIN=.arenax.example.com
SANCTUM_STATEFUL_DOMAINS=arenax.example.com,api.arenax.example.com

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_DATABASE=arena_x
DB_USERNAME=arena_x
DB_PASSWORD=strong-password

CACHE_STORE=redis
QUEUE_CONNECTION=redis
SESSION_DRIVER=redis
REDIS_HOST=127.0.0.1
REDIS_PASSWORD=strong-redis-password

BROADCAST_CONNECTION=reverb
REVERB_APP_ID=arena-x
REVERB_APP_KEY=generated-key
REVERB_APP_SECRET=generated-secret
REVERB_HOST=api.arenax.example.com
REVERB_PORT=443
REVERB_SCHEME=https
REVERB_SERVER_HOST=0.0.0.0
REVERB_SERVER_PORT=8080

MAIL_MAILER=smtp
MAIL_HOST=smtp.provider.com
MAIL_PORT=587
MAIL_USERNAME=...
MAIL_PASSWORD=...
MAIL_FROM_ADDRESS=no-reply@arenax.example.com
```

Storage: use local disk with a backup, or configure S3-compatible cloud media storage through Laravel's filesystem (`AWS_*` variables) and set `FILESYSTEM_DISK=s3`.

## 4. Deploy schema and caches

```bash
cd /var/www/arena-x/backend
php artisan migrate --force
php artisan storage:link
php artisan optimize
php artisan event:cache
php artisan route:cache
php artisan config:cache
```

Do **not** run `--seed` in production unless demo data is explicitly wanted.

## 5. Build the frontend

```bash
cd /var/www/arena-x/frontend
npm ci
printf 'VITE_API_URL=https://api.arenax.example.com/api/v1\nVITE_REVERB_APP_KEY=generated-key\nVITE_REVERB_HOST=api.arenax.example.com\nVITE_REVERB_PORT=443\nVITE_REVERB_SCHEME=https\n' > .env
npm run build
```

Serve `frontend/dist` from Nginx. API and WebSocket domains use the backend server block.

## 6. Nginx and SSL

Copy `deployment/nginx/arena-x.conf` to `/etc/nginx/sites-available/arena-x.conf`, update domains/paths/socket, then:

```bash
sudo ln -s /etc/nginx/sites-available/arena-x.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d arenax.example.com -d api.arenax.example.com
```

The configuration:

- Serves the SPA with history fallback.
- Routes PHP to PHP-FPM on the API host.
- Proxies `/broadcasting` to Reverb with WebSocket upgrade headers.
- Serves public `storage/` assets.
- Optionally proxies `/stats-service/` to FastAPI.

## 7. PHP-FPM permissions

```bash
sudo chown -R www-data:www-data /var/www/arena-x/backend/storage /var/www/arena-x/backend/bootstrap/cache
sudo find /var/www/arena-x/backend/storage -type d -exec chmod 775 {} \;
sudo find /var/www/arena-x/backend/storage -type f -exec chmod 664 {} \;
```

Set `upload_max_filesize`/`post_max_size` to match `max_upload_mb` platform settings and match evidence limits.

## 8. Supervisor services

Copy `deployment/supervisor/arena-x.conf` to `/etc/supervisor/conf.d/arena-x.conf` and adjust user/paths. It starts:

- Two queue workers.
- Scheduler loop (`schedule:work`).
- Reverb WebSocket server on port 8080.
- FastAPI statistics service on port 8001.

```bash
sudo supervisorctl reread
sudo supervisorctl update
sudo supervisorctl status
```

Alternative to `schedule:work`:

```cron
* * * * * cd /var/www/arena-x/backend && php artisan schedule:run >> /dev/null 2>&1
```

## 9. Statistics service

```bash
cd /var/www/arena-x/services/statistics
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env
```

Set `API_TOKEN` to a shared secret, `DATABASE_URL` to a persistent path, and `CORS_ORIGINS` to allowed frontends. Supervisor runs Uvicorn behind Nginx.

## 10. Backups and monitoring

- Schedule `deployment/backup.sh` nightly and copy backups off-server.
- Copy `storage/app` (private evidence and public media) to off-server storage.
- Monitor `/api/v1/health`, `/health` on the stats service, queue failures (`php artisan queue:failed`), Reverb logs, Nginx access/error logs, and Supervisor state.
- Recommended integrations: Sentry (`sentry-laravel`), Laravel Telescope in staging only, UptimeRobot or similar for health checks.
- Keep logs in `backend/storage/logs`; configure log rotation via `/etc/logrotate.d/arena-x`.

## 11. Docker option

`deployment/docker/docker-compose.yml` provides optional MySQL, Redis, and statistics containers. Run it when you want managed local/staging infrastructure:

```bash
docker compose -f deployment/docker/docker-compose.yml up -d
```

Point `backend/.env` at `127.0.0.1` ports and continue using native PHP/Node for the application. Docker is not required for production.

## 12. Release checklist

- [ ] `php artisan test` passes.
- [ ] `npm run typecheck && npm run build` passes.
- [ ] Statistics service tests pass.
- [ ] `.env` has `APP_DEBUG=false`, production database/Redis/mail/S3 values.
- [ ] `php artisan migrate --force`, `optimize`, and caches refreshed.
- [ ] Reverb and both Supervisor workers healthy.
- [ ] HTTPS certificates valid; mixed-content check passes.
- [ ] Backups and log rotation configured.
- [ ] Demo accounts removed or passwords changed.
- [ ] Scheduled rankings rebuild and notification jobs verified.

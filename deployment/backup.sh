#!/usr/bin/env bash
# ARENA X MySQL backup helper. Add to cron, e.g.:
#   15 3 * * * /var/www/arena-x/deployment/backup.sh >> /var/log/arena-x-backup.log 2>&1
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/arena-x}"
DB_NAME="${DB_DATABASE:-arena_x}"
DB_USER="${DB_USERNAME:-arena_x}"
DB_PASS="${DB_PASSWORD:?Set DB_PASSWORD in the environment}"
DB_HOST="${DB_HOST:-127.0.0.1}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date +%Y%m%d-%H%M%S)"

mkdir -p "$BACKUP_DIR"

mysqldump \
  --host="$DB_HOST" \
  --user="$DB_USER" \
  --password="$DB_PASS" \
  --single-transaction \
  --quick \
  --routines \
  --triggers \
  --databases "$DB_NAME" \
  | gzip -9 > "$BACKUP_DIR/arena-x-$STAMP.sql.gz"

find "$BACKUP_DIR" -name 'arena-x-*.sql.gz' -mtime +"$RETENTION_DAYS" -delete

echo "Backup written: $BACKUP_DIR/arena-x-$STAMP.sql.gz"

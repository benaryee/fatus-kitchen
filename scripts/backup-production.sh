#!/bin/sh
set -eu

COMPOSE="docker compose -p fatu-production --env-file .env.production -f docker-compose.production.yml"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/fatu-kitchen}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$BACKUP_DIR/fatu_kitchen_production_$STAMP.dump"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
$COMPOSE exec -T postgres-production pg_dump -U fatu_prod -d fatu_kitchen_production -Fc > "$FILE"
chmod 600 "$FILE"
sha256sum "$FILE" > "$FILE.sha256"
echo "Created $FILE and checksum. Copy both to owner-controlled encrypted off-host storage, then complete a disposable restore drill."

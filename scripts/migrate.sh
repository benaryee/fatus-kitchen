#!/bin/sh
# Apply every sql/NNN_*.sql migration in order, once, with checksum tracking.
# Used by the production and preview compose stacks (MIGRATIONS_DIR=/migrations)
# and directly against a staging database (MIGRATIONS_DIR=sql).
set -eu

: "${DATABASE_URL:?DATABASE_URL is required}"
MIGRATIONS_DIR="${MIGRATIONS_DIR:-/migrations}"

checksum() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | awk '{print $1}'
  else shasum -a 256 "$1" | awk '{print $1}'; fi
}

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q <<'SQL'
CREATE TABLE IF NOT EXISTS app_schema_migrations (
  version text PRIMARY KEY,
  checksum text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);
SQL

count=0
for file in "$MIGRATIONS_DIR"/[0-9][0-9][0-9]_*.sql; do
  [ -f "$file" ] || { echo "ERROR: no migrations found in $MIGRATIONS_DIR"; exit 1; }
  version="$(basename "$file")"
  sum="$(checksum "$file")"
  existing="$(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -At -v version="$version" <<'SQL'
SELECT checksum FROM app_schema_migrations WHERE version = :'version';
SQL
)"
  count=$((count + 1))
  if [ -n "$existing" ]; then
    [ "$existing" = "$sum" ] || { echo "ERROR: migration drift for $version"; exit 1; }
    echo "Already applied: $version"
    continue
  fi
  echo "Applying: $version"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$file"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -v version="$version" -v checksum="$sum" <<'SQL'
INSERT INTO app_schema_migrations(version, checksum) VALUES (:'version', :'checksum');
SQL
done

echo "Migrations up to date ($count files, checksum tracked)."

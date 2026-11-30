#!/bin/sh
set -eu

COMPOSE_FILE="docker-compose.preview.yml"
ENV_FILE=".env.preview"

command -v docker >/dev/null 2>&1 || { echo "Docker is required."; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Docker Compose v2 is required."; exit 1; }
[ -f "$ENV_FILE" ] || { echo "Copy .env.preview.runtime.example to .env.preview first."; exit 1; }
if grep -q 'CHANGE_ME' "$ENV_FILE"; then
  echo "Replace every CHANGE_ME value in .env.preview before startup."
  exit 1
fi
: "${PREVIEW_BASIC_AUTH_HASH:?Export PREVIEW_BASIC_AUTH_HASH before startup}"

docker compose -p fatu-preview --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --build

attempt=0
until curl --fail --silent http://127.0.0.1:4100/health >/dev/null; do
  attempt=$((attempt+1))
  [ "$attempt" -lt 60 ] || { docker compose -p fatu-preview --env-file "$ENV_FILE" -f "$COMPOSE_FILE" ps; exit 1; }
  sleep 2
done

docker compose -p fatu-preview --env-file "$ENV_FILE" -f "$COMPOSE_FILE" ps
echo "Preview API health passed."
echo "Local storefront: http://127.0.0.1:3100/owner-review?release=v1.7.1"
echo "Local protected proxy: http://127.0.0.1:8080/owner-review?release=v1.7.1"
echo "Public URL after correct DNS/SSL: https://preview.fatukitchens.com/owner-review?release=v1.7.1"

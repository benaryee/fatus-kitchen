#!/bin/sh
set -eu

COMPOSE="docker compose -p fatu-production --env-file .env.production -f docker-compose.production.yml"

command -v docker >/dev/null 2>&1 || { echo "Docker is required."; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Docker Compose v2 is required."; exit 1; }
./scripts/validate-production-env.sh .env.production

if docker ps --format '{{.Names}}' | grep -Eq 'fatu-preview.*caddy|caddy-preview'; then
  echo "ERROR: preview Caddy is still binding public ports. Stop it before production cutover."
  exit 1
fi

$COMPOSE up -d postgres-production redis-production
$COMPOSE run --rm migrate-production
$COMPOSE up -d --build api-production worker-production storefront-production caddy-production

attempt=0
until curl --fail --silent http://127.0.0.1:4100/health >/dev/null; do
  attempt=$((attempt+1))
  [ "$attempt" -lt 60 ] || { $COMPOSE ps; $COMPOSE logs --tail=200 api-production; exit 1; }
  sleep 2
done

$COMPOSE ps
echo "Production API health passed."
echo "Local storefront: http://127.0.0.1:3100/"
echo "Public URL after corrected DNS and ACME: https://fatukitchens.com/"

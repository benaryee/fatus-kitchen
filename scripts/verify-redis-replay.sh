#!/bin/sh
set -eu

[ "${ALLOW_PRODUCTION_QUEUE_DRILL:-}" = "YES" ] || {
  echo "Set ALLOW_PRODUCTION_QUEUE_DRILL=YES only during the scheduled cutover window."
  exit 1
}
COMPOSE="docker compose -p fatu-production --env-file .env.production -f docker-compose.production.yml"

before="$($COMPOSE exec -T postgres-production psql -U fatu_prod -d fatu_kitchen_production -At -c "SELECT count(*) FROM transactional_outbox WHERE published_at IS NULL")"
$COMPOSE stop worker-production
$COMPOSE exec -T redis-production redis-cli ping
$COMPOSE start worker-production
sleep 8
after="$($COMPOSE exec -T postgres-production psql -U fatu_prod -d fatu_kitchen_production -At -c "SELECT count(*) FROM transactional_outbox WHERE published_at IS NULL")"
failed="$($COMPOSE exec -T postgres-production psql -U fatu_prod -d fatu_kitchen_production -At -c "SELECT count(*) FROM transactional_outbox WHERE published_at IS NULL AND last_error IS NOT NULL")"

echo "Unpublished before restart: $before"
echo "Unpublished after restart:  $after"
echo "Unpublished with errors:    $failed"
[ "$failed" = "0" ] || { echo "ERROR: outbox replay has failed events."; exit 1; }
[ "$after" -le "$before" ] || { echo "ERROR: unpublished outbox count increased."; exit 1; }
echo "Redis reconnect/outbox replay drill passed. A controlled paid UAT order is still required for end-to-end evidence."

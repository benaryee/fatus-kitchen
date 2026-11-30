#!/bin/sh
set -eu

COMPOSE="docker compose -p fatu-production --env-file .env.production -f docker-compose.production.yml"
./scripts/validate-production-env.sh .env.production

echo "Database migration ledger"
$COMPOSE exec -T postgres-production psql -U fatu_prod -d fatu_kitchen_production -v ON_ERROR_STOP=1 -c \
  "SELECT version, checksum, applied_at FROM app_schema_migrations ORDER BY version;"

echo "Payment, outbox, kitchen, and print readiness"
$COMPOSE exec -T postgres-production psql -U fatu_prod -d fatu_kitchen_production -v ON_ERROR_STOP=1 <<'SQL'
SELECT provider, processing_state, count(*) FROM payment_webhook_events GROUP BY 1,2 ORDER BY 1,2;
SELECT count(*) AS unpublished_outbox_events FROM transactional_outbox WHERE published_at IS NULL;
SELECT count(*) AS failed_webhooks_last_24h FROM payment_webhook_events WHERE processing_state='FAILED' AND received_at >= now()-interval '24 hours';
SELECT stage, count(*) FROM kitchen_queue_records GROUP BY stage ORDER BY stage;
SELECT event_type, count(*) FROM transactional_outbox WHERE event_type LIKE 'ORDER_PLACED_NOTIFICATION' OR event_type LIKE 'CUSTOMER_STATUS_%' GROUP BY event_type ORDER BY event_type;
SELECT status, count(*) FROM manual_payment_intents GROUP BY status ORDER BY status;
SELECT count(*) AS illegal_pending_reservations
FROM manual_payment_intents
WHERE status IN ('PENDING_MANUAL_VERIFICATION','UNDERPAID_PENDING_RESOLUTION')
  AND (reserve_inventory OR reserve_capacity);
SQL

echo "Redis and application containers"
$COMPOSE exec -T redis-production redis-cli ping
$COMPOSE ps
echo "Readiness audit completed. Any non-zero failure or illegal-reservation count blocks launch."

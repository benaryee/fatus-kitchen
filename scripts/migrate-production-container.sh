#!/bin/sh
set -eu

: "${DATABASE_URL:?DATABASE_URL is required}"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
CREATE TABLE IF NOT EXISTS app_schema_migrations (
  version text PRIMARY KEY,
  checksum text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);
SQL

for file in \
  /migrations/001_core_schema.sql \
  /migrations/002_menu_catalog_and_manual_payments.sql \
  /migrations/003_catalog_ops_rules_v1_1.sql \
  /migrations/004_go_live_catalog_activation_v1_2.sql \
  /migrations/005_culinary_nutrition_and_customer_preferences_v1_3.sql \
  /migrations/006_checkout_manual_payment_intents_v1_4.sql \
  /migrations/007_verified_payments_kitchen_and_order_access_v1_5.sql \
  /migrations/008_launch_preview_and_print_compatibility_v1_6.sql \
  /migrations/009_reorder_and_owner_feedback_v1_7.sql \
  /migrations/010_backend_api_completion_v1_9.sql \
  /migrations/011_payments_refunds_print_idempotency_v1_9.sql
do
  version="$(basename "$file")"
  checksum="$(sha256sum "$file" | awk '{print $1}')"
  existing="$(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -At -v version="$version" 2>/dev/null <<'SQL' || true
SELECT checksum FROM app_schema_migrations WHERE version = :'version';
SQL
)"
  if [ -n "$existing" ]; then
    [ "$existing" = "$checksum" ] || { echo "ERROR: migration drift for $version"; exit 1; }
    echo "Already applied: $version"
    continue
  fi
  echo "Applying: $version"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$file"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v version="$version" -v checksum="$checksum" <<'SQL'
INSERT INTO app_schema_migrations(version, checksum) VALUES (:'version', :'checksum');
SQL
done

echo "Production migrations 001-011 applied with checksum tracking."

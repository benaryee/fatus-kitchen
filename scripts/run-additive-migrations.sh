#!/bin/sh
set -eu
: "${DATABASE_URL:?DATABASE_URL is required}"
for file in sql/002_menu_catalog_and_manual_payments.sql sql/003_catalog_ops_rules_v1_1.sql sql/004_go_live_catalog_activation_v1_2.sql sql/005_culinary_nutrition_and_customer_preferences_v1_3.sql sql/006_checkout_manual_payment_intents_v1_4.sql sql/007_verified_payments_kitchen_and_order_access_v1_5.sql sql/008_launch_preview_and_print_compatibility_v1_6.sql sql/009_reorder_and_owner_feedback_v1_7.sql sql/010_backend_api_completion_v1_9.sql sql/011_payments_refunds_print_idempotency_v1_9.sql; do
  printf 'Applying %s\n' "$file"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$file"
done
printf 'Additive migrations completed.\n'

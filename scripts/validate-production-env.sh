#!/bin/sh
set -eu

ENV_FILE="${1:-.env.production}"
[ -f "$ENV_FILE" ] || { echo "Missing $ENV_FILE"; exit 1; }

value() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1; }
require_exact() {
  actual="$(value "$1")"
  [ "$actual" = "$2" ] || { echo "ERROR: $1 must equal $2 (found: $actual)"; exit 1; }
}

if grep -n 'CHANGE_ME' "$ENV_FILE"; then
  echo "ERROR: replace every CHANGE_ME value before production startup."
  exit 1
fi

require_exact APP_ENVIRONMENT production
require_exact PAYMENT_MODE live
require_exact PREVIEW_ACCESS_ENABLED false
require_exact PREVIEW_DEMO_PAYMENT_ENABLED false
require_exact ALLOW_STAGING_TAX_ESTIMATES false
require_exact PUBLIC_BASE_URL https://fatukitchens.com
require_exact COOKIE_DOMAIN fatukitchens.com
require_exact ZELLE_PHONE '+1 (346) 625-7988'
require_exact ZELLE_EMAIL fatuskitchen1@gmail.com
require_exact ORDER_NOTIFICATION_MODE smtp
require_exact ORDER_NOTIFICATION_EMAIL fatuskitchen1@gmail.com
require_exact PRINT_DISPATCH_ENABLED false
CASH_TAG="$(value CASH_APP_TAG)"
[ "$CASH_TAG" = "'\$fatuskitchen'" ] || [ "$CASH_TAG" = '\$fatuskitchen' ] || {
  echo "ERROR: CASH_APP_TAG must be the verified literal \$fatuskitchen handle."
  exit 1
}

VPS_IP="$(value REAL_VPS_PUBLIC_IP)"
[ -n "$VPS_IP" ] || { echo "ERROR: REAL_VPS_PUBLIC_IP is required."; exit 1; }
[ "$VPS_IP" != "15.197.148.33" ] || { echo "ERROR: 15.197.148.33 is GoDaddy parking, not the application VPS."; exit 1; }
[ "$VPS_IP" != "3.33.130.190" ] || { echo "ERROR: 3.33.130.190 is GoDaddy parking, not the application VPS."; exit 1; }

case "$(value DATABASE_URL)" in
  *preview*) echo "ERROR: production DATABASE_URL contains preview."; exit 1;;
  *fatu_kitchen_production*) ;;
  *) echo "ERROR: production DATABASE_URL must target fatu_kitchen_production."; exit 1;;
esac
case "$(value REDIS_URL)" in
  */0) ;;
  *) echo "ERROR: production REDIS_URL must use the dedicated production DB 0."; exit 1;;
esac
STRIPE_ENABLED="$(value STRIPE_ENABLED)"
PAYPAL_ENABLED="$(value PAYPAL_ENABLED)"
[ "$STRIPE_ENABLED" = false ] || [ "$STRIPE_ENABLED" = true ] || { echo "ERROR: STRIPE_ENABLED must be true or false."; exit 1; }
[ "$PAYPAL_ENABLED" = false ] || [ "$PAYPAL_ENABLED" = true ] || { echo "ERROR: PAYPAL_ENABLED must be true or false."; exit 1; }
if [ "$STRIPE_ENABLED" = true ]; then
  case "$(value STRIPE_SECRET_KEY)" in sk_live_*) ;; *) echo "ERROR: enabled STRIPE_SECRET_KEY is not live-mode."; exit 1;; esac
  case "$(value NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY)" in pk_live_*) ;; *) echo "ERROR: enabled Stripe publishable key is not live-mode."; exit 1;; esac
  [ -n "$(value STRIPE_WEBHOOK_SECRET)" ] || { echo "ERROR: enabled Stripe webhook secret is required."; exit 1; }
fi
if [ "$PAYPAL_ENABLED" = true ]; then
  require_exact PAYPAL_API_BASE_URL https://api-m.paypal.com
  [ -n "$(value PAYPAL_CLIENT_ID)" ] || { echo "ERROR: enabled PayPal client id is required."; exit 1; }
  [ -n "$(value PAYPAL_CLIENT_SECRET)" ] || { echo "ERROR: enabled PayPal client secret is required."; exit 1; }
  [ -n "$(value PAYPAL_WEBHOOK_ID)" ] || { echo "ERROR: enabled PayPal webhook id is required."; exit 1; }
fi

[ -n "$(value TAX_QUOTE_API_URL)" ] || { echo "ERROR: live tax provider URL required."; exit 1; }
[ -n "$(value TAX_QUOTE_API_KEY)" ] || { echo "ERROR: live tax provider key required."; exit 1; }
[ -n "$(value EMAIL_VERIFICATION_DELIVERY_URL)" ] || { echo "ERROR: customer email verification delivery URL required."; exit 1; }
[ -n "$(value EMAIL_VERIFICATION_API_KEY)" ] || { echo "ERROR: customer email verification API key required."; exit 1; }
[ "$(value FULFILLMENT_ACTION_SECRET | wc -c)" -ge 33 ] || { echo "ERROR: FULFILLMENT_ACTION_SECRET must contain at least 32 characters."; exit 1; }
[ -n "$(value INBOUND_MAIL_WEBHOOK_SECRET)" ] || { echo "ERROR: INBOUND_MAIL_WEBHOOK_SECRET is required for owner reply commands."; exit 1; }
if [ -z "$(value SMTP_URL)" ]; then
  [ -n "$(value SMTP_HOST)" ] || { echo "ERROR: SMTP_HOST or SMTP_URL is required for owner order notifications."; exit 1; }
  [ -n "$(value SMTP_USER)" ] || { echo "ERROR: SMTP_USER is required when SMTP_URL is empty."; exit 1; }
  [ -n "$(value SMTP_PASSWORD)" ] || { echo "ERROR: SMTP_PASSWORD is required when SMTP_URL is empty."; exit 1; }
fi

echo "Production environment validation passed. Manual payments are active; optional gateways are validated only when enabled."

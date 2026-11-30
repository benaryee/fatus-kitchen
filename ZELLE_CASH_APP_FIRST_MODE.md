# Zelle + Cash App First Mode

This additive configuration runs the v1.9.0-rc2 backend without Stripe, PayPal, or another merchant-service API. Gateway code remains present but fail-closed until credentials are obtained and the corresponding feature flag is deliberately enabled.

## Environment

```dotenv
APP_ENVIRONMENT=preview
PAYMENT_MODE=sandbox
STRIPE_ENABLED=false
PAYPAL_ENABLED=false
NEXT_PUBLIC_CARD_GATEWAYS_ENABLED=false
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
PAYPAL_CLIENT_ID=
PAYPAL_CLIENT_SECRET=
PAYPAL_WEBHOOK_ID=

ZELLE_PHONE=+1 (346) 625-7988
ZELLE_EMAIL=fatuskitchen1@gmail.com
CASH_APP_TAG='$fatuskitchen'
PRINT_DISPATCH_ENABLED=false
```

Use the isolated preview database `fatu_kitchen_preview`, Redis DB 1, sandbox tax configuration, and owner-controlled random values for staff/JWT/session secrets. Never commit the populated environment file.

## Customer flow

1. Place the order with `paymentMethod` equal to `ZELLE` or `CASH_APP`.
2. The order returns a pending manual-payment intent, exact amount, expiration, destination, and order-number memo instructions.
3. No inventory, kitchen capacity, kitchen job, or physical print dispatch is reserved while pending or underpaid.
4. For catering, installment 1 is the 50% deposit. After verification, installment 2 is exposed as the balance and can receive its own manual intent.

## Staff reconciliation

- List: `GET /api/staff/manual-payments`
- Verify: `POST /api/staff/manual-payments/:id/verify`
- Exact amount: promotes the relevant installment.
- Underpayment: remains held and receives a 24-hour resolution period.
- Overpayment: staff must explicitly select `REFUND` or `CREDIT`.
- Unverified intents expire after the configured initial window (currently four hours in the service). The worker checks expiry every minute.
- Only verification of the first required installment reserves inventory/capacity and produces the kitchen outbox event. A later catering balance never queues the kitchen twice.

## Refunds

- Through 30 minutes: automatic policy approval; Zelle/Cash App refund work is placed in `MANUAL_REFUND_REQUIRED`.
- After 30 minutes through 24 hours: staff approval is required.
- Staff records completion at `POST /api/staff/cancellations/refunds/:id/complete-manual` with a manual refund reference.
- After 24 hours: authorized operational/quality exception only.

## Enabling a gateway later

Do not change code. Add credentials out-of-band, register and verify its webhook, complete sandbox acceptance, then set only the relevant flag (`STRIPE_ENABLED=true` or `PAYPAL_ENABLED=true`). Production validation requires live credentials only for a gateway whose flag is true.

# Fatu Kitchen Backend/API Completion — v1.9.0-rc2

This additive release is based on the verified v1.8.0 code and the v1.9.0-rc1 backend block. It does not modify the verified `Fatu_Kitchen_Launch_Release_v1.8.0.zip`.

## Completed in this block

- Installment-bound Stripe and PayPal sessions/webhooks with signature verification, provider-event replay protection, and provider-transaction uniqueness.
- Separate catering deposit and balance installments. Paying the later balance never reserves capacity or queues the kitchen a second time.
- Customer payment-session access by guest order token or authenticated customer ownership.
- Zelle and Cash App intents for both initial payments and catering balances. Underpayments remain held; overpayments require refund or credit disposition; expired pending intents never reserve capacity.
- Durable, per-captured-payment cancellation refund ledger. Automatic refunds apply through 30 minutes; requests through 24 hours require staff approval; manual Zelle/Cash App refunds require staff completion evidence.
- Database-backed Potato Greens availability on reorder, current variant pricing, customer allergy/comment preservation, and explicit checkout revalidation messaging.
- Production-only physical print dispatch, idempotent print retry claims, and a second worker-side environment guard.
- Migration 011 and migration-runner wiring.

## New/expanded API contracts

- `POST /api/orders/:id/payment-session`
- `POST /api/orders/:id/manual-payment-intent`
- `POST /api/webhooks/stripe`
- `POST /api/webhooks/paypal`
- `GET /api/staff/manual-payments`
- `POST /api/staff/manual-payments/:id/verify`
- `POST /api/orders/:id/cancel`
- `GET /api/staff/cancellations`
- `POST /api/staff/cancellations/:id/approve`
- `POST /api/staff/cancellations/refunds/:id/complete-manual`
- `POST /api/staff/kitchen/print-jobs/:id/retry` (requires `X-Idempotency-Key` and approved production printing)

## Verification performed

```text
npm test                         82 passed, 0 failed
npm run typecheck               passed: domain, API, worker, storefront
npm run build                   passed: catalog sync, domain, API, worker, storefront
npx tsc -p tsconfig.json --noEmit passed
sh -n scripts/*.sh              passed
git diff --check                passed
secret-pattern scan             passed
```

The automated suite includes a mocked transaction-level payment-promotion test proving webhook replay short-circuits and a catering balance payment does not create another fulfillment reservation or kitchen outbox event. This execution environment did not provide Docker or `psql`, so migration 011 still requires a disposable PostgreSQL/Redis integration run in Bernard's sandbox before merge.

## Required sandbox acceptance before production

1. Apply migrations 001–011 to a clean PostgreSQL database and to a copy upgraded from 001–010.
2. Exercise concurrent duplicate Stripe/PayPal webhook delivery and confirm one payment/promotion per installment.
3. Complete deposit then balance for a catering order and confirm one kitchen queue record and zero duplicate print jobs.
4. Test Zelle/Cash App exact, underpaid, overpaid-refund, overpaid-credit, and expiry cases.
5. Test automatic, staff-assisted, mixed gateway, and manual refund completion paths with sandbox providers.
6. Keep `APP_ENVIRONMENT=preview`, sandbox keys, Redis DB 1, and `PRINT_DISPATCH_ENABLED=false` during sandbox acceptance.
7. Test physical printing only in an approved production acceptance window.

## External-provider dependencies remaining

- Live Stripe and PayPal accounts, webhook endpoints/secrets, and refund acceptance.
- Live destination-tax provider credentials and jurisdiction acceptance cases.
- UPS address standardization, label purchase, and tracking-event integration.
- Transactional email delivery credentials.
- Physical print-bridge URL/token/printer calibration.
- PostgreSQL/Redis backup-restore and replay acceptance on the target VPS.

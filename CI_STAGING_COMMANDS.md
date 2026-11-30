# CI and Staging Commands — v1.5.0

## Clean CI verification

```bash
corepack enable
node --version   # must be 22.x
npm --version    # must be 10.x or newer
npm ci
npm run catalog:sync
npm test
npm run typecheck
npm run build
```

`package-lock.json` is included. Use `npm install` only when intentionally changing dependencies; use `npm ci` for deterministic CI and staging builds.

## Staging database migration

```bash
cp .env.example .env
# Fill every <replace-...> value, then:
set -a
. ./.env
set +a
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f path/to/core-schema.sql
./scripts/run-additive-migrations.sh
```

The additive sequence is `002` through `007`. Migration `007` adds verified-payment promotions, reservations, transactional outbox records, kitchen queue records, print jobs, and guest/account order projections.

## Production-like Docker staging

```bash
node scripts/staging-preflight.mjs
docker compose --env-file .env -f docker-compose.staging.yml build --pull
docker compose --env-file .env -f docker-compose.staging.yml up -d postgres redis
./scripts/run-additive-migrations.sh
docker compose --env-file .env -f docker-compose.staging.yml up -d api worker storefront
docker compose --env-file .env -f docker-compose.staging.yml ps
curl --fail http://localhost:4000/health
```

## Required integration order

1. Create the canonical pending order, then call `OrderProjectionService.registerPending(...)` in the same application workflow to write `order_operational_state` and `order_cart_snapshots`.
2. Include the canonical `orderId` in Stripe/PayPal metadata or the manual-payment intent.
3. Accept payment confirmation only through a verified gateway webhook or audited staff reconciliation.
4. Let the promotion transaction create reservations and the `ORDER_PAYMENT_VERIFIED` outbox event.
5. Let the worker publish the idempotent kitchen job and generate print payloads.

Never mark an order paid from a browser return URL.

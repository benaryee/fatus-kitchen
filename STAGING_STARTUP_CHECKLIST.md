# Staging Startup Checklist — Sprint Days 1–10

## 1. Prepare configuration

1. Copy `.env.example` to `.env`.
2. Replace every `<replace-...>` value. Use test-mode gateway credentials in staging.
3. Keep `ALLOW_STAGING_TAX_ESTIMATES=true` only in staging. Production startup requires a live `STRIPE_TAX_API_KEY`.
4. Keep `POTATO_GREENS_AVAILABLE=false` until operations confirms an ordering window.
5. Set `HOLIDAY_BLACKOUT_DATES` as comma-separated `YYYY-MM-DD` Tuesday dates when required.
6. Run `node scripts/staging-preflight.mjs`.

## 2. Install and validate locally

```bash
npm install
npm run catalog:sync
npm test
npm run typecheck
```

The sync command copies the canonical catalog JSON and all 16 official 1088×400 images into the storefront build inputs.

## 3. Start PostgreSQL and Redis

```bash
docker compose --env-file .env -f docker-compose.staging.yml up -d postgres redis
docker compose --env-file .env -f docker-compose.staging.yml ps
```

Apply the previously approved core schema migration first. Then run:

```bash
set -a
. ./.env
set +a
./scripts/run-additive-migrations.sh
```

The additive sequence is `002` through `007`. Migration `004` aborts unless exactly 64 variants are active.

## 4. Start the API, worker, and storefront

```bash
docker compose --env-file .env -f docker-compose.staging.yml up -d --build api worker storefront
curl --fail http://localhost:4000/health
open http://localhost:3000
```

## 5. Required staging smoke tests

- Confirm all 16 official menu images load.
- Confirm four locked prices: $230/$120 Mixed Meat and $280/$150 Seafood.
- Confirm one half tray is rejected and two half trays pass.
- Confirm Potato Greens is blocked while the availability flag is false.
- Confirm a PO box, AK, HI, PR, APO, FPO and DPO address is rejected.
- Confirm the quote includes server-calculated merchandise, $50 shipping, destination tax and optional tip.
- Confirm checkout remains blocked below $160.
- Confirm Sunday 11:59 AM Central selects the upcoming Tuesday and 12:01 PM selects the following Tuesday.
- Confirm allergy information is required.
- Confirm “Made to Your Satisfaction” comments remain separate from allergies.
- Confirm Zelle/Cash App pending records set all reservation and kitchen-queue flags to `false`.
- Confirm duplicate Stripe/PayPal events create only one promotion, reservation pair, and kitchen job.
- Confirm exact manual payment promotes; underpayment stays unreserved; overpayment requires REFUND or CREDIT.
- Confirm Letter/A4, 4×6, and packing-slip payloads print allergies before customer preparation comments.
- Confirm guest lookup rejects mismatched email/ZIP and reorder rebuilds at current prices.

## 6. Production substitutions before launch

- Replace the staging tax estimate with the live destination-tax adapter.
- Load live payment credentials from the owner-controlled secret manager, not the `.env` file in source control.
- Use managed PostgreSQL and Redis URLs with TLS and backups.
- Put the API behind HTTPS and restrict `ALLOWED_ORIGINS` to the final storefront domain.
- Run a clean migration rehearsal, backup/restore test, payment test and printer test before DNS cutover.

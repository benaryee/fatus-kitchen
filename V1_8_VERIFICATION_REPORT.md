# Fatu Kitchen Launch Cutover v1.8.0 — Verification Report

Verification completed on November 20, 2026.

## Passed in the build workspace

- `npm test`: **56/56 passed**.
- `npm run typecheck`: passed for shared domain, NestJS API, BullMQ worker, and Next.js storefront.
- `npm run build`: passed; the storefront produced optimized menu, checkout, kitchen, orders, and owner-review routes.
- Shell syntax validation passed for production environment guard, checksum migration runner, VPS startup, public verification, readiness audit, Redis replay drill, and backup scripts.
- Production environment guard was exercised with generated non-secret test values and passed; it explicitly rejects both known GoDaddy parking addresses, placeholders, preview/synthetic settings, sandbox gateway keys, preview data names, and incorrect manual-payment identifiers.
- Production and preview Compose YAML files parsed successfully.
- Production stack contains dedicated PostgreSQL, Redis, API, worker, storefront, migration, and Caddy services; it contains no preview service.
- Migration runner orders `001–009`, records SHA-256 checksums, skips matching applied migrations, and fails closed on drift.
- Caddy production configuration contains only `fatukitchens.com` and `www.fatukitchens.com`; `www` permanently redirects to the apex.
- Live payment/manual reconciliation, outbox replay, physical print acceptance, owner authorization, first-week monitoring, and off-host backup procedures are packaged.
- Locked rules remain unchanged: 16 dishes, 64 variants, tier prices, two-half-tray minimum, $160 inclusive qualifying minimum, $50 shipping, Sunday noon Central cutoff for Tuesday UPS dispatch, Potato Greens availability control, and verified Zelle/Cash App identifiers.

## Requires the real VPS and provider accounts

The following are deployment acceptance gates and were not falsely simulated in this build workspace:

- Docker Compose runtime startup on the real Ubuntu VPS.
- Clean PostgreSQL execution of migrations `001–009` and a disposable restore drill.
- Real GoDaddy apex/`www` DNS propagation to the supplied VPS IP.
- Public ACME certificate issuance and HTTPS verification.
- Stripe/PayPal live webhook registration, signed delivery, duplicate replay, and controlled paid acceptance order.
- Live tax-provider quote validation.
- Redis interruption/reconnect with a controlled verified order.
- Physical Letter/A4 and 4×6 printing through the private bridge.
- Chef Fatu's signed go-live authorization.

No DNS record, VPS, payment account, production database, Redis instance, or printer was modified while preparing this release.

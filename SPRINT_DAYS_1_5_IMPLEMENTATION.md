# Sprint Execution — Days 1–5

## Day 1 — Repository and environment baseline

- npm workspace structure created for `apps/storefront`, `apps/api`, and `packages/domain`.
- Shared locked business rules centralized in `@fatu/domain`.
- Staging environment, Docker Compose, health checks and placeholder preflight added.

## Day 2 — Catalog and storefront

- Canonical v1.3 catalog sync script added.
- All 16 official menu photos copied into Next.js public assets.
- Product cards include tier, size, price, protein, availability, ingredients, allergens and approximate nutrition.
- Cart persists in browser storage and retains server-authoritative pricing inputs only.

## Day 3 — Checkout UX

- Strict minimum progress display added.
- Contiguous-U.S. form restrictions and required allergy field added.
- “Made to Your Satisfaction” guidance added with separation from allergy information.
- Manual-payment selection explains that pending orders hold no inventory or capacity.

## Day 4 — NestJS checkout service

- DTO validation, server-side locked prices, cart rules, address filtering, tax adapter, minimum rule and dispatch scheduling implemented.
- Production fails closed when a live destination-tax endpoint is absent.
- Sunday noon America/Chicago cutoff and holiday blackout support implemented.

## Day 5 — Manual payments and staging integration

- Idempotent manual-payment intent persistence added.
- Verified Zelle and Cash App destinations included.
- Pending records explicitly keep inventory, capacity and kitchen queue flags false.
- Docker/staging checklist and smoke-test matrix completed.

## Deferred to Days 6–14

Live Stripe/PayPal payment capture and webhooks, account/reorder screens, kitchen dashboard UI, BullMQ production/print workers, final tax-provider adapter credentials, carrier label API, full browser E2E suite, staff UAT, production cutover and monitoring.

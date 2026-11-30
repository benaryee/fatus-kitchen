# v1.7.1 Reorder & Owner Feedback Release Verification

Verified in the build workspace:

- `npm test`: **48/48 passed**.
- `npm run typecheck`: passed for shared domain, NestJS API, BullMQ worker, and Next.js storefront.
- `npm run build`: passed; NestJS/worker compiled and Next.js produced optimized routes for menu, checkout, orders, kitchen dashboard, and owner review.
- Completed-order eligibility is enforced in the API for registered and guest reorders.
- Latest completed order lookup, current active variant pricing, Potato Greens availability, half-tray validation, and checkout revalidation notices are present.
- Kitchen completion updates the canonical order status required for reorder eligibility.
- Owner feedback submission is preview-only, migration-backed, visible to preview staff, and rejects production use.
- Catalog synchronization: 16 official menu images synchronized; locked 16-product / 64-variant assertions passed.
- Existing prices, $160 inclusive minimum, $50 shipping, Tuesday dispatch/Sunday noon Central cutoff, manual payment identifiers, and no-reservation rules remain unchanged.
- The preview deployment is self-contained: PostgreSQL 16, Redis 7, core migration plus `002–009`, API, worker, storefront, Caddy/HTTPS, Basic Auth, and a tunnel-only local ingress are included.

Not executable in this artifact workspace because a real public VPS, live DNS, gateway accounts, and a physical printer were not available:

- clean-database execution of core migration plus `002–009`;
- live guest/account authentication and browser E2E against a deployed preview database;
- live Redis outage/replay and BullMQ recovery;
- GoDaddy propagation, public ingress ownership, ACME certificate issuance, and TLS validation;
- physical Letter/A4 and 4×6 printer output.

Those remain deployment acceptance gates. No GoDaddy record, cloud account, gateway, or live data was changed while producing this release.

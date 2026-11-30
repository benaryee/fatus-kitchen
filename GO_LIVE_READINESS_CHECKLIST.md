# Go-Live Readiness Checklist

## Catalog locked

- [x] 16 products are active.
- [x] 64 product variants are active at the locked prices.
- [x] Publication approval gates are removed.
- [x] Official menu PDF photos are cropped and mapped to every product slug.
- [x] Potato Greens remains active/visible with a staff availability gate before cart/payment.
- [x] Seafood naming variants are live by owner override and remain admin-editable.
- [x] All 16 dishes include public-reference protein pairings, flavor profiles and ranged nutrition guidance with the required estimate disclaimer.

## Checkout and fulfillment locked

- [x] $160 qualifying total includes merchandise after discounts, shipping, tax, tip, and gift-card purchase.
- [x] Discounts cannot leave the qualifying total below $160.
- [x] Two-half-tray-unit minimum is enforced.
- [x] Full Tray maps to the verified 120-fluid-ounce pan.
- [x] Half Tray is proportionally configured at 60 fluid ounces; exact physical half-pan measurement is a non-blocking admin refinement.
- [x] Tuesday UPS shipment, $50 baseline, Sunday 12:00 PM America/Chicago cutoff, and optional holiday toggle are configured.
- [x] Required allergy input and optional customer/shipping/holiday notes print on kitchen tickets.
- [x] “Made to Your Satisfaction” comments persist separately from allergies, enter the kitchen queue, and print with a kitchen-review marker.

## Payments and kitchen automation locked

- [x] Card/wallet standard orders require 100%; qualifying catering orders may collect 50%.
- [x] Zelle phone/email and Cash App cashtag are active.
- [x] Pending/underpaid manual orders reserve no inventory or capacity and do not print.
- [x] Expiration, underpayment, and overpayment staff workflows are configured.
- [x] Kitchen ticket includes prominent allergy warning, notes, options, and lot fields.

## Days 1–5 implementation delivered

- [x] Next.js catalog and checkout routes are implemented with all 16 menu images.
- [x] NestJS server-side quote validation is implemented from shared locked rules.
- [x] Manual-payment pending intents are idempotent and explicitly non-reserving/non-queueable.
- [x] PostgreSQL and Redis staging services, environment template, and startup checklist are packaged.
- [x] Twenty-five rule, asset, copy, configuration, and persistence-default tests pass.

## Days 6–10 implementation delivered

- [x] Stripe and PayPal webhook handlers verify authenticity before promotion.
- [x] Verified-only inventory/capacity reservations and transactional outbox are implemented.
- [x] Zelle/Cash App staff verification keeps pending/underpaid orders unreserved.
- [x] BullMQ kitchen and print workers are idempotent and retryable.
- [x] Letter/A4 tickets, 4×6 labels, and packing slips retain allergy alerts and kitchen comments.
- [x] Kitchen dashboard API/UI, guest lookup, registered history, and reorder-at-current-prices are packaged.
- [x] Thirty-five automated checks pass.

## Required launch execution

- [ ] Production domain, hosting, database, Redis, object storage, email, payment, and UPS credentials are loaded in the secret manager.
- [ ] Migrations `002` through `007` pass on a clean production-like database; migration `004` reports exactly 64 active variants.
- [ ] Dependency installation, automated tests, typecheck, and production builds pass in the release pipeline.
- [ ] Live destination-tax adapter is configured and fails closed when unavailable.
- [ ] Verified manual payments promote orders through an audited staff action before any reservation or queue publication.
- [ ] Owner and customer email tests pass for new orders and Received / Ready / Shipped milestones. No physical printer is required.
- [ ] Live webhook endpoints, signatures, idempotency, retries, and alerting pass.
- [ ] One controlled live payment and refund test passes for each enabled gateway.
- [ ] Zelle/Cash App staff verification and mismatch drills pass.
- [ ] Backup restore, queue replay, and rollback drills pass.
- [ ] Chef Fatu and operations complete Day 12 UAT and issue Day 14 go-live authorization.

## Non-blocking post-launch refinements

- [ ] Record serving counts and measured net filled weights.
- [ ] Replace proportional Half Tray dimensions if the physical half-pan differs.
- [ ] Continuously replace public-detail baselines with exact kitchen recipes, supplier labels, and cross-contact statements.
- [ ] Replace public-reference nutrition ranges with recipe-calculated or laboratory-validated values only if Fatu's Kitchen later chooses to publish formal Nutrition Facts information.
- [ ] Upload owner-supplied official Zelle and Cash App QR images.
- [ ] Configure optional multi-box thresholds when packaging data is available.

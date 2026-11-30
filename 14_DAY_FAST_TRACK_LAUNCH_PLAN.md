# Fatu's Kitchen 14-Day Fast-Track Launch Plan

## Operating rules

- One release owner, one daily 20-minute decision meeting, and a hard feature freeze after Day 10.
- Catalog scope is locked at 16 products and 64 active variants. New requests after Day 10 move to the post-launch backlog unless they prevent payment, fulfillment, food safety, or legal operation.
- Staging must remain production-like: PostgreSQL, Redis/BullMQ, object storage, printer path, email/SMS providers, and live-like secrets management.
- Every day ends with a deployable main branch, automated tests, and a written pass/fail exit decision.

| Day | Build and launch work | Required exit result |
|---|---|---|
| 1 | **Delivered in v1.4:** workspace, shared domain rules, environment template, health endpoint, and staging services. | 25 automated checks pass; release inputs are packaged. |
| 2 | **Delivered in v1.4:** seed 16 products/64 variants and sync all official images, descriptions, disclosures, nutrition guidance, and locked tray pricing into the storefront. | Exactly 16 images and 64 active variants resolve by slug. |
| 3 | **Delivered in v1.4:** responsive catalog/cart/checkout UI with the minimum progress display, required allergies, comments, and address fields. | Locked price, half-tray, Potato Greens, image, disclosure, and copy checks pass. |
| 4 | **Delivered in v1.4:** NestJS quote service with server pricing, address eligibility, destination-tax adapter, $160 rule, and Tuesday dispatch scheduling. | API/domain tests reject invalid carts and excluded destinations. |
| 5 | **Delivered in v1.4:** idempotent Zelle/Cash App pending intents, no-reservation database constraints, Docker staging files, and startup runbook. | Pending manual orders cannot reserve inventory/capacity or enter the kitchen queue. |
| 6 | **Delivered in v1.5:** signed Stripe/PayPal webhook handlers and fail-closed payment promotion. | Duplicate and insufficient events cannot create reservations. |
| 7 | **Delivered in v1.5:** audited Zelle/Cash App verification and verified-only reservation/outbox rules. | Pending and underpaid orders remain outside production. |
| 8 | **Delivered in v1.5:** BullMQ kitchen/print workers and four print payloads. | Paid orders create idempotent jobs with prominent allergies and customer comments. |
| 9 | **Delivered in v1.5:** kitchen dashboard API/UI, manual review, status audit, and print retry. | Operations can manage paid work without exposing pending payment as confirmed. |
| 10 | **Delivered in v1.5:** guest/account history, reorder-at-current-prices, throttling, CI, and staging commands. | 35 automated checks pass; connected build remains the exit gate. |
| 11 | Full integration run in staging with representative catalog and payment data; printer, email, queue retry/dead-letter, refund, and restore drills. | No Severity 1 or 2 defects; queue replay is idempotent; restore meets the agreed recovery objective. |
| 12 | Owner/staff acceptance: storefront, manual payments, cancellations, kitchen workflow, labels, address exceptions, holiday toggle, and rush/delay handling. Run load and mobile-browser tests. | Chef Fatu and operations sign the acceptance sheet; only launch-approved low-risk defects remain. |
| 13 | Production deploy without DNS cutover; load live secrets; register payment webhooks; lower DNS TTL; warm caches; verify SSL, monitoring, alerts, backups, and staff access. | Production is dark-launched and passes internal smoke tests; rollback command and incident contacts are ready. |
| 14 | Chef's final authorization; DNS cutover; SSL and live-mode payment verification; place one controlled real order; verify queue, ticket, label, email, refund path, and dashboard; announce launch. | Go-live accepted, 4-hour launch watch active, daily monitoring owner assigned, and rollback window preserved. |

## Launch-critical acceptance thresholds

- Zero open critical or high-severity defects affecting checkout, payments, customer data, traceability, or printing.
- Payment webhook success at least 99% in launch tests; duplicates produce no duplicate orders or print jobs.
- Queue backlog returns to zero after burst test; failed jobs are visible and replayable.
- Every paid order receives one green Payment Confirmed state and one kitchen queue event.
- Manual pending/underpaid orders reserve no inventory or capacity and never print production tickets.
- All 64 variants are visible, but Potato Greens add-to-cart remains blocked until staff enables availability for the ordering window.
- Approximate nutrition always appears as a range with the required non-laboratory disclaimer; it never replaces ingredient or allergen information.
- Customer kitchen comments persist end-to-end and remain separate from the required allergy field.

## Contingency rule

If a launch-critical gate fails on Day 14, keep the production deployment intact but do not cut over DNS (or restore the previous DNS target). Fix only the blocking path, rerun the smoke suite, and require Chef Fatu's renewed authorization.

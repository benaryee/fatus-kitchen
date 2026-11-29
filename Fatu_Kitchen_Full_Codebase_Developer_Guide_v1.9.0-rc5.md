# Fatu's Kitchen Full Codebase Developer Guide

**Release:** `v1.9.0-rc5`  
**Audience:** Bernard (`benaryee/fatus-kitchen`) and future authorized developers  
**Prepared:** November 29, 2026  
**Release commit:** `5c505eff48e0d23e24034f73aee9ac2bd4e6eb57`  
**Release tag:** `v1.9.0-rc5`  
**Unified ZIP SHA-256:** `f5a1ba9e47138c6feebf99e56d2967cd3528098d8efdc93e7abc26c681581be9`

> This is the authoritative developer orientation for the consolidated pre-sandbox candidate. It documents the code as delivered. Physical printing is retired; any older printer language in preserved historical runbooks is superseded by this guide, `RELEASE_NOTES_v1.9.0-rc5.md`, and `README_BERNARD_NEXT_STEPS.md`.

---

## 1. Purpose and handoff boundary

The repository contains a custom, owner-controlled ordering platform for Fatu's Kitchen. It has no Shopify dependency. The release includes the storefront, API, shared business rules, PostgreSQL migrations, Redis/BullMQ worker, email-driven fulfillment, deployment definitions, tests, catalog content, official menu assets, and operating runbooks.

Bernard may develop and test in the isolated preview environment. Production credentials, GoDaddy access, live payment/tax accounts, production SSH keys, and final go-live authorization remain under owner control.

### Delivery status

| Area | Status |
|---|---|
| Architecture and repository | Complete |
| Catalog and pricing rules | Complete |
| Storefront and checkout | Functionally complete; sandbox UAT remains |
| API and backend services | Functionally complete; external-provider acceptance remains |
| Zelle/Cash App workflow | Complete; staff sandbox validation remains |
| Kitchen and email fulfillment | Complete; SMTP/inbound adapter validation remains |
| Food-safety traceability | Complete; operational data-entry UAT remains |
| Automated verification | 102 tests passing; all package typechecks/builds green |
| Production activation | Pending VPS, live secrets, DNS/TLS, monitoring, backup, and owner sign-off |

---

## 2. Locked business rules

These rules are contractual product behavior. Change them only with written owner approval and a migration/test/release note where applicable.

### Catalog

- 16 Liberian dishes: Palm Butter, Chicken Gravy, Cabbage Stew, Kidney Beans, Potato Greens, Beans Torboghee, Okra Sauce, Goat Pepper Soup, Collard Greens, Palava Sauce, Kittley Torborgee, Fried Rice, Pepper Crab, Egusi Soup, Cassava Leaf, and Hen Stew.
- 64 active variants: 16 dishes x Mixed Meat/Seafood x Full/Half.
- Mixed Meat Full: `$230.00`; Mixed Meat Half: `$120.00`.
- Seafood Full: `$280.00`; Seafood Half: `$150.00`.
- Any cart containing a half tray must contain at least two half-tray units. Two of the same item are allowed.
- Potato Greens is visible but cannot be ordered unless the live availability switch is enabled.
- Full tray: verified 120 fl oz pan, bottom 10.5 x 8.13 inches, depth 2.56 inches.
- Half tray: configured as a proportional 60 fl oz container; measured dimensions may be refined later without unpublishing products.

### Checkout and shipping

- Strict qualifying minimum: `$160.00`.
- Qualifying total includes merchandise after discounts, destination tax, the `$50.00` flat shipping charge, and optional tip.
- Discounts may not produce a qualifying total below `$160.00`.
- Frozen shipments leave by UPS on Tuesdays.
- Weekly cutoff: Sunday at 12:00 PM in `America/Chicago`.
- Holiday blackout dates are administrator-controlled.
- Destinations are restricted to the contiguous United States. Alaska, Hawaii, U.S. territories, APO/FPO/DPO, and PO boxes are rejected.
- Production destination tax is fail-closed: a live provider is required. Preview may use the configured estimate.

### Payments and capacity

- Zelle and Cash App are the primary enabled payment methods.
- Zelle: `+1 (346) 625-7988` or `fatuskitchen1@gmail.com`.
- Cash App: `$fatuskitchen`.
- Standard orders require full payment.
- Catering may use a 50% deposit when the full qualifying order is at least `$160.00`; the deposit itself may be below `$160.00`.
- Pending, underpaid, expired, or unverified manual payments reserve no inventory/capacity and do not enter the kitchen queue.
- Exact payment verifies the installment. Overpayment requires a staff-selected refund or credit disposition. Underpayment remains on hold.
- Card/Apple Pay/Google Pay and PayPal hooks are optional and remain disabled until live merchant credentials are supplied.

### Customer safety and fulfillment

- Allergy Information is mandatory for every order and stored in the immutable order snapshot.
- Allergy warnings always appear before optional "Made to Your Satisfaction" comments in owner/kitchen output.
- Order stages: Confirmed -> Preparing -> Ready -> Shipped/Dispatched -> Completed, with controlled On Hold transitions.
- Customer self-cancellation within 30 minutes produces an automatic full-refund workflow.
- Between 30 minutes and 24 hours, cancellation is staff-assisted.
- After 24 hours, an authorized exception is required.
- Physical printing is retired. `PRINT_DISPATCH_ENABLED` must remain `false`.

---

## 3. System architecture

```mermaid
flowchart TD
  Browser[Next.js storefront] --> API[NestJS API]
  API --> PG[(PostgreSQL)]
  API --> Redis[(Redis DB 0 or 1)]
  PG --> Outbox[Transactional outbox]
  Outbox --> Worker[BullMQ/email worker]
  Worker --> Owner[Owner email]
  Worker --> Customer[Customer status email]
  Caddy[Caddy TLS] --> Browser
  Caddy --> API
```

### Runtime components

| Component | Technology | Responsibility |
|---|---|---|
| Storefront | Next.js 16, React 19, TypeScript | Catalog, cart, checkout, customer access, owner review, kitchen dashboard, fulfillment action page |
| API | NestJS 11, TypeScript | Validation, orders, payments, auth, catalog, kitchen, fulfillment, preview, health |
| Domain | Framework-independent TypeScript package | Locked pricing, cart, destination, shipping, payment, lifecycle, signed-action rules |
| Worker | Node/TypeScript, BullMQ, Nodemailer | Outbox polling, kitchen queue, expirations, owner notification, customer status email |
| Database | PostgreSQL 16 | Canonical orders, payments, snapshots, traceability, outbox, audit data |
| Queue | Redis 7 / BullMQ | Verified-order kitchen preparation jobs; DB 0 production, DB 1 preview |
| Edge | Caddy | Automatic TLS, routing, apex/www handling, preview Basic Auth where configured |

### Environment isolation

| Concern | Preview | Production |
|---|---|---|
| Database | `fatu_kitchen_preview` | `fatu_kitchen_production` |
| Redis | DB `1` | DB `0` |
| Queue | `fatu-preview-kitchen-prep` | `fatu-production-kitchen-prep` |
| Payments | Sandbox/synthetic | Live/manual verification |
| Email | Preview outbox or sandbox SMTP | SMTP + authenticated inbound adapter |
| Printing | Permanently disabled | Permanently disabled |
| Domain | `preview.fatukitchens.com` | `fatukitchens.com`, `www.fatukitchens.com` |

---

## 4. Repository map

```text
apps/
  api/          NestJS application, controllers, services, guards, DTOs
  storefront/   Next.js App Router storefront and operations UI
  worker/       BullMQ/outbox/email processing
packages/
  domain/       Shared authoritative rules and lifecycle primitives
sql/            Ordered PostgreSQL migrations 001-011
config/         Catalog, UX copy, payment, allergen and nutrition configuration
assets/         Official menu PDF and extracted product images
deploy/         Caddy/Nginx reverse-proxy configuration
scripts/        Migration, verification, backup and cutover automation
tests/          Cross-package release, business-rule and integration-style tests
.github/        CI workflow
docker-compose.* Environment-specific service orchestration
*.md            Release notes, runbooks, acceptance and owner handoff material
```

### Key entry points

- Root commands: `package.json`.
- API bootstrap: `apps/api/src/main.ts`.
- API module registry: `apps/api/src/app.module.ts`.
- Storefront routes: `apps/storefront/src/app/`.
- Worker runtime: `apps/worker/src/main.ts`.
- Domain exports: `packages/domain/src/index.ts`.
- Catalog seed: `config/catalog.seed.json`.
- Production stack: `docker-compose.production.yml`.
- Preview stack: `docker-compose.preview.yml`.
- Production validator: `scripts/validate-production-env.sh`.
- Additive migrations: `scripts/run-additive-migrations.sh`.

---

## 5. Shared domain package

The `@fatu/domain` package is the single source of truth for rules that must agree between API, worker, UI, and tests.

### `rules.ts`

- `GLOBAL_MINIMUM_CENTS = 16000`
- `TUESDAY_UPS_FLAT_RATE_CENTS = 5000`
- Locked price map for all four tier/size combinations.
- Allowed protein sets per tier.
- Contiguous-U.S. address validation, including military and PO-box rejection.
- Half-tray unit minimum.
- Potato Greens availability guard.
- Quote calculation and amount-remaining calculation.

### `shipping.ts`

- Converts the current instant into `America/Chicago` local date/time.
- Selects the next Tuesday dispatch.
- Applies the Sunday 12:00 PM cutoff.
- Skips configured Tuesday holiday blackout dates.

### `payments.ts`

- Computes full-upfront or catering 50% amount required to confirm.
- Classifies exact, under-, and overpayment reconciliation.
- Allows inventory/capacity reservation only when state is `VERIFIED`.
- Parses safe USD decimal values into integer cents.

### `lifecycle.ts`

- Defines valid kitchen transitions.
- Maps cancellation timing to automatic, assisted, or exception-required disposition.

### `fulfillment-email.ts`

- Creates and verifies HMAC-SHA256 signed fulfillment action tokens.
- Tokens carry order ID, order number, milestone, and expiry.
- Secret must contain at least 32 characters.

---

## 6. Storefront application

### Routes

| Route | Purpose |
|---|---|
| `/` | Catalog, 16 dishes, 64 variants, nutrition/allergen content, cart |
| `/checkout` | Address, allergy, comments, quote, Zelle/Cash App checkout |
| `/orders` | Guest lookup, customer account/history, cancellation and reorder |
| `/kitchen` | Staff payment reconciliation, kitchen stages, batches and milestone actions |
| `/owner-review?release=v1.8.0` | Structured keep/change/add owner feedback workflow |
| `/fulfillment-action?token=...` | Signed owner one-click Received/Ready/Shipped action |

### Main components

| Component | Role |
|---|---|
| `CartProvider` | Client cart state and persistence |
| `CatalogClient` | Catalog orchestration and availability-aware UI |
| `DishCard` | Dish presentation and tier/size/protein selection |
| `MinimumProgress` | Persistent `$160` qualification progress |
| `CheckoutForm` | Server-backed quote, address validation, allergy/comments and payment selection |
| `CustomerAccount` | Registration/login access |
| `GuestOrders` | Proof-based guest lookup/reorder |
| `RegisteredOrders` | History and reorder-last-completed action |
| `CurrentOrderStatus` | Status, payment/installment and cancellation display |
| `KitchenDashboard` | Manual verification, kitchen stages, traceability and fulfillment milestones |
| `FulfillmentAction` | Signed email action confirmation |
| `OwnerFeedbackForm` | Owner review submission |

### UX rules

- Unconfigured gateway buttons are hidden/disabled; Zelle is the default manual choice and Cash App is adjacent.
- Allergy Information is required and visually precedes optional kitchen comments.
- A quote is authoritative only after server validation.
- Reorder rebuilds a new cart at current prices and re-runs all live rules.
- Preview banners identify sandbox behavior and prevent confusion with production.
- No physical printer state, errors, retry controls, or hardware setup appears in active UI.

---

## 7. API modules and route contracts

All request bodies are validated with `class-validator`. Global throttling is 100 requests/minute, with tighter per-route limits. Correlation middleware returns/propagates `x-correlation-id`.

### Public, customer, and checkout routes

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/health` | Public | PostgreSQL + Redis health check |
| `GET` | `/api/catalog` | Public | Live products, variants and availability |
| `POST` | `/api/checkout/quote` | Public | Server-authoritative cart/tax/shipping/minimum quote |
| `POST` | `/api/orders` | Public/auth optional | Idempotent canonical order placement |
| `POST` | `/api/manual-payments/pending` | Public | Legacy/checkout pending manual intent path |
| `POST` | `/api/orders/:id/manual-payment-intent` | Order token/JWT | Zelle or Cash App intent for current installment |
| `POST` | `/api/orders/:id/payment-session` | Order token/JWT | Optional Stripe/PayPal session, only if enabled |
| `POST` | `/api/orders/guest/lookup` | Public, throttled | Guest proof using order number/email/postal code |
| `POST` | `/api/orders/guest/reorder` | Public, throttled | Guest reorder after proof and live revalidation |
| `GET` | `/api/orders/:id/status` | Order token/JWT | Canonical order/payment/fulfillment status |
| `GET` | `/api/orders/history` | Customer JWT | Registered customer history |
| `POST` | `/api/orders/history/reorder-last` | Customer JWT | Reorder latest completed/executed order |
| `POST` | `/api/orders/:id/reorder` | Customer JWT | Reorder selected eligible order |
| `POST` | `/api/orders/:id/cancel` | Order token/JWT | Timed cancellation/refund workflow |

### Authentication routes

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/auth/register` | Create customer account; email verification required |
| `POST` | `/api/auth/verify-email` | Activate account using verification token |
| `POST` | `/api/auth/resend-verification` | Reissue verification delivery |
| `POST` | `/api/auth/login` | Authenticate and return customer JWT |

### Staff routes

Staff routes use `x-staff-api-key`/the configured staff guard unless explicitly stated otherwise.

| Method | Path | Purpose |
|---|---|---|
| `PATCH` | `/api/staff/catalog/potato-greens-availability` | Enable/disable live Potato Greens ordering |
| `GET` | `/api/staff/manual-payments` | List pending/exception manual intents |
| `POST` | `/api/staff/manual-payments/:id/verify` | Record received amount and exact/under/over decision |
| `GET` | `/api/staff/cancellations` | List staff-assisted cancellation requests |
| `POST` | `/api/staff/cancellations/:id/approve` | Approve assisted cancellation/refund |
| `POST` | `/api/staff/cancellations/refunds/:id/complete-manual` | Record manual refund completion/reference |
| `GET` | `/api/staff/kitchen/queue` | List kitchen queue; optional stage filter |
| `GET` | `/api/staff/kitchen/batches` | List production batches |
| `GET` | `/api/staff/kitchen/queue/:id/traceability` | Order traceability projection |
| `PATCH` | `/api/staff/kitchen/queue/:id/status` | Controlled kitchen state transition |
| `PATCH` | `/api/staff/kitchen/queue/:id/flags` | Rush/capacity/priority flags |
| `POST` | `/api/staff/kitchen/batches` | Create lot/batch |
| `POST` | `/api/staff/kitchen/batches/:id/temperature-logs` | Record cold-chain event |
| `POST` | `/api/staff/kitchen/batches/:id/allocations` | Allocate batch/package to order item |
| `PATCH` | `/api/staff/kitchen/batches/:id/release` | Release batch with prep/freeze/use-by data |
| `POST` | `/api/staff/fulfillment/orders/:orderId/milestones` | Received/Ready/Shipped action with optional tracking |

### Webhooks and signed actions

| Method | Path | Security | Purpose |
|---|---|---|---|
| `POST` | `/api/webhooks/stripe` | Stripe signature; disabled by default | Optional verified payment promotion |
| `POST` | `/api/webhooks/paypal` | PayPal verification API; disabled by default | Optional verified capture promotion |
| `POST` | `/api/webhooks/inbound-email` | HMAC, timestamp, sender and replay checks | Owner reply commands |
| `GET` | `/api/fulfillment/actions/:token` | Signed expiring token | Preview requested milestone |
| `POST` | `/api/fulfillment/actions/:token` | Signed expiring token | Apply milestone; tracking required for shipped when supplied by flow |

### Preview-only routes

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/preview/orders` | Isolated synthetic preview order |
| `POST` | `/api/preview/feedback` | Owner feedback submission |
| `GET` | `/api/preview/feedback` | Staff feedback list |
| `PATCH` | `/api/preview/feedback/:id` | Staff workflow status update |

### Canonical checkout request outline

```json
{
  "lines": [{
    "productSlug": "cassava-leaf",
    "tier": "MIXED_MEAT",
    "traySize": "FULL",
    "quantity": 1,
    "selectedProteins": ["CHICKEN"]
  }],
  "address": {
    "line1": "123 Example St",
    "city": "Katy",
    "state": "TX",
    "postalCode": "77449",
    "country": "US"
  },
  "discountCents": 0,
  "tipCents": 0,
  "customerPreferences": {
    "allergyInput": "No known allergies",
    "specialInstructions": "Medium heat; sauce on the side"
  },
  "orderType": "STANDARD",
  "paymentMethod": "ZELLE"
}
```

Order placement additionally requires `customer`, accepts `paymentPlan`, and requires `x-idempotency-key`.

---

## 8. Order, payment, and fulfillment flows

### Order placement

1. Validate DTO shape, address, quantities, proteins, allergy input, catalog status and Potato Greens availability.
2. Load current variant pricing; ignore client-supplied prices.
3. Obtain destination tax. Production fails closed if tax cannot be quoted.
4. Calculate merchandise, discounts, tax, `$50` shipping, tip, qualifying total and amount due.
5. Enforce `$160` minimum and half-tray rule.
6. Insert customer/order/address/items/selections/preferences/schedule atomically.
7. Store idempotency result and immutable cart snapshot.
8. Create payment schedule/installment.
9. Insert one `ORDER_PLACED_NOTIFICATION` outbox event.
10. Return order number, access token, totals, schedule and payment requirements.

### Manual payment reconciliation

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> Underpaid: received < due
  Pending --> Verified: exact payment
  Pending --> Review: overpayment
  Underpaid --> Verified: remaining funds verified
  Pending --> Expired: expiry reached
  Verified --> KitchenQueue: reservation and outbox promotion
```

- Staff records amount received and provider transaction reference.
- Underpayment is held without reservation.
- Overpayment requires explicit refund or credit disposition.
- Verification promotion is transactional and idempotent.
- Only verified state creates fulfillment reservations and `ORDER_PAYMENT_VERIFIED` outbox work.

### Catering deposit

- Full order total must qualify at or above `$160`.
- `CATERING_50_50` requires `ceil(qualifying total / 2)` for the deposit.
- Payment schedule tracks required-to-confirm and balance remaining.
- Balance is a separate installment and uses the same verification controls.

### Email-driven fulfillment

1. Worker claims the single canonical owner-notification outbox event.
2. It renders text and HTML containing order/customer/address/items/totals/payment/allergy/comments.
3. In SMTP mode, it sends to `ORDER_NOTIFICATION_EMAIL`; in preview mode, rendered content is stored in the outbox payload.
4. Email includes signed 14-day actions for Received, Ready, and Shipped.
5. Owner can use the link, staff dashboard, or authenticated reply command.
6. The fulfillment service applies the canonical state transition and writes history/audit data.
7. A customer-status outbox event sends the corresponding email.

Owner reply commands:

```text
FATU <order-number> RECEIVED
FATU <order-number> READY
FATU <order-number> SHIPPED <tracking-number>
```

Inbound requests require the owner sender address, `x-inbound-timestamp`, `x-inbound-signature`, a five-minute freshness window, and an unreplayed message ID.

---

## 9. PostgreSQL schema and migrations

Migrations are additive and must run in numeric order. Do not edit a migration that has been applied; add a new migration.

| Migration | Responsibility |
|---|---|
| `001_core_schema.sql` | Users, customers, orders, items, payments, schedules, batches, audit/outbox foundations |
| `002_menu_catalog_and_manual_payments.sql` | Products, variants, checkout/shipping/manual-method configuration |
| `003_catalog_ops_rules_v1_1.sql` | Proteins, trays, recipe baselines, customer inputs, manual policies, ticket config |
| `004_go_live_catalog_activation_v1_2.sql` | Activates/asserts exactly 64 variants; final pricing/assets/cutoff |
| `005_culinary_nutrition_and_customer_preferences_v1_3.sql` | Culinary/nutrition baselines and preference review fields |
| `006_checkout_manual_payment_intents_v1_4.sql` | Idempotent manual intents and no-reservation constraints |
| `007_verified_payments_kitchen_and_order_access_v1_5.sql` | Operational state, snapshots, webhook ledger, promotion, reservations, queue, access tokens |
| `008_launch_preview_and_print_compatibility_v1_6.sql` | Preview markers and historical print-schema compatibility |
| `009_reorder_and_owner_feedback_v1_7.sql` | Owner feedback and reorder support |
| `010_backend_api_completion_v1_9.sql` | Live availability, placement idempotency, sessions, cancellations, email verification |
| `011_payments_refunds_print_idempotency_v1_9.sql` | Installment/refund/idempotency additions; legacy print table retained only for history |

### Entity groups

| Group | Principal tables |
|---|---|
| Identity | `users`, `customers`, `customer_email_verification_tokens` |
| Orders | `orders`, `order_addresses`, `order_items`, `order_item_selections`, `order_customer_inputs`, `order_cart_snapshots`, `order_status_history` |
| Catalog | `catalog_products`, `catalog_product_variants`, `catalog_live_availability`, `catalog_checkout_rules`, `catalog_protein_options`, `catalog_tray_specifications`, baseline tables |
| Payments | `payment_schedules`, `payment_installments`, `payments`, `manual_payment_intents`, `manual_payment_reconciliations`, `manual_payment_verification_audit`, `payment_webhook_events`, `verified_payment_promotions`, `payment_refunds` |
| Fulfillment | `fulfillment_schedules`, `fulfillment_reservations`, `order_operational_state`, `kitchen_queue_records`, `kitchen_status_history` |
| Traceability | `production_batches`, `batch_temperature_logs`, `order_item_batch_allocations`, `order_item_allergy_declarations` |
| Reliability | `transactional_outbox`, `outbox_events`, `webhook_events`, `order_placement_requests`, `payment_session_records`, `guest_order_access_tokens` |
| Preview | `owner_preview_feedback` |

Legacy print enums/tables remain in historical migrations to preserve compatibility. Active application code does not enqueue or dispatch physical print work.

---

## 10. Worker and reliability model

### Worker loops

- Every 2 seconds: claim `ORDER_PAYMENT_VERIFIED` outbox rows and enqueue idempotent kitchen jobs.
- Every 5 seconds: send owner order notifications and customer milestone emails.
- Every 60 seconds: expire overdue pending/underpaid manual intents and cancel eligible unpaid orders.

### Idempotency

- Order creation: client `x-idempotency-key` + `order_placement_requests`.
- Payment sessions/manual intents: idempotency key scoped to order/installment.
- Gateway events: unique provider event ledger.
- Verification promotion: unique installment promotion.
- Kitchen queue: deterministic job ID `order-<order-id>` and unique order queue record.
- Owner notification: one transactional outbox event and deterministic message ID.
- Customer milestone emails: outbox event identity.
- Inbound email: message ID replay protection plus HMAC/timestamp validation.

### Failure behavior

- Failed email remains unpublished and is retried after delay.
- Failed queue publication records `last_error` and a later availability time.
- A process crash cannot lose canonical work because the database outbox is authoritative.
- Pending payment never reserves kitchen capacity.

---

## 11. Environment variables

Never commit populated `.env` files. Templates may be committed; secrets must be delivered out-of-band.

### Core runtime

| Variable | Purpose |
|---|---|
| `APP_ENVIRONMENT` | `development`, `preview`, or `production` |
| `PAYMENT_MODE` | `sandbox` or `live`; production requires live |
| `DATABASE_URL` | Environment-specific PostgreSQL connection |
| `REDIS_URL` | Environment-specific Redis connection/database |
| `PUBLIC_BASE_URL` | Canonical URL for links and signed actions |
| `ALLOWED_ORIGINS` | Exact CORS origins |
| `COOKIE_DOMAIN` | Host-scoped cookie domain |
| `KITCHEN_QUEUE_NAME` | Isolated BullMQ queue name |
| `QUEUE_CONCURRENCY` | Worker concurrency |

### Security

| Variable | Requirement |
|---|---|
| `STAFF_API_KEY` | Long owner-controlled staff API secret |
| `CUSTOMER_JWT_SECRET` | Minimum 32 random bytes recommended |
| `GUEST_ACCESS_TOKEN_SECRET` | Minimum 32 random bytes recommended |
| `FULFILLMENT_ACTION_SECRET` | Minimum 32 characters; signs owner actions |
| `INBOUND_MAIL_WEBHOOK_SECRET` | Required in production; authenticates inbound adapter |
| `SESSION_SECRET` | Session security |

### Email

| Variable | Purpose |
|---|---|
| `ORDER_NOTIFICATION_MODE` | `preview` or `smtp` |
| `ORDER_NOTIFICATION_EMAIL` | Defaults to `fatuskitchen1@gmail.com` |
| `SMTP_URL` | Optional full connection URL |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | Structured SMTP connection |
| `SMTP_USER`, `SMTP_PASSWORD` | SMTP credentials |
| `SMTP_FROM` | Sender identity |
| `STAFF_DASHBOARD_URL` | Direct link embedded in owner email |

### Business controls

- `POTATO_GREENS_AVAILABLE`
- `HOLIDAY_BLACKOUT_DATES`
- `ZELLE_PHONE`, `ZELLE_EMAIL`, `CASH_APP_TAG`
- `TAX_QUOTE_API_URL`, `TAX_QUOTE_API_KEY`
- `ALLOW_STAGING_TAX_ESTIMATES`, `STAGING_TAX_RATE_BPS`
- `STRIPE_ENABLED=false`, `PAYPAL_ENABLED=false` until credentials/acceptance exist.
- `PRINT_DISPATCH_ENABLED=false` permanently; the validator rejects `true`.

---

## 12. Sandbox setup for Bernard

### Prerequisites

- Ubuntu host or Linux workstation with Docker Engine + Compose v2.
- Git.
- Node.js 22+ and npm 10+ for host-side verification.
- Access to the private `benaryee/fatus-kitchen` repository.
- An `.env.preview` delivered outside Git.

### Import the unified candidate

```bash
git clone https://github.com/benaryee/fatus-kitchen.git
cd fatus-kitchen
git fetch origin
git switch staging
git pull --ff-only origin staging
git switch -c feature/v1.9.0-rc5-final-candidate

sha256sum ../Fatu_Kitchen_Final_Candidate_v1.9.0-rc5.zip
# Expected: f5a1ba9e47138c6feebf99e56d2967cd3528098d8efdc93e7abc26c681581be9

mkdir -p ../fatu-rc5-import
unzip -q ../Fatu_Kitchen_Final_Candidate_v1.9.0-rc5.zip -d ../fatu-rc5-import
rsync -a --delete --exclude='.git/' --exclude='.env*' ../fatu-rc5-import/ ./

git status --short
git add -A
git diff --cached --check
git commit -m "release: import Fatu Kitchen v1.9.0-rc5 final candidate"
git push -u origin feature/v1.9.0-rc5-final-candidate
```

Do not apply rc2, rc3, or rc4 patches after importing the unified rc5 ZIP.

### Bring up preview

```bash
cp .env.preview.runtime.example .env.preview
# Replace every CHANGE_ME value; never commit this file.

docker compose --env-file .env.preview \
  -f docker-compose.preview.yml \
  -p fatu-preview config >/dev/null

docker compose --env-file .env.preview \
  -f docker-compose.preview.yml \
  -p fatu-preview up -d --build

docker compose --env-file .env.preview \
  -f docker-compose.preview.yml \
  -p fatu-preview ps

docker compose --env-file .env.preview \
  -f docker-compose.preview.yml \
  -p fatu-preview logs --tail=150 api-preview worker-preview storefront-preview
```

The migration service runs migrations `001-011`. Confirm it exits successfully before testing.

### Host-side verification

```bash
npm ci
npm run catalog:sync
npm test
npm run typecheck
npm run build
```

Expected release baseline: 102 tests passing, zero failures; all four package typechecks and production builds green.

---

## 13. Sandbox acceptance checklist

- [ ] Exactly 16 dishes and 64 active variants appear.
- [ ] Locked prices match all four tier/size combinations.
- [ ] One half tray is blocked; two half units pass.
- [ ] `$160` minimum includes tax, `$50` shipping, and tip.
- [ ] Potato Greens toggle blocks/allows ordering correctly.
- [ ] Address validation rejects excluded states, territories, military addresses, and PO boxes.
- [ ] Sunday noon Central cutoff selects the correct Tuesday; holiday blackout skips a week.
- [ ] Allergy Information is required and precedes satisfaction comments everywhere.
- [ ] Zelle/Cash App pending intent reserves nothing.
- [ ] Exact payment verifies; underpayment holds; overpayment requires refund/credit choice; expiry cancels appropriately.
- [ ] Catering deposit and remaining balance are correct.
- [ ] Duplicate order idempotency key returns one canonical order and one owner email event.
- [ ] Owner preview email contains all requested order details.
- [ ] Signed Received, Ready, and Shipped actions update canonical state and send customer email.
- [ ] Inbound reply accepts only valid owner/HMAC/fresh/unreplayed requests.
- [ ] Shipping is blocked until batch release/allocation/use-by traceability is complete.
- [ ] Reorder uses current prices and all live validations.
- [ ] Cancellation behavior matches 30-minute/24-hour rules.
- [ ] No physical printer warning, queue, retry, bridge, or setup requirement appears.
- [ ] `/owner-review?release=v1.8.0` submits and staff can process feedback.

---

## 14. CI, quality, and security

### Root commands

| Command | Effect |
|---|---|
| `npm run catalog:sync` | Synchronizes catalog-derived artifacts |
| `npm test` | Builds domain and runs root/domain/worker tests |
| `npm run typecheck` | Typechecks domain, API, worker, storefront |
| `npm run build` | Production-builds all packages/apps |
| `npm run ci:verify` | Clean install + catalog sync + tests + typechecks + builds |
| `npm run production:validate` | Validates `.env.production` fail-closed |
| `npm run production:audit` | Runs production readiness audit |

### Security controls present

- No live credentials are hardcoded in source.
- DTO allowlists and length/range limits.
- Rate limiting globally and on sensitive routes.
- Staff guard and customer JWT guard.
- Proof-based guest access and signed guest tokens.
- Signature-verified optional gateway webhooks.
- HMAC-signed fulfillment actions.
- HMAC/timestamp/sender/replay validation for inbound email.
- Idempotency ledgers and unique database constraints.
- CORS allowlist and environment validation.
- Production forbids synthetic preview payments and tax estimates.
- Preview and production use separate databases, Redis DBs, queues, domains, and secrets.

### Secret safety

Never commit:

- `.env`, `.env.preview`, `.env.production` or populated variants.
- Private SSH/TLS keys.
- SMTP, tax, gateway, DNS or banking credentials.
- Customer exports, production backups, or payment evidence.

---

## 15. Deployment and operations

### Production service set

- `postgres-production`
- `redis-production`
- `migrate-production`
- `api-production`
- `worker-production`
- `storefront-production`
- `caddy-production`

### Activation sequence

1. Provision and harden the Ubuntu VPS.
2. Populate `.env.production` out-of-band.
3. Run `./scripts/validate-production-env.sh .env.production`.
4. Verify release checksum and migration checksums.
5. Start with `./scripts/start-production-vps.sh`.
6. Verify health, database, Redis DB 0, worker, owner/customer email, and backups.
7. Point GoDaddy `@` and `www` A records to the real VPS; do not modify nameservers or email records.
8. Verify Caddy TLS and canonical redirects.
9. Run production acceptance and readiness audit.
10. Run `./scripts/backup-production.sh`, verify `.sha256`, and copy encrypted backup off-host.
11. Obtain Chef Fatu Rimbert's written `GL-20` authorization before opening ordering.

### Monitoring

- HTTPS and `/health` availability.
- Container restarts and resource saturation.
- PostgreSQL connectivity/storage/backup age.
- Redis DB 0 connectivity and BullMQ backlog/failures.
- Unpublished/failed transactional outbox rows.
- Owner/customer email delivery errors.
- Manual payment intents nearing expiry.
- Failed webhook/inbound-mail signature attempts.
- Sunday cutoff behavior and Tuesday shipment queue.

### Emergency pause

Use non-destructive service stops. Never delete volumes or flush Redis.

```bash
docker compose --env-file .env.production \
  -f docker-compose.production.yml \
  -p fatu-production stop storefront-production

docker compose --env-file .env.production \
  -f docker-compose.production.yml \
  -p fatu-production stop worker-production
```

Resume with the appropriate `docker compose ... up -d` command after the incident is understood.

Prohibited: `docker compose down -v`, volume prune, system prune with volumes, Redis `FLUSHDB`/`FLUSHALL`, destructive migration edits, or deletion of payment/audit history.

---

## 16. Development workflow

1. Branch from `staging`: `feature/<short-description>`.
2. Keep business-rule changes separate from UI cleanup.
3. Add or update tests for every rule, state transition, webhook/idempotency path, or migration.
4. Run `npm run ci:verify` before opening a pull request.
5. Include migration impact, environment changes, rollback/pause notes, and screenshots for UI work.
6. Target pull requests to `staging`.
7. Only the owner-authorized maintainer promotes staging to main/production.

### Definition of done

- Acceptance criteria satisfied.
- No locked rule changed without written approval.
- No secret or production data committed.
- Tests/typechecks/builds green.
- Migration is additive and rerunnable where intended.
- Preview acceptance evidence attached.
- Relevant runbook and release notes updated.

---

## 17. Known remaining external work

The codebase is complete enough for sandbox verification, but public launch still depends on external systems and decisions:

- Real owner-controlled VPS IP and SSH access.
- Production PostgreSQL/Redis secrets.
- Live destination-tax provider and credentials.
- SMTP account authorized to send for Fatu's Kitchen.
- Inbound-mail adapter that signs requests using `INBOUND_MAIL_WEBHOOK_SECRET`.
- Optional merchant/card/PayPal credentials only if/when enabled.
- GoDaddy DNS change and Caddy certificate issuance.
- Uptime/log/error monitoring destination.
- Encrypted off-host backup custody.
- Staff acceptance of Zelle/Cash App reconciliation and email milestones.
- Chef Fatu's written go-live approval.

Serving counts, final net weights, measured half-pan dimensions, recipe-specific ingredient refinements, and QR images remain editable post-deployment and do not block publication.

---

## 18. Bernard's immediate next steps

1. Verify the unified ZIP checksum and import only rc5.
2. Push a feature branch against `staging`.
3. Create `.env.preview` with isolated DB/Redis/queue, strong secrets, preview email mode, and printing false.
4. Start preview and confirm migrations `001-011` complete.
5. Run the 102-test/typecheck/build baseline.
6. Execute the sandbox acceptance checklist, especially manual payments, email actions/replies, traceability, refunds, and reorder.
7. Fix only verified defects; do not redesign completed behavior without approval.
8. Prepare production `.env` mapping and VPS/DNS plan without placing secrets in Git.
9. Complete live operational acceptance, backup, monitoring, and owner sign-off.

---

## 19. Release integrity record

| Item | Value |
|---|---|
| Candidate | `Fatu_Kitchen_Final_Candidate_v1.9.0-rc5.zip` |
| SHA-256 | `f5a1ba9e47138c6feebf99e56d2967cd3528098d8efdc93e7abc26c681581be9` |
| Git commit | `5c505eff48e0d23e24034f73aee9ac2bd4e6eb57` |
| Git tag | `v1.9.0-rc5` |
| Tests | 102 passed, 0 failed |
| Typechecks | Domain, API, worker, storefront passed |
| Builds | Domain, API, worker, storefront passed |
| Physical printing | Retired; compatibility flag fixed false |
| Schema level | Migrations `001-011` |

This guide is intended to travel with the unified candidate in Bernard's repository under `docs/handoff/`.

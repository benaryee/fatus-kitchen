# Fatu’s Kitchen Backend/API Audit & Handoff — v1.9.0-rc1

## Baseline integrity

- Source baseline: `Fatu_Kitchen_Launch_Release_v1.8.0.zip`
- Verified SHA-256: `321118339f4af8a2760fb7ab49d5b669f0cd2316e3f5a34f150ce7cd0a69c951`
- The baseline ZIP was not modified. This candidate is an additive feature-branch worktree.

## Baseline audit: implemented before this change

### Catalog and checkout

- Sixteen catalog products, 64 active variants, locked prices, protein compatibility, two-unit Half Tray minimum, and Potato Greens rule existed in migrations/config/domain rules.
- Server quote calculation already counted discounted merchandise, $50 shipping, destination tax, and optional tip toward the $160 minimum.
- Contiguous-U.S., PO-box, military, Alaska/Hawaii/territory restrictions and the Sunday 12:00 PM `America/Chicago` cutoff already existed.
- Destination tax already failed closed when the live provider was unavailable or not configured in production.

### Customer, allergy, history, and reorder

- Required Allergy Information and separate optional kitchen comments existed in DTOs and preview snapshots.
- Guest lookup, JWT-guarded history, completed-order-only reorder, current-price rebuild, and live-rule revalidation existed.
- The baseline had a JWT guard but no customer registration/login/email-verification issuance flow.

### Payments

- Stripe signature verification, PayPal verification, webhook-event idempotency, verified-payment promotion, reservations, and transactional outbox existed.
- Manual Zelle/Cash App verification and under/overpayment decision rules existed.
- The baseline did not create production orders, Stripe PaymentIntents, PayPal orders, or cancellation/refund requests.
- Manual intents required a pre-existing order, but no production order-placement route existed.
- Manual expiry was configured but not actively processed by a worker.

### Kitchen and platform operations

- BullMQ outbox publishing, idempotent kitchen job IDs, print payload generation, print retries, queue dashboard APIs, and stage updates existed.
- Food-safety tables existed, but staff APIs for batches, temperature logs, release, and order-item allocations were missing.
- `/health` returned a static response; global throttling existed; correlation IDs were missing.

## Functionality added in this candidate

### Catalog and checkout

- `GET /api/catalog` returns active database products and variants.
- `PATCH /api/staff/catalog/potato-greens-availability` provides a staff-guarded live availability switch.
- Checkout reads live Potato Greens availability instead of relying only on process environment state.
- Active variant and locked-price checks run again inside the order transaction.

### Customer identity and access

- `POST /api/auth/register`
- `POST /api/auth/verify-email`
- `POST /api/auth/resend-verification`
- `POST /api/auth/login`
- Passwords use salted scrypt hashes; comparisons use constant-time checks.
- Email-verification tokens are hashed at rest and expire after 24 hours.
- Login issues a signed, seven-day HS256 customer JWT with the existing issuer/audience contract.
- Production startup now requires a transactional email-verification adapter.

### Atomic production order placement

- `POST /api/orders` now performs server validation and creates the customer/order/address/items/selections/allergy declarations/customer inputs/payment schedule/installments/fulfillment schedule/operational state/cart snapshot/access token in one transaction.
- The route requires `X-Idempotency-Key`; request hashes prevent key reuse with different payloads.
- Guest mutations use a hashed, expiring order-access token.
- An authenticated customer JWT associates the order with the existing registered customer, enabling history/reorder.
- Standard orders require 100%; catering orders create a 50/50 schedule and require the rounded-up 50% deposit to confirm.
- Manual Zelle/Cash App orders create a pending intent and reserve no inventory or capacity.

### Gateway and refund APIs

- `POST /api/orders/:id/payment-session` creates Stripe PaymentIntents or PayPal Orders without receiving card data.
- Stripe metadata binds the provider object to the internal order; wallet eligibility remains controlled by Stripe/browser/domain eligibility.
- Signed webhooks still provide the only gateway promotion path.
- Verified promotions now also create durable `payments` ledger rows.
- Stripe Checkout events use the underlying PaymentIntent ID when present, allowing refunds.
- `POST /api/orders/:id/cancel` enforces the exact 30-minute automatic / 24-hour assisted / post-24-hour exception policy.
- Stripe and PayPal automatic refund requests are idempotent. Zelle/Cash App refunds become automatically approved manual-refund work because those channels do not provide a safe payout API here.
- Manual underpayments receive a 24-hour resolution window; overpayments require refund/credit disposition and remain visibly reviewable.
- The worker expires unresolved manual intents without reserving capacity.

### Kitchen, traceability, health, and safety

- Staff batch creation, temperature logging, batch release, and order-item allocation endpoints were added.
- A batch cannot be released without valid preparation/freezing/use-by chronology and an in-limit freezing log.
- An order cannot dispatch or complete unless every item is allocated to a released, frozen batch with a use-by date.
- Kitchen state changes write both kitchen history and canonical order-status history.
- `/health` now checks PostgreSQL and Redis and fails with HTTP 503 when either dependency is degraded.
- Every request receives/preserves a validated `X-Correlation-ID` response header.
- Public write routes use explicit throttling in addition to the global throttle.

## Migration 010

`sql/010_backend_api_completion_v1_9.sql` adds:

- `catalog_live_availability`
- `order_placement_requests`
- `payment_session_records`
- `cancellation_requests`
- `customer_email_verification_tokens`
- Manual-payment expiry indexes and corrected confirmed-overpayment reservation constraints

The preview and production migration runners now include migration 010. Existing migrations 001–009 remain unchanged.

## Verification result

- Automated tests: **73 passed, 0 failed**
- TypeScript typecheck: **PASS** for domain, API, worker, and storefront
- Production build: **PASS** for domain, NestJS API, worker, and Next.js storefront
- Shell script syntax: **PASS**
- Secret scan: no live Stripe/PayPal keys, private keys, GitHub tokens, or production credentials found. Environment files contain placeholders/sandbox markers only.

## External/live acceptance still required

These cannot be truthfully completed without owner-controlled services:

1. Apply migrations 001–010 to a disposable PostgreSQL staging database and run database-backed integration tests.
2. Validate Redis/BullMQ replay and failure recovery on the sandbox VPS.
3. Supply Stripe/PayPal sandbox keys, then execute signed webhook and refund acceptance tests.
4. Supply live destination-tax provider credentials and verify authoritative tax amounts/failure behavior.
5. Supply the transactional email-verification adapter and test delivery/bounce/retry behavior.
6. Test real Letter/A4 and 4×6 printers/bridge before enabling `PRINT_DISPATCH_ENABLED=true`.
7. Register live webhooks, run a controlled live payment/refund, and reconcile provider/database/queue state.
8. Confirm encrypted backup, off-host checksum custody, restore drill, monitoring, and Chef Fatu’s written launch authorization.

## Remaining backend enhancements (non-secret code work)

- Replace the shared staff API key with staff login, MFA, and database `staff_role` authorization before broad staff rollout.
- Add a dedicated catering-balance collection workflow for the second installment; initial 50% deposit scheduling and confirmation are implemented, but the later balance deadline remains operationally managed.
- Integrate carrier address standardization, UPS label purchase/tracking, and delivery-event webhooks. Current address controls are deterministic validation rules and the existing print payload framework.
- Add OpenAPI/Swagger publication and contract tests.
- Add full PostgreSQL/Redis integration tests in CI using disposable services.
- Persist structured correlation IDs into centralized logs and audit/alert tooling.

## Bernard branch workflow

```bash
git checkout staging
git pull --ff-only origin staging
git checkout -b feature/backend-api-completion-v1-9

# Apply the supplied patch from the repository root, or copy the candidate tree.
git apply --check Fatu_Kitchen_Backend_API_Completion_v1.9.0-rc1.patch
git apply Fatu_Kitchen_Backend_API_Completion_v1.9.0-rc1.patch

npm ci
npm test
npm run typecheck
npm run build
sh -n scripts/*.sh

git add -A
git commit -m "feat(api): complete production order, payment, cancellation, auth, and traceability flows"
git push -u origin feature/backend-api-completion-v1-9
```

Open a pull request from `feature/backend-api-completion-v1-9` to `staging`. Do not alter the verified v1.8.0 ZIP or force-push `main`.

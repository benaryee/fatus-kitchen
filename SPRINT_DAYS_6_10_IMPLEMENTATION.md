# Sprint Execution — Days 6–10 (v1.5.0)

## Day 6 — Verified payment promotion

- Stripe raw-body signature validation and PayPal verification-postback handlers.
- Idempotent provider-event ledger and one-promotion-per-order constraint.
- Amount/currency fail-closed checks before payment confirmation.
- Atomic operational state, inventory reservation, kitchen-capacity reservation, and outbox creation.

## Day 7 — Manual reconciliation

- Staff-only pending Zelle/Cash App review API and dashboard.
- Underpayment remains held with no reservation or queue publication.
- Exact payments promote after verified cleared funds.
- Overpayments require an explicit refund-excess or customer-credit disposition.
- Verified identifiers remain Zelle `+1 (346) 625-7988` / `fatuskitchen1@gmail.com` and Cash App `$fatuskitchen`.

## Day 8 — BullMQ and print automation

- Transactional outbox pump publishes idempotent `kitchen-prep` jobs.
- Kitchen worker creates one queue record per paid order.
- Letter, A4, 4×6 label, and packing-slip payloads preserve critical allergy warnings and Made to Your Satisfaction comments.
- Print bridge dispatch supports retries and idempotency keys; dispatch remains disabled until the private printer bridge is configured and tested.

## Day 9 — Kitchen dashboard

- Staff-protected queue, status, rush/capacity, manual verification, and print-retry APIs.
- Dashboard UI separates pending manual payments from paid production work.
- Status transitions are validated and written to an audit history.

## Day 10 — Order access, reorder, and CI

- Rate-limited guest lookup using order number, checkout email, and shipping ZIP.
- Authenticated customer history using signed customer sessions.
- Reorder rebuilds a fresh cart using current locked prices and revalidates availability, half-tray rules, destination tax, shipping, tips, and the $160 minimum at checkout.
- GitHub CI and exact staging build/migration commands included.

## Fail-closed invariants

- Pending, underpaid, failed, or expired payments cannot create fulfillment reservations or kitchen jobs.
- Provider event IDs, provider transaction IDs, order promotions, kitchen records, and print documents are uniquely constrained against duplicate delivery.
- Gateway browser redirects never confirm payment; signed server webhooks do.
- Allergy information is always separate from optional preparation comments and prints first in critical red styling.

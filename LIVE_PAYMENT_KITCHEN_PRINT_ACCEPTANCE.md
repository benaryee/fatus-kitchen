# Live Payment, Kitchen Queue, and Email Fulfillment Acceptance

This filename is retained for backward-compatible links from the v1.8.0 runbooks. Physical printing is retired in v1.9.0-rc5. No printer, print bridge, label stock, or hardware acceptance is required.

Record the tester, UTC timestamp, order number, transaction references, and evidence location for every test. Never record passwords, tokens, private keys, full card numbers, or banking credentials.

## Zelle and Cash App

Verified customer destinations:

- Zelle: `+1 (346) 625-7988` or `fatuskitchen1@gmail.com`
- Cash App: `$fatuskitchen`

- [ ] Customer includes the order number in the memo.
- [ ] New manual intent remains `PENDING_MANUAL_VERIFICATION` and reserves no inventory/capacity.
- [ ] Staff verifies cleared funds in the actual business account.
- [ ] Underpayment remains unreserved and pending resolution.
- [ ] Exact payment promotes once.
- [ ] Overpayment records the refund or credit disposition.
- [ ] Catering confirms with the permitted 50% deposit and tracks the balance.
- [ ] Expired unverified intent reserves no kitchen capacity.

## Redis/outbox replay

```bash
export ALLOW_PRODUCTION_QUEUE_DRILL=YES
./scripts/verify-redis-replay.sh
unset ALLOW_PRODUCTION_QUEUE_DRILL
```

- [ ] Redis returns `PONG` after worker restart.
- [ ] Redis/outbox replay produces one kitchen job per verified initial payment.
- [ ] One `ORDER_PLACED_NOTIFICATION` email reaches `fatuskitchen1@gmail.com` per canonical order.
- [ ] Replaying the order idempotency key sends no duplicate owner email.
- [ ] Customer status email events remain idempotent for `RECEIVED`, `READY`, and `SHIPPED`.

## Email-first fulfillment

- [ ] Owner email includes customer contact and full shipping address.
- [ ] Every dish, tray tier, tray size, quantity, unit price, and line total is correct.
- [ ] Merchandise, discount, destination tax, $50 shipping, tip, qualifying total, and grand total are itemized.
- [ ] Payment method, payment status, catering deposit, and balance are shown.
- [ ] Allergy block is prominent and appears before “Made to Your Satisfaction” comments.
- [ ] Signed owner actions show `RECEIVED`, `READY`, and `SHIPPED` confirmation screens.
- [ ] Owner reply commands use `FATU <order-number> RECEIVED`, `READY`, or `SHIPPED <tracking-number>`.
- [ ] Invalid or expired signed links fail closed.
- [ ] Inbound email requests with an invalid signature, stale timestamp, wrong sender, or duplicate message ID fail closed or return an idempotent duplicate result.
- [ ] An unpaid Zelle/Cash App order cannot be confirmed from email or the dashboard.
- [ ] Shipping remains blocked until every order item has a released frozen batch allocation and use-by date.
- [ ] Each accepted milestone updates the canonical order and emails the customer once.
- [ ] Sandbox mode stores email previews in the outbox when SMTP is not configured.
- [ ] `PRINT_DISPATCH_ENABLED=false` remains locked. No physical print service exists in the runtime.

Acceptance order: ____________________  Tester: ____________________

Email provider: ______________________  Date/time: _________________

Evidence location: ___________________  Result: PASS / FAIL

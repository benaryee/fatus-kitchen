# Fatu Kitchen Storefront & Staff UI Completion — v1.9.0-rc3

This additive candidate applies after `v1.9.0-rc2` and its Zelle/Cash App-first patch. It does not replace or modify the preserved `v1.8.0` or `v1.9.0-rc2` archives.

## Completed

- Production checkout now creates canonical orders instead of stopping at a quote.
- Zelle is selected by default; Cash App is available; disabled card/wallet gateways remain hidden.
- Verified manual destinations, exact-amount instructions, order-number memo guidance, four-hour expiry, and no-reservation language are displayed.
- Catering supports either the permitted 50/50 deposit plan or full payment upfront; standard orders remain full-payment only.
- Cart, half-tray, Potato Greens, contiguous-U.S., allergy, cutoff, tax, shipping, tip, and $160 rules remain server enforced and are surfaced in the UI.
- Guest access tokens are stored only on the ordering device for protected status, balance-payment, and cancellation operations.
- Customer registration/login, authenticated history, per-order completed reorder, last-order reorder, and cancellation actions are wired.
- Staff reconciliation shows pending, underpaid, expired, and overpayment-review states and verifies exact, under-, or overpayments.
- Staff cancellation approval and manual Zelle/Cash App refund completion are wired.
- Kitchen batch creation, temperature logs, freeze/release records, allocation, per-order traceability, and dispatch gates are exposed.
- Sandbox displays a prominent physical-print-disabled banner and disables retry dispatch.
- API read models were added for protected order status/installments, batch lists, and order traceability.
- Preview checkout arithmetic was corrected to the canonical quote field names.

## Verification

- `npm test`: 91 passed, 0 failed.
- `npm run typecheck`: passed for domain, API, worker, and storefront.
- `npm run build`: passed for domain, API, worker, and optimized Next.js storefront.
- `git diff --check`: passed.

## Sandbox acceptance still required

Run PostgreSQL migrations `001–011`, Redis DB 1, API, worker, and storefront together. Exercise Zelle/Cash App exact payment, underpayment, overpayment with both dispositions, expiration, catering deposit and balance, cancellation/refund, batch release/allocation, and print-disabled behavior. No live payment or tax credentials are included.

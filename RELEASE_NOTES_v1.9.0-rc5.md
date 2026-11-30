# Fatu Kitchen v1.9.0-rc5 - Final Pre-Sandbox Candidate

This release consolidates the complete custom storefront, API, domain rules, workers, database migrations, deployment configuration, and operations UI into one importable candidate.

## Final changes

- Replaced physical print dispatch with email and dashboard fulfillment.
- Removed printer queue creation, print bridge calls, print retry API, printer UI errors, and printer acceptance gates from the active runtime.
- Kept `PRINT_DISPATCH_ENABLED=false` as a compatibility guard that rejects any attempt to enable physical printing.
- Added signed, expiring owner actions for order received, order ready, and order shipped.
- Added authenticated inbound email reply commands from `fatuskitchen1@gmail.com` with HMAC validation, timestamp checking, owner-sender enforcement, replay protection, and strict command parsing.
- Added staff dashboard milestone controls using the same canonical transition service.
- Added customer status emails for confirmed, ready, and shipped milestones, including optional UPS tracking.
- Preserved payment verification, kitchen capacity protection, batch traceability, allergy priority, and idempotent outbox delivery.
- Preserved migrations `001-011`; no rc5 schema migration is required.

## Required runtime values

- `ORDER_NOTIFICATION_EMAIL=fatuskitchen1@gmail.com`
- `ORDER_NOTIFICATION_MODE=preview` or `smtp`
- SMTP connection settings when using `smtp`
- `FULFILLMENT_ACTION_SECRET` with at least 32 random characters
- `INBOUND_MAIL_WEBHOOK_SECRET` from the inbound email adapter
- `PRINT_DISPATCH_ENABLED=false`

The original v1.8.0 archive remains unchanged and serves as the cumulative-patch baseline.

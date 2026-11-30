# Fatu Kitchen v1.9.0-rc4 — Final Pre-Sandbox Candidate

This is the unified full-stack candidate incorporating the `v1.9.0-rc2` backend work, Zelle/Cash App-first mode, `v1.9.0-rc3` storefront/staff UI completion, and idempotent owner new-order notifications. It is intended to replace sequential patch application for Bernard's sandbox branch. The preserved `v1.8.0` release remains unchanged.

New canonical orders create exactly one `ORDER_PLACED_NOTIFICATION` transactional-outbox event. The worker claims the event safely, renders deterministic plain-text and HTML messages, and sends them to `ORDER_NOTIFICATION_EMAIL` (default `fatuskitchen1@gmail.com`) through environment-configured SMTP. Without SMTP, preview mode records the rendered email in the outbox payload and logs only non-sensitive delivery metadata. The deterministic message ID is based on the order UUID.

Production environment validation requires SMTP mode and owner-notification configuration. No SMTP passwords, payment keys, tax keys, or production credentials are included.

# Fatu's Kitchen Final Candidate v1.9.0-rc5

> **Launching? Start with [`GO_LIVE.md`](GO_LIVE.md).** It is the current checklist and supersedes the older runbooks below where they disagree.

> Current operations model: email and dashboard fulfillment. Physical printing is retired. Any printer or print-bridge language in preserved v1.8.0 historical runbooks is superseded by `RELEASE_NOTES_v1.9.0-rc5.md` and `README_BERNARD_NEXT_STEPS.md`.

This consolidated candidate preserves every locked catalog and ordering rule, includes migrations `001-012`, isolates production PostgreSQL/Redis data from preview, keeps optional gateways disabled until configured, and uses idempotent owner/customer email for fulfillment milestones.

## Start here for production

1. Obtain the real VPS public IP. Never use GoDaddy parking IP `15.197.148.33` or `3.33.130.190`.
2. Follow `PRODUCTION_CUTOVER_RUNBOOK_v1.8.0.md`.
3. Copy `.env.production.runtime.example` to `.env.production` on the VPS and replace every placeholder with production secrets.
4. Run `scripts/validate-production-env.sh`, then `scripts/start-production-vps.sh`.
5. Complete `LIVE_PAYMENT_KITCHEN_PRINT_ACCEPTANCE.md` and `CHEF_FATU_GO_LIVE_SIGN_OFF.md` before public launch.

## Go-live rules represented

- All 16 products and all 64 Mixed Meat/Seafood × Full/Half variants are `ACTIVE`; catalog publication has no Chef-approval blocker.
- Public-detail ingredient/allergen disclosures are live defaults, editable in admin, and non-blocking. They remain clearly identified as baselines rather than exact Fatu's Kitchen recipe claims.
- Customer allergy input remains required, and Potato Greens remains visible but cannot be added until staff enables availability for the applicable ordering window.
- Full Tray uses the verified 120-fluid-ounce pan: bottom 10.5 in × 8.13 in, depth 2.56 in. Half Tray is proportionally configured at 60 fluid ounces and 5.25 in × 8.13 in with the same depth; measured half-pan dimensions may be corrected later without unpublishing products.
- Global qualifying minimum is $160.00. Tax, $50 shipping, and optional tip contribute; discounts cannot reduce the qualifying total below $160.00.
- Half-tray orders require at least two half-tray units. Two of the same dish are allowed.
- Frozen orders ship Tuesdays through UPS. The locked weekly cutoff is Sunday at 12:00 PM America/Chicago, with optional admin-managed holiday blackouts and overrides.
- Standard orders require full payment; catering may collect a 50% deposit when the full order total qualifies.
- Zelle and Cash App remain manual reconciliation methods. Pending and underpaid orders reserve no inventory or kitchen capacity and do not enter the kitchen queue.
- All 16 products include customer-facing descriptions, public-reference protein pairings, flavor/ingredient profiles, and approximate ranged nutrition guidance with a mandatory non-laboratory disclaimer.
- “Made to Your Satisfaction — Kitchen Comments” guides customers to provide heat, seasoning, texture, sauce and preparation preferences. Comments remain separate from required allergy information and pass to the order record, kitchen queue and production ticket.

## Apply in order

1. Run the project's core schema migration.
2. Run `sql/002_menu_catalog_and_manual_payments.sql`.
3. Run `sql/003_catalog_ops_rules_v1_1.sql`.
4. Run `sql/004_go_live_catalog_activation_v1_2.sql`.
5. Run `sql/005_culinary_nutrition_and_customer_preferences_v1_3.sql`.
6. Run `sql/006_checkout_manual_payment_intents_v1_4.sql`.
7. Run `sql/007_verified_payments_kitchen_and_order_access_v1_5.sql`.
8. Run `sql/008_launch_preview_and_print_compatibility_v1_6.sql`.
9. Run `sql/009_reorder_and_owner_feedback_v1_7.sql`.
10. Copy `.env.production.runtime.example` / `.env.preview.runtime.example` to server-side secret files, replace every placeholder, and keep the resulting secret files outside source control.
11. Deploy `assets/products/` to the storefront asset bucket without changing paths in `config/product-image-map.json`.
12. Run `npm ci`, `npm test`, `npm run typecheck`, and `npm run build` in the release pipeline.
13. For the immediate owner preview, follow `PREVIEW_DEPLOYMENT_RECOVERY_v1.7.1.md`; then follow `DAYS_11_14_LAUNCH_CUTOVER_RUNBOOK.md` and `OWNER_REVIEW_FEEDBACK_WORKFLOW.md` for production webhooks, DNS, TLS, and launch authorization.

Migration `004` asserts that exactly 64 menu variants are active and aborts the transaction otherwise.

## Package contents

- `docker-compose.production.yml`: isolated PostgreSQL 16, Redis 7, migration, API, worker, storefront, and Caddy production stack.
- `.env.production.runtime.example`: fail-closed live configuration with verified manual-payment identifiers.
- `deploy/caddy/Caddyfile.production`: HTTPS apex service and permanent `www` redirect; no preview route.
- `scripts/migrate.sh`: ordered, checksum-tracked execution of every `sql/NNN_*.sql` migration, shared by production and preview.
- `scripts/create-staff-user.sh`: creates a staff identity whose id is entered in the kitchen dashboard for audit records.
- `scripts/validate-production-env.sh`: rejects placeholders, sandbox/synthetic modes, preview data, non-live gateway keys, and GoDaddy parking IPs.
- `scripts/start-production-vps.sh`, `scripts/verify-production.sh`, `scripts/production-readiness-audit.sh`, `scripts/verify-redis-replay.sh`, and `scripts/backup-production.sh`: executable cutover, verification, audit, recovery, and backup operations.
- `PRODUCTION_CUTOVER_RUNBOOK_v1.8.0.md`: chronological server, data, gateway, DNS, SSL, acceptance-order, and activation sequence.
- `LIVE_PAYMENT_KITCHEN_PRINT_ACCEPTANCE.md`: live webhook, idempotency, manual reconciliation, queue replay, and physical print evidence checklist.
- `CHEF_FATU_GO_LIVE_SIGN_OFF.md`: concise blocking-gate owner authorization sheet.
- `FIRST_WEEK_MONITORING_PLAN.md`: launch-day and Days 2–7 monitoring thresholds, including the Sunday noon Central cutoff control.

- `config/catalog.seed.json`: active products/variants, pricing, containers, cutoff, holiday controls, inputs, and checkout rules.
- `config/product-image-map.json`: source-verified mapping of the 16 official menu photos to catalog asset paths.
- `assets/source/Fatus_Kitchen_Photo_Menu.pdf`: retained official owner-supplied source document.
- `assets/products/`: 16 deterministic crops from the official source PDF.
- `config/ingredient-allergen-baselines.json`: live, editable public-detail baseline disclosures.
- `config/culinary-nutrition-baselines.json`: 16 public-reference culinary profiles and approximate ranged nutrition estimates.
- `config/checkout-kitchen-ux-copy.json`: storefront, order-record, queue and ticket copy for required allergies and optional preparation comments.
- `CATALOG_CONTENT_MATRIX.md`: human-readable 16-dish protein, flavor and approximate nutrition matrix.
- `config/manual-payments.config.json`: verified Zelle and Cash App identifiers and reconciliation instructions.
- `config/kitchen-ticket.config.json`: allergy-warning and customer-note ticket rules.
- `sql/004_go_live_catalog_activation_v1_2.sql`: active publication, asset, container, disclosure, and cutoff override.
- `sql/005_culinary_nutrition_and_customer_preferences_v1_3.sql`: catalog descriptions, nutrition baselines and kitchen-comment persistence/review fields.
- `14_DAY_FAST_TRACK_LAUNCH_PLAN.md`: daily build, test, owner acceptance, and cutover schedule.
- `GO_LIVE_READINESS_CHECKLIST.md`: launch gates with post-launch data refinements separated.
- `apps/storefront/`: Next.js App Router catalog and checkout experience with the 16 official menu images.
- `apps/api/`: NestJS quote validation and manual-payment pending-intent API.
- `packages/domain/`: shared server-authoritative pricing, address, half-tray, Potato Greens, minimum, and Tuesday-dispatch rules.
- `sql/006_checkout_manual_payment_intents_v1_4.sql`: idempotent pending manual-payment records that cannot reserve inventory/capacity or enter the kitchen queue.
- `.env.example` and `docker-compose.staging.yml`: ready-to-fill production/staging configuration and local staging services.
- `STAGING_STARTUP_CHECKLIST.md`: chronological environment, migration, startup, and smoke-test instructions.
- `SPRINT_DAYS_1_5_IMPLEMENTATION.md`: delivered scope, API payloads, rule ownership, and Days 6–14 handoff.
- `SPRINT_DAYS_6_10_IMPLEMENTATION.md`: verified-payment, worker, dashboard, printing, order-access, and reorder implementation.
- `apps/worker/`: BullMQ outbox, kitchen preparation, and print-dispatch workers.
- `sql/007_verified_payments_kitchen_and_order_access_v1_5.sql`: payment event ledger, promotion/reservation state, outbox, kitchen records, print jobs, and order-access projections.
- `CI_STAGING_COMMANDS.md` and `.github/workflows/ci.yml`: exact connected-environment verification and deployment commands.
- `deploy/caddy/Caddyfile`, `deploy/nginx/fatukitchens.conf`, and `docker-compose.launch.yml`: production/preview reverse proxy and TLS deployment alternatives.
- `PREVIEW_DEPLOYMENT_RECOVERY_v1.7.1.md`, `.env.preview.runtime.example`, `docker-compose.preview.yml`, and `deploy/caddy/Caddyfile.preview`: corrected self-contained preview deployment for a real VPS, plus a temporary shareable tunnel.
- `GODADDY_DNS_SSL_RUNBOOK.md`: compatibility pointer containing only the corrected real-VPS record pattern; obsolete parking-IP commands have been removed.
- `OWNER_PREVIEW_DEMO_SCRIPT.md`: safe Chef Fatu walkthrough using isolated data and synthetic no-charge payment promotion.
- `DAYS_11_14_LAUNCH_CUTOVER_RUNBOOK.md`: migration `002–009`, outbox/Redis replay, webhook, cutover, authorization, and first-day monitoring sequence.
- `sql/008_launch_preview_and_print_compatibility_v1_6.sql`: environment/demo markers, preview provider constraints, and print-worker compatibility with the core schema.
- `sql/009_reorder_and_owner_feedback_v1_7.sql`: preview feedback queue and owner-review tracking.
- `OWNER_REVIEW_FEEDBACK_WORKFLOW.md`: gated sample URLs, shareable owner message, review sequence, and staff processing workflow.
- `apps/storefront/src/components/RegisteredOrders.tsx`: prominent latest-completed-order reorder action for authenticated customers.
- `apps/storefront/src/app/owner-review/`: protected structured owner feedback page.

## Launch boundary

The source, production configuration, scripts, and runbooks are ready. External execution still requires the real owner-controlled VPS IP and SSH access, live tax/gateway credentials, GoDaddy record entry, provider webhook registration, physical printer acceptance, staff UAT, and Chef Fatu's written authorization. No DNS, server, payment account, or live data was changed while generating this package.

## Non-blocking refinements

Serving counts, net filled weights, physical half-pan measurements, final recipe-specific disclosures, QR images, and admin copy refinements remain editable after deployment. They do not deactivate products. Food-safety staff should continuously maintain exact ingredient, packaged-component, and cross-contact information as production recipes and suppliers change.

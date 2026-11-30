# Sprint Days 11–14 — Final Integration and Cutover (Superseded)

> Production deployment has moved to `PRODUCTION_CUTOVER_RUNBOOK_v1.8.0.md`. Do not use former GoDaddy parking-IP commands from earlier releases.

## Day 11 — Infrastructure and isolated preview

- Confirm `REAL_VPS_PUBLIC_IP` is the assigned application ingress, is not a GoDaddy parking destination, and ports 80/443 are open.
- Provision separate production and preview PostgreSQL databases, credentials, backups, Redis namespaces/instances, object storage, logs, and alerts under owner-controlled accounts.
- Fill server-side `.env.production` and `.env.preview`; never commit them. Confirm preview cannot reach production DB/Redis and production has synthetic payments disabled.
- Apply the original core `001_core_schema.sql` to each clean database once. Apply `002–009` in order with `ON_ERROR_STOP=1`; record schema checksums and timestamps.
- Build immutable images, start preview services, register `preview` DNS, obtain TLS, and run the domain verification checks.

## Day 12 — Owner preview and corrections

- Run `npm ci`, `npm test`, `npm run typecheck`, and `npm run build` against the release commit.
- Execute the Owner Preview Demo Script; inspect the canonical order, operational projection, outbox, BullMQ job, kitchen record, and four print payloads for the same order ID.
- Validate two-half-tray, $160 inclusive minimum, contiguous-U.S. address blocks, Potato Greens behavior, cutoff/blackout logic, allergies/comments, and manual-payment no-reservation behavior.
- Obtain written defect disposition and Chef Fatu’s conditional launch approval.

## Day 13 — Production pre-flight

1. Restore-test the latest encrypted database backup into a disposable database.
2. Apply migrations to production during a worker/API maintenance window:

   ```bash
   export DATABASE_URL='PRODUCTION_SECRET_VALUE'
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sql/002_menu_catalog_and_manual_payments.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sql/003_catalog_ops_rules_v1_1.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sql/004_go_live_catalog_activation_v1_2.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sql/005_culinary_nutrition_and_customer_preferences_v1_3.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sql/006_checkout_manual_payment_intents_v1_4.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sql/007_verified_payments_kitchen_and_order_access_v1_5.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sql/008_launch_preview_and_print_compatibility_v1_6.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sql/009_reorder_and_owner_feedback_v1_7.sql
   npm run catalog:sync
   ```

3. Validate 16 active products and 64 active variants; verify fixed prices, payment identifiers, shipping profile, and checkout rules directly in PostgreSQL.
4. Register live webhook URLs exactly as:
   - Stripe: `https://fatukitchens.com/api/webhooks/stripe`
   - PayPal: `https://fatukitchens.com/api/webhooks/paypal`
5. Subscribe only to implemented success events, copy signing secrets into the production secret store, restart the API, and send provider test events. Confirm invalid signatures return 400 and repeated events are idempotent.
6. Keep `PRINT_DISPATCH_ENABLED=false`; generate and inspect dry-run ticket payloads before connecting a printer.

## Redis/outbox replay verification

1. Pause workers, leave the API available, and create one authorized low-risk production smoke order using the gateway’s approved live test method.
2. Confirm one unpublished `ORDER_PAYMENT_VERIFIED` outbox row exists and no duplicate reservations exist.
3. Start one worker replica. Confirm it publishes one BullMQ job, sets `published_at`, creates one kitchen queue record, and generates one record per print document.
4. Restart the worker twice. Confirm the stable job ID and unique indexes prevent duplicate kitchen/print records.
5. Temporarily stop Redis, confirm the outbox records an error and retries, restore Redis, and verify recovery. Do not manually mark events published.

## Day 14 — Production cutover

1. Freeze release code and catalog configuration. Confirm rollback image, database snapshot, and named incident owner.
2. Verify production has `APP_ENVIRONMENT=production`, `PAYMENT_MODE=live`, `PREVIEW_DEMO_PAYMENT_ENABLED=false`, live Stripe/PayPal endpoints, and separate production database/Redis.
3. Start production services on the host and use a local Host-header test before public cutover:

   ```bash
   curl --resolve fatukitchens.com:443:REAL_VPS_PUBLIC_IP https://fatukitchens.com/health
   ```

4. Enter the GoDaddy records in `GODADDY_DNS_SSL_RUNBOOK.md`. Do not modify NS/MX/TXT. Wait for authoritative and public resolver agreement.
5. Validate SSL, apex, `www` redirect, preview protection, CORS, cookies, canonical metadata, and no indexing on preview.
6. Run a real low-value checkout only if the locked $160 minimum permits an owner-authorized launch smoke order; immediately verify payment, receipt, queue, dashboard, ticket, label, and refund path. Otherwise use gateway/provider verification without bypassing the minimum.
7. Enable the approved private print bridge, print one controlled ticket/label, then set `PRINT_DISPATCH_ENABLED=true` only after the correct printer and stock are confirmed.
8. Chef Fatu gives explicit written **GO LIVE** authorization. Remove any production maintenance gate; keep preview gated.

## First 24 hours

- Watch API error rate, p95 latency, checkout validation failures, webhook signature/failure/duplicate rates, unpublished outbox age, BullMQ waiting/failed/stalled counts, print failures, database connections, Redis memory, CPU/disk, TLS, and order/payment mismatch counts.
- Alert immediately if a verified payment lacks a kitchen job for more than two minutes, if the oldest outbox event exceeds one minute, or any print job fails repeatedly.
- Reconcile Stripe, PayPal, Zelle, and Cash App with orders. Manual intents must reserve no capacity until verified.
- Roll back application images for code defects; restore databases only for verified data loss/corruption and only through the documented owner-approved recovery procedure.

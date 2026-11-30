# Going live

This is the current list of steps to launch. Where the older runbooks in the repo
root disagree with it, this file and the code win. Every step here happens outside
the codebase.

## 1. Accounts and credentials

- **Stripe Tax** (on Chef Fatu's Stripe account). Turn on Stripe Tax and set the
  origin address. Under _Tax settings_, choose the default **product tax code**
  (decide with the accountant: `txcd_40040000` Food for Non-Immediate Consumption,
  or `txcd_40060003` Food for Immediate Consumption) and the default
  **shipping tax code**. Add a **registration** for each state where the business
  must collect tax. Stripe returns zero tax for every other state. Create a
  restricted key with write access to Tax Calculations and put it in
  `STRIPE_TAX_API_KEY` (`rk_live_…`). Use a `rk_test_…` key in preview.
- **SMTP**. The simplest option is Gmail for `fatuskitchen1@gmail.com`: turn on
  2-Step Verification, create an App Password, then set `SMTP_HOST=smtp.gmail.com`,
  `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER=fatuskitchen1@gmail.com`, and
  `SMTP_PASSWORD=<app password>`. Gmail allows about 500 messages a day.
- **Secrets**. Generate each `*_SECRET`, `STAFF_API_KEY` and `SESSION_SECRET` with
  `openssl rand -base64 48`. Use different values in preview and production.
  Leave `INBOUND_MAIL_WEBHOOK_SECRET` empty: reply-by-email commands are not part
  of the launch, and signed email links plus the dashboard cover the same actions.

## 2. Preview server

1. Provision an Ubuntu VPS: SSH keys only, `ufw` allowing 22/80/443,
   `unattended-upgrades`, and Docker with Compose v2.
2. Copy `.env.preview.runtime.example` to `.env.preview` and fill it in.
3. Run `scripts/start-preview-vps.sh`. Migrations run automatically through
   `scripts/migrate.sh`, and rerunning them is safe.
4. Create a staff identity for each person who works in the kitchen dashboard:
   `scripts/create-staff-user.sh preview chef@example.com KITCHEN_MANAGER`.
   Enter the printed id in the dashboard's _Staff user ID_ field.
5. Run the sandbox acceptance in `README_BERNARD_NEXT_STEPS.md`. The automated
   part (`scripts/smoke-test.mjs`) needs `APP_ENVIRONMENT=development`, so CI runs
   it rather than preview.

## 3. Production

1. Do a separate VPS hardening pass, or reuse the same steps as preview.
2. Copy `.env.production.runtime.example` to `.env.production`, fill it in, and run
   `npm run production:validate`.
3. In GoDaddy DNS, point the `@` A record and the `www` A/CNAME record at the VPS.
   They currently point at GoDaddy's parking IPs.
4. Run `scripts/start-production-vps.sh`, then `npm run production:verify`.
   Caddy issues the TLS certificates itself.
5. Run `scripts/create-staff-user.sh production …` for each staff member.

## 4. Operations

- **Backups.** Schedule `scripts/backup-production.sh` with cron (for example
  daily at 03:00), copy each dump and its `.sha256` to off-host encrypted storage,
  and do one test restore into a scratch database.
- **Uptime monitoring.** Point an external monitor (UptimeRobot, Better Stack,
  etc.) at `https://fatukitchens.com/health`. It reports database and Redis status.
- **Staff key.** Everyone shares `STAFF_API_KEY`. Rotate it whenever someone leaves.

## 5. Before the first real order

- Privacy policy, terms, refund/cancellation policy and contact pages. The
  storefront has none of these yet, and their content has to come from the owner.
- Confirm that the kitchen's permits allow shipping meat dishes across state
  lines. If they don't, limit `validateDestination` to the permitted states.
- Get Chef Fatu's written GL-20 authorization (`CHEF_FATU_GO_LIVE_SIGN_OFF.md`).

## Known gaps after launch

- Tax is calculated but not recorded as Stripe Tax transactions, so Stripe's tax
  reports won't include these sales. File from the order records (`orders.tax_total`
  plus the shipping state) or add transaction recording at payment verification.
- No error tracking: `SENTRY_DSN` exists in the env files but nothing reads it.
- Staff sign in with a shared key, not individual accounts.

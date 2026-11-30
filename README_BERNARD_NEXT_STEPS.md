# Bernard's Remaining Go-Live Checklist - v1.9.0-rc5

## Already complete - do not rebuild

- Custom Next.js storefront, NestJS API, PostgreSQL schema `001-011`, Redis/BullMQ worker, Caddy TLS, 16 dishes, and 64 active tray variants.
- Locked cart, shipping, cutoff, geography, allergy, cancellation, traceability, reorder, Zelle, Cash App, catering deposit, and manual reconciliation rules.
- Complete owner email to `fatuskitchen1@gmail.com` for each canonical new order, with idempotent SMTP or sandbox preview delivery.
- Signed owner links, authenticated inbound reply commands, staff dashboard parity, and idempotent customer emails for `RECEIVED`, `READY`, and `SHIPPED` milestones.
- Physical printing retired. No print bridge, printer setup, label stock, or hardware acceptance is required. `PRINT_DISPATCH_ENABLED=false` must remain unchanged.
- Automated tests, four package typechecks, production builds, and secret scan completed for this candidate.

## Bernard's remaining work

- [ ] Clone `benaryee/fatus-kitchen`; import the unified rc5 ZIP on a feature branch from `staging`; verify its SHA-256; do not apply rc2, rc3, or rc4 patches afterward.
- [ ] Create `.env.preview` outside Git with `fatu_kitchen_preview`, Redis DB `1`, sandbox tax settings, `ORDER_NOTIFICATION_MODE=preview` or sandbox SMTP, `ORDER_NOTIFICATION_EMAIL=fatuskitchen1@gmail.com`, `FULFILLMENT_ACTION_SECRET`, `INBOUND_MAIL_WEBHOOK_SECRET`, and `PRINT_DISPATCH_ENABLED=false`.
- [ ] Run PostgreSQL migrations `001-011`; start PostgreSQL, Redis, API, worker, storefront, and Caddy with the preview Compose project.
- [ ] Verify Zelle/Cash App exact, under-, and overpayment; expiration; catering deposit and balance; refunds; cold-chain batch release/allocation; one owner email per order; all three email milestones; customer status emails; invalid/replayed inbound email; and shipment traceability.
- [ ] Provision and harden the production VPS; populate `.env.production`; run the production validator; configure GoDaddy `@` and `www`; verify Caddy HTTPS and monitoring.
- [ ] Run the production readiness audit and backup; copy the backup and `.sha256` to encrypted off-host storage.
- [ ] Obtain Chef Fatu Rimbert's written `GL-20` authorization before public ordering opens.

## Import commands

```bash
git clone https://github.com/benaryee/fatus-kitchen.git
cd fatus-kitchen
git fetch origin
git switch staging
git pull --ff-only origin staging
git switch -c feature/v1.9.0-rc5-final-candidate

sha256sum ../Fatu_Kitchen_Final_Candidate_v1.9.0-rc5.zip
mkdir -p ../fatu-rc5-import
unzip -q ../Fatu_Kitchen_Final_Candidate_v1.9.0-rc5.zip -d ../fatu-rc5-import
rsync -a --delete --exclude='.git/' --exclude='.env*' ../fatu-rc5-import/ ./

git status --short
git add -A
git diff --cached --check
git commit -m "release: import Fatu Kitchen v1.9.0-rc5 final candidate"
git push -u origin feature/v1.9.0-rc5-final-candidate
```

Review the staged file list before committing. Never commit populated `.env` files, private keys, SMTP credentials, banking access, payment credentials, or DNS account secrets.

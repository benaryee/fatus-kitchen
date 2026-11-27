# Fatu Kitchen Final Cutover Execution & Credential Mapping Guide

**Release:** v1.8.0 — Launch Cutover  
**Domain:** `fatukitchens.com` / `www.fatukitchens.com`  
**Owner:** Fatu Rimbert  
**Prepared:** November 20, 2026  
**Deployment posture:** Ready for real-VPS inputs; no public traffic until final acceptance and owner sign-off

## 1. Immutable release identity

Release archive:

```text
Fatu_Kitchen_Launch_Release_v1.8.0.zip
```

Authoritative SHA-256—without spaces or punctuation inside the hash:

```text
321118339f4af8a2760fb7ab49d5b669f0cd2316e3f5a34f150ce7cd0a69c951
```

The version written in the request contained a separator after `2760f`; do not include that separator when checking the archive.

This guide does not modify the verified archive. The locked business rules remain unchanged: 16 dishes, 64 active variants, Mixed Meat Full/Half at $230/$120, Seafood Full/Half at $280/$150, two half-tray units minimum, $160 inclusive qualifying minimum, $50 Tuesday UPS shipping, Sunday 12:00 PM `America/Chicago` cutoff, Potato Greens availability control, required allergy input, verified-payment-only reservation, and the approved manual-payment identifiers.

## 2. Credential-handling rules

- Do not email or paste private keys, full gateway secrets, database passwords, webhook secrets, JWT secrets, print-bridge tokens, or card data into tickets or chat.
- Store the populated `.env.production` only on the VPS or in the chosen secret manager; set permissions to `600`.
- Use unique production secrets. Never reuse preview database, Redis, session, JWT, webhook, or staff credentials.
- Keep a password-manager record naming the credential owner, provider, creation date, rotation date, and emergency contact.
- Record only the last four characters of provider IDs in the sign-off evidence. Never record full card numbers or CVV.

## 3. Required operator and infrastructure inputs

These values are used by the deployment operator and are not all application environment variables.

| Input | Required format/source | Where used | Secret? |
|---|---|---|---|
| Real VPS public IPv4 | Provider-assigned address; not `15.197.148.33` or `3.33.130.190` | SSH, GoDaddy A record, `REAL_VPS_PUBLIC_IP` | No |
| SSH user | Non-root sudo user, commonly `ubuntu` | `ssh`/`scp` commands | No |
| SSH private key | Ed25519/RSA key held by deployment administrator | Local SSH agent | Yes |
| SSH host-key fingerprint | Verified from hosting console before first connection | Prevents man-in-the-middle connection | Sensitive |
| VPS security group/firewall | TCP 22 from admin IPs; TCP 80/443 public; optional UDP 443 | Provider firewall and UFW | No |
| Deployment directory | `/opt/fatu-kitchen/Fatu_Kitchen_Launch_Release_v1.8.0` | VPS filesystem | No |
| GoDaddy access | Authorized access to `fatukitchens.com` DNS | DNS cutover | Yes |
| ACME contact email | `fatuskitchen1@gmail.com`, unless owner changes it | Caddy certificate notices | No |
| Backup destination | Owner-controlled encrypted off-host storage | Database dump retention | Yes |
| Incident contacts | Technical lead, payment lead, kitchen lead, Chef Fatu | Cutover and rollback communication | Internal |

Recommended operator-only shell variables:

```bash
export VPS_IP='REAL_VPS_PUBLIC_IP'
export SSH_USER='ubuntu'
export RELEASE='Fatu_Kitchen_Launch_Release_v1.8.0.zip'
export RELEASE_SHA256='321118339f4af8a2760fb7ab49d5b669f0cd2316e3f5a34f150ce7cd0a69c951'
```

## 4. `.env.production` mapping

Start from `.env.production.runtime.example`. Every `CHANGE_ME` value must be replaced.

### 4.1 Runtime, domain, CORS, and TLS

| Environment key | Production value | Source/notes |
|---|---|---|
| `NODE_ENV` | `production` | Locked |
| `APP_ENVIRONMENT` | `production` | Locked; preview is rejected |
| `APP_RELEASE` | `v1.8.0` | Locked release label |
| `PAYMENT_MODE` | `live` | Locked; sandbox is rejected |
| `PORT` | `4000` | Internal API port |
| `PUBLIC_BASE_URL` | `https://fatukitchens.com` | Locked canonical origin |
| `COOKIE_DOMAIN` | `fatukitchens.com` | Locked production cookie scope |
| `ALLOWED_ORIGINS` | `https://fatukitchens.com,https://www.fatukitchens.com` | No preview origin |
| `PREVIEW_ACCESS_ENABLED` | `false` | Required |
| `PREVIEW_DEMO_PAYMENT_ENABLED` | `false` | Required; synthetic payment disabled |
| `REAL_VPS_PUBLIC_IP` | Provider-issued public IPv4 | Must not be either GoDaddy parking IP |
| `ACME_EMAIL` | `fatuskitchen1@gmail.com` | Caddy/Let's Encrypt notices |

The production Caddyfile already defines `fatukitchens.com`, permanently redirects `www.fatukitchens.com` to the apex, requests certificates automatically, and proxies `/api/*` and `/health` to NestJS.

### 4.2 PostgreSQL and Redis

| Environment key | Production value | Source/notes |
|---|---|---|
| `POSTGRES_DB` | `fatu_kitchen_production` | Must remain separate from preview |
| `POSTGRES_USER` | `fatu_prod` | Dedicated database principal |
| `POSTGRES_PASSWORD` | At least 48 random hexadecimal characters | Generate once; store securely |
| `DATABASE_URL` | `postgresql://fatu_prod:PASSWORD@postgres-production:5432/fatu_kitchen_production` | Must not contain `preview` |
| `REDIS_URL` | `redis://redis-production:6379/0` | Dedicated production container and DB 0 |
| `KITCHEN_QUEUE_NAME` | `fatu-production-kitchen-prep` | Must differ from preview |
| `PRINT_QUEUE_NAME` | `fatu-production-kitchen-print` | Must differ from preview |
| `QUEUE_CONCURRENCY` | `4` initially | Increase only after load observation |

Production volumes are explicitly named `fatu_kitchen_production_postgres` and `fatu_kitchen_production_redis`. Never run `docker compose down -v` against production.

### 4.3 Destination tax

| Environment key | Required production value |
|---|---|
| `ALLOW_STAGING_TAX_ESTIMATES` | `false` |
| `TAX_QUOTE_API_URL` | Live destination-tax provider endpoint |
| `TAX_QUOTE_API_KEY` | Live provider secret/API key |
| `STAGING_TAX_RATE_BPS` | Retained but ignored in production |

Before launch, verify the provider supports destination-based U.S. tax quotes and returns auditable jurisdiction/rate details. The platform must not fall back to the staging estimate in production.

### 4.4 Stripe

| Environment key | Required value/source |
|---|---|
| `STRIPE_SECRET_KEY` | Live secret beginning `sk_live_` |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Live key beginning `pk_live_` |
| `STRIPE_WEBHOOK_SECRET` | Signing secret beginning `whsec_` from the production endpoint |

Production webhook endpoint:

```text
https://fatukitchens.com/api/webhooks/stripe
```

Implemented success events:

- `payment_intent.succeeded`
- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`, if asynchronous methods are enabled

### 4.5 PayPal

| Environment key | Required value/source |
|---|---|
| `PAYPAL_CLIENT_ID` | Live PayPal application client ID |
| `PAYPAL_CLIENT_SECRET` | Live PayPal application secret |
| `PAYPAL_WEBHOOK_ID` | ID returned by the production webhook registration |
| `PAYPAL_API_BASE_URL` | `https://api-m.paypal.com` |

Production webhook endpoint and event:

```text
https://fatukitchens.com/api/webhooks/paypal
PAYMENT.CAPTURE.COMPLETED
```

### 4.6 Manual payment destinations

These values are locked and must appear exactly as shown:

```dotenv
ZELLE_PHONE=+1 (346) 625-7988
ZELLE_EMAIL=fatuskitchen1@gmail.com
CASH_APP_TAG='$fatuskitchen'
MANUAL_PAYMENT_EXPIRATION_HOURS=2
```

Single quotes around the Cash App tag preserve the literal dollar sign in environment parsing.

### 4.7 Authentication and session secrets

| Environment key | Required value |
|---|---|
| `STAFF_API_KEY` | Unique 64+ character random value |
| `CUSTOMER_JWT_SECRET` | Unique 64+ character random value |
| `GUEST_ACCESS_TOKEN_SECRET` | Unique 64+ character random value |
| `SESSION_SECRET` | Unique 64+ character random value |

Do not reuse one value across these fields.

### 4.8 Print bridge and monitoring

| Environment key | Required value/source |
|---|---|
| `PRINT_BRIDGE_URL` | Private HTTPS endpoint reachable by the worker, not a public unauthenticated URL |
| `PRINT_BRIDGE_TOKEN` | Strong bridge bearer token |
| `PRINT_DISPATCH_ENABLED` | `false` until physical acceptance; then `true` |
| `LOG_LEVEL` | `info` |
| `SENTRY_DSN` | Production monitoring DSN, or approved equivalent |

The bridge must honor `X-Idempotency-Key`, return a success response only after accepting the print job, and support Letter/A4, 4×6 thermal, and packing-slip payloads.

## 5. What the production validator blocks

Run:

```bash
./scripts/validate-production-env.sh .env.production
```

It fails closed when it detects:

- Any remaining `CHANGE_ME` placeholder.
- `APP_ENVIRONMENT` other than `production`.
- `PAYMENT_MODE` other than `live`.
- Preview access or synthetic preview payments enabled.
- Staging tax estimates enabled or missing live tax credentials.
- GoDaddy parking IP `15.197.148.33` or `3.33.130.190`.
- A database URL containing `preview` or not targeting `fatu_kitchen_production`.
- A Redis URL not using the dedicated production DB 0.
- Stripe keys without the `sk_live_` and `pk_live_` prefixes.
- PayPal API base other than `https://api-m.paypal.com`.
- Modified Zelle or Cash App identifiers.
- Incorrect canonical URL or cookie domain.

The validator checks configuration shape and known guardrails. It cannot prove that a secret is active; provider connectivity and signed webhook tests remain mandatory.

## 6. Archive verification and VPS installation

On the administrator computer, place the archive in the current directory and run:

```bash
printf '%s  %s\n' \
  '321118339f4af8a2760fb7ab49d5b669f0cd2316e3f5a34f150ce7cd0a69c951' \
  'Fatu_Kitchen_Launch_Release_v1.8.0.zip' | sha256sum -c -
```

Expected result:

```text
Fatu_Kitchen_Launch_Release_v1.8.0.zip: OK
```

Verify the SSH host key through the hosting-provider console, then upload:

```bash
scp Fatu_Kitchen_Launch_Release_v1.8.0.zip "$SSH_USER@$VPS_IP:/tmp/"
ssh "$SSH_USER@$VPS_IP"
```

On Ubuntu:

```bash
sudo apt-get update
sudo apt-get install -y unzip ca-certificates curl openssl dnsutils
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
sudo mkdir -p /opt/fatu-kitchen
sudo chown "$USER":"$USER" /opt/fatu-kitchen
unzip -q /tmp/Fatu_Kitchen_Launch_Release_v1.8.0.zip -d /opt/fatu-kitchen
cd /opt/fatu-kitchen/Fatu_Kitchen_Launch_Release_v1.8.0
cp .env.production.runtime.example .env.production
chmod 600 .env.production
```

Generate infrastructure and application secrets:

```bash
umask 077
DB_PASSWORD="$(openssl rand -hex 32)"
STAFF_API_KEY="$(openssl rand -hex 48)"
CUSTOMER_JWT_SECRET="$(openssl rand -hex 48)"
GUEST_ACCESS_TOKEN_SECRET="$(openssl rand -hex 48)"
SESSION_SECRET="$(openssl rand -hex 48)"

sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$DB_PASSWORD|" .env.production
sed -i "s|^DATABASE_URL=.*|DATABASE_URL=postgresql://fatu_prod:$DB_PASSWORD@postgres-production:5432/fatu_kitchen_production|" .env.production
sed -i "s|^STAFF_API_KEY=.*|STAFF_API_KEY=$STAFF_API_KEY|" .env.production
sed -i "s|^CUSTOMER_JWT_SECRET=.*|CUSTOMER_JWT_SECRET=$CUSTOMER_JWT_SECRET|" .env.production
sed -i "s|^GUEST_ACCESS_TOKEN_SECRET=.*|GUEST_ACCESS_TOKEN_SECRET=$GUEST_ACCESS_TOKEN_SECRET|" .env.production
sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=$SESSION_SECRET|" .env.production

unset DB_PASSWORD STAFF_API_KEY CUSTOMER_JWT_SECRET GUEST_ACCESS_TOKEN_SECRET SESSION_SECRET
```

Use a secure terminal editor to enter the real VPS IP and provider-issued tax, Stripe, PayPal, monitoring, and print-bridge values:

```bash
nano .env.production
grep -n 'CHANGE_ME' .env.production
./scripts/validate-production-env.sh .env.production
```

The `grep` command must produce no result; the validator must pass.

Configure the host firewall and the provider security group:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
sudo ufw status
```

Do not expose 3000, 4000, 4100, 5432, 6379, 8080, or the private print bridge publicly.

## 7. GoDaddy DNS cutover

In GoDaddy, open `fatukitchens.com` → DNS → Manage DNS. Change only the web-hosting records:

| Type | Name | Value | TTL | Action |
|---|---|---|---|---|
| A | `@` | `REAL_VPS_PUBLIC_IP` | 600 seconds or lowest available | Replace parking A record |
| CNAME | `www` | `@` | 600 seconds or lowest available | Create/retain; remove conflicting `www` A/AAAA |
| A/CNAME | `preview` | No production change recommended | Existing or remove after review | See note below |

Keep these untouched:

- `NS45.domaincontrol.com`
- `NS46.domaincontrol.com`
- MX records
- SPF, DKIM, and DMARC records
- Email-verification and unrelated TXT records

### Preview record decision

The v1.8.0 production Caddy configuration serves only the apex and `www`; it intentionally does not expose preview. Do **not** point `preview.fatukitchens.com` to the production VPS unless a single protected front proxy has first been configured to route it to an isolated preview stack with Basic Auth. The safe default for cutover is to leave preview unchanged or use the temporary protected tunnel from v1.7.1.

Verify DNS after saving:

```bash
dig +short @NS45.domaincontrol.com fatukitchens.com A
dig +short @NS46.domaincontrol.com fatukitchens.com A
dig +short @1.1.1.1 fatukitchens.com A
dig +short www.fatukitchens.com CNAME
```

Expected: the apex queries return the real VPS IP and `www` returns the apex CNAME.

## 8. Stop preview ingress and start production

If the preview stack is on the same VPS, preserve its volumes but stop its Caddy container so production can own ports 80/443:

```bash
cd /opt/fatu-kitchen/Fatu_Kitchen_Launch_Release_v1.7.1
docker compose -p fatu-preview --env-file .env.preview \
  -f docker-compose.preview.yml stop caddy-preview
```

Do not add `-v` to any stop/down operation.

Start production:

```bash
cd /opt/fatu-kitchen/Fatu_Kitchen_Launch_Release_v1.8.0
./scripts/validate-production-env.sh .env.production
./scripts/start-production-vps.sh
```

The startup script:

1. Rejects unsafe environment values.
2. Confirms preview Caddy is not holding public ports.
3. Starts dedicated production PostgreSQL and Redis.
4. Runs checksum-controlled migrations `001–009`.
5. Builds and starts NestJS, BullMQ, Next.js, and production Caddy.
6. Waits for API health.

Verify migration ledger and service health:

```bash
docker compose -p fatu-production --env-file .env.production \
  -f docker-compose.production.yml ps

docker compose -p fatu-production --env-file .env.production \
  -f docker-compose.production.yml exec -T postgres-production \
  psql -U fatu_prod -d fatu_kitchen_production -c \
  'SELECT version, checksum, applied_at FROM app_schema_migrations ORDER BY version;'

curl --fail http://127.0.0.1:4100/health
curl --fail --head http://127.0.0.1:3100/
```

The migration ledger must contain exactly nine successful entries, `001` through `009`. A previously applied migration whose checksum changed fails closed as drift.

Verify catalog activation:

```bash
docker compose -p fatu-production --env-file .env.production \
  -f docker-compose.production.yml exec -T postgres-production \
  psql -U fatu_prod -d fatu_kitchen_production -c \
  "SELECT count(*) AS active_products FROM catalog_products WHERE publication_status='ACTIVE'; SELECT count(*) AS active_variants FROM catalog_product_variants WHERE is_active=true;"
```

Expected: 16 active products and 64 active variants.

## 9. TLS and public verification

Caddy requests certificates automatically after the apex and `www` resolve to the VPS and ports 80/443 are reachable.

```bash
./scripts/verify-production.sh .env.production

curl --fail --head https://fatukitchens.com/
curl --fail https://fatukitchens.com/health
curl --head https://www.fatukitchens.com/

echo | openssl s_client \
  -connect fatukitchens.com:443 \
  -servername fatukitchens.com 2>/dev/null | \
  openssl x509 -noout -issuer -subject -dates -ext subjectAltName
```

Expected: valid HTTPS, successful health response, and permanent `www` redirect to `https://fatukitchens.com`.

## 10. Live gateway acceptance

After HTTPS works:

1. Register the Stripe and PayPal production webhook endpoints listed above.
2. Enter the returned signing secret/webhook ID in `.env.production`.
3. Revalidate and recreate the API/worker:

```bash
./scripts/validate-production-env.sh .env.production
docker compose -p fatu-production --env-file .env.production \
  -f docker-compose.production.yml up -d --force-recreate \
  api-production worker-production
```

Acceptance requirements:

- Valid signed success event confirms exactly one order.
- Invalid signature is rejected and creates no promotion/reservation.
- Replaying the same event creates no duplicate promotion, reservation, kitchen job, or print job.
- Standard order requires 100%; catering may confirm with the permitted 50% deposit when the total order qualifies.
- Green “Payment Confirmed” appears only after verified payment promotion.
- A controlled live order must satisfy the actual $160 rule; never bypass it for testing.

## 11. Manual payment acceptance

For a controlled qualifying manual-payment order:

- Confirm the customer sees only the verified Zelle and Cash App destinations.
- Require the order number in the payment memo.
- Confirm the intent remains pending and holds no inventory or capacity before staff verification.
- Staff must inspect the actual business account; screenshots/customer claims are not proof of settlement.
- Record transaction ID, amount, staff identity, timestamp, and decision.
- Underpayment remains on hold with no reservation.
- Overpayment requires a documented refund or credit disposition.
- Exact verified payment promotes once and then reserves capacity/enters the kitchen queue.

Blocking query—must return zero:

```sql
SELECT count(*)
FROM manual_payment_intents
WHERE status IN ('PENDING_MANUAL_VERIFICATION','UNDERPAID_PENDING_RESOLUTION')
  AND (reserve_inventory OR reserve_capacity);
```

## 12. Redis/outbox replay acceptance

During the scheduled acceptance window:

```bash
export ALLOW_PRODUCTION_QUEUE_DRILL=YES
./scripts/verify-redis-replay.sh
unset ALLOW_PRODUCTION_QUEUE_DRILL
```

Pass conditions:

- Redis returns `PONG` after worker restart.
- Unpublished outbox count does not increase.
- No unpublished outbox event has a persistent error.
- A controlled verified order creates exactly one kitchen record and one job per required print document.
- Restarting workers does not duplicate kitchen/print records.

## 13. Physical printer acceptance

Keep `PRINT_DISPATCH_ENABLED=false` while inspecting dry-run payloads. Test the actual printers and stock:

- Letter production ticket—no clipping.
- A4 production ticket—no clipping.
- 4×6 thermal label—legible and scannable.
- Customer packing slip—no internal secrets.
- Prominent red/high-contrast allergy alert appears **before** “Made to Your Satisfaction — Customer Kitchen Comments.”
- Allergy text and optional customer comments remain separate.
- Dish, tier, tray size, quantity, proteins, lot numbers, order number, ship date, and destination are correct.
- Failed prints are retryable and never duplicate a successful print.

Only after the physical test is signed:

```dotenv
PRINT_DISPATCH_ENABLED=true
```

Then recreate the worker:

```bash
docker compose -p fatu-production --env-file .env.production \
  -f docker-compose.production.yml up -d --force-recreate worker-production
```

## 14. Production backup

Before opening public traffic:

```bash
sudo mkdir -p /var/backups/fatu-kitchen
sudo chown "$USER":"$USER" /var/backups/fatu-kitchen
cd /opt/fatu-kitchen/Fatu_Kitchen_Launch_Release_v1.8.0
./scripts/backup-production.sh
```

Copy the `.dump` and `.sha256` files to owner-controlled encrypted off-host storage. Restore the dump into a disposable database and verify migration, catalog, and order counts. Never test restoration by overwriting the active database.

## 15. Final readiness audit

```bash
./scripts/production-readiness-audit.sh
```

Launch blockers include:

- Any failed or unprocessed paid webhook.
- Any verified payment missing a reservation or kitchen event.
- Any pending/underpaid manual intent holding inventory or capacity.
- Persistent unpublished outbox errors.
- Failed/stalled kitchen jobs.
- Missing, unreadable, or incorrectly ordered allergy warnings.
- Missing production backup/restore evidence.
- Invalid DNS, TLS, tax-provider, or printer configuration.

## 16. Chef Fatu final sign-off

Chef Fatu must review and sign `CHEF_FATU_GO_LIVE_SIGN_OFF.md`. At minimum, confirm:

- [ ] Real VPS and corrected DNS verified.
- [ ] SSL valid for apex and `www`.
- [ ] Production PostgreSQL/Redis isolated from preview.
- [ ] Synthetic preview payment disabled.
- [ ] Stripe/PayPal live signatures and duplicate replay passed.
- [ ] Zelle/Cash App no-reservation reconciliation passed.
- [ ] Redis/outbox replay passed.
- [ ] Letter/A4, 4×6, and packing-slip physical tests passed.
- [ ] Allergy alerts print ahead of customer comments.
- [ ] 16 products, 64 variants, tier prices, $160 rule, $50 shipping, two-half-tray rule, Potato Greens control, and address exclusions passed.
- [ ] Tuesday shipping and Sunday 12:00 PM Central cutoff passed.
- [ ] Backup and disposable restore drill completed.
- [ ] Incident owner, payment lead, kitchen lead, and technical lead assigned.

Public ordering opens only after Chef Fatu records **GO**, signs, dates, and timestamps the authorization.

## 17. First-hour observation

For the first four hours, review every 30 minutes:

- API availability, 5xx rate, and latency.
- Webhook failures, duplicates, signature failures, and processing delay.
- Oldest unpublished outbox event and failed/stalled BullMQ jobs.
- Kitchen queue age and print errors.
- Manual-payment intents and reservation status.
- Tax quote/address errors.
- CPU, memory, disk, PostgreSQL connections, Redis health, and backup status.

At **11:30 AM Central every Sunday**, review paid orders, kitchen capacity, allergy flags, packaging, addresses, and Potato Greens availability. At **12:00 PM `America/Chicago`**, the Tuesday dispatch window closes; later orders roll to the next eligible Tuesday unless staff explicitly accepts a documented rush exception.

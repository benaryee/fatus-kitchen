# Fatu Kitchen Production Cutover Runbook v1.8.0

This runbook replaces the GoDaddy parking target with a real owner-controlled VPS. It preserves the locked catalog and ordering rules. It never imports preview customers, orders, payments, Redis jobs, or synthetic-payment records into production.

## 1. Cutover prerequisites

- Real Ubuntu VPS public IPv4 address; it must not be GoDaddy parking IP `15.197.148.33` or `3.33.130.190`.
- SSH key access for a non-root sudo user.
- VPS/security-group ingress: TCP 22 from administrator IPs, TCP 80 and 443 globally, optional UDP 443. Do not expose PostgreSQL, Redis, API, storefront, or print-bridge ports.
- Live Stripe, PayPal, tax-provider, error-monitoring, and private print-bridge credentials.
- UPS operational account/process confirmed. Frozen orders dispatch Tuesdays; weekly cutoff is Sunday at 12:00 PM `America/Chicago`.
- A database backup destination under Fatu Kitchen-controlled credentials.

## 2. GoDaddy DNS records

During the cutover, create or edit only these web records:

| Type | Name | Value | TTL |
|---|---|---|---|
| A | `@` | `REAL_VPS_PUBLIC_IP` | 600 seconds or lowest available |
| CNAME | `www` | `@` | 600 seconds or lowest available |

Remove only conflicting A/AAAA/CNAME records for `@` and `www`. Keep `NS45.domaincontrol.com`, `NS46.domaincontrol.com`, MX, SPF, DKIM, DMARC, and other TXT records unchanged. Do not point either record to a GoDaddy parking IP.

## 3. Install the production host

From the administrator computer:

```bash
scp Fatu_Kitchen_Launch_Release_v1.8.0.zip ubuntu@REAL_VPS_PUBLIC_IP:/tmp/
ssh ubuntu@REAL_VPS_PUBLIC_IP
```

On the VPS:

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

Populate `.env.production` through the VPS secret manager or a secure editor. Generate unique database, staff, JWT, guest-token, session, and print-bridge secrets. Never reuse preview secrets. Replace every `CHANGE_ME` value and set `REAL_VPS_PUBLIC_IP`.

The following values are immutable cutover controls:

```dotenv
APP_ENVIRONMENT=production
PAYMENT_MODE=live
PREVIEW_ACCESS_ENABLED=false
PREVIEW_DEMO_PAYMENT_ENABLED=false
ALLOW_STAGING_TAX_ESTIMATES=false
PUBLIC_BASE_URL=https://fatukitchens.com
COOKIE_DOMAIN=fatukitchens.com
DATABASE_URL=postgresql://fatu_prod:...@postgres-production:5432/fatu_kitchen_production
REDIS_URL=redis://redis-production:6379/0
```

## 4. Preserve preview and isolate production

Take a preview backup if desired, then stop the preview proxy because only one service can own public ports 80/443:

```bash
cd /opt/fatu-kitchen/Fatu_Kitchen_Launch_Release_v1.7.1
docker compose -p fatu-preview --env-file .env.preview -f docker-compose.preview.yml stop caddy-preview
```

Do not run `docker compose down -v`; the `-v` option deletes volumes. Production uses project `fatu-production`, database `fatu_kitchen_production`, Redis DB 0, production queue names, and explicitly named production volumes. Preview remains in its separate project, database, Redis DB 1, queue names, and volumes.

## 5. Validate, migrate, build, and start

```bash
cd /opt/fatu-kitchen/Fatu_Kitchen_Launch_Release_v1.8.0
./scripts/validate-production-env.sh .env.production
./scripts/start-production-vps.sh
```

Migration execution is checksum-tracked. It creates a clean ledger and applies `001–009` once, in order. A changed previously applied migration fails closed as migration drift. Catalog activation remains exactly 16 dishes and 64 active variants.

Local validation before DNS:

```bash
curl --fail http://127.0.0.1:4100/health
curl --fail --head http://127.0.0.1:3100/
docker compose -p fatu-production --env-file .env.production -f docker-compose.production.yml ps
docker compose -p fatu-production --env-file .env.production -f docker-compose.production.yml logs --tail=200
```

## 6. Register live webhooks

Register the exact production endpoints only after local health passes:

- Stripe: `https://fatukitchens.com/api/webhooks/stripe`
- PayPal: `https://fatukitchens.com/api/webhooks/paypal`

Copy the resulting live webhook secret/ID into `.env.production`, rerun environment validation, and recreate API/worker containers:

```bash
docker compose -p fatu-production --env-file .env.production -f docker-compose.production.yml up -d --force-recreate api-production worker-production
```

Never use Stripe test keys, PayPal sandbox, preview synthetic payments, or preview webhook secrets in production.

## 7. DNS, ACME, and HTTPS cutover

After entering the GoDaddy records, run:

```bash
dig +short @NS45.domaincontrol.com fatukitchens.com A
dig +short @1.1.1.1 fatukitchens.com A
dig +short www.fatukitchens.com CNAME
./scripts/verify-production.sh .env.production
```

Caddy obtains and renews certificates automatically when DNS resolves to the VPS and ports 80/443 are reachable. Expected behavior: apex is HTTPS, `www` permanently redirects to apex, `/health` succeeds, and the certificate covers both names.

## 8. Controlled live acceptance order

Use a designated owner/staff card to place one legitimate qualifying order. Do not bypass the $160 minimum. Confirm:

1. Current server pricing is used.
2. Tax, $50 shipping, and optional tip contribute to the qualifying minimum.
3. Payment signature is verified and exactly one webhook event/promotion exists.
4. Only verified payment creates inventory and capacity reservations.
5. Exactly one kitchen queue record and four print jobs appear.
6. Production ticket prints the red allergy alert before customer kitchen comments.
7. Refund the acceptance order through the documented operational policy if it will not be fulfilled, and retain the audit evidence.

Create a pre-launch database backup and copy it off the VPS:

```bash
sudo mkdir -p /var/backups/fatu-kitchen
sudo chown "$USER":"$USER" /var/backups/fatu-kitchen
./scripts/backup-production.sh
```

The dump and its SHA-256 file must be copied to owner-controlled encrypted off-host storage. Restore it into a disposable database and verify order/catalog counts; never test restoration by overwriting the active production database.

## 9. Final activation

Complete `LIVE_PAYMENT_KITCHEN_PRINT_ACCEPTANCE.md`, run `production-readiness-audit.sh`, execute the owner sign-off sheet, and obtain Chef Fatu's written authorization. Do not announce ordering publicly until every blocking item is checked.

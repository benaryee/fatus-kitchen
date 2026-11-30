# Fatu Kitchen Preview Subdomain Go-Live Guide

**Target:** `https://preview.fatukitchens.com`  
**Owner review:** `https://preview.fatukitchens.com/owner-review`  
**Release source:** verified `Fatu_Kitchen_Launch_Release_v1.8.0.zip`  
**Release SHA-256:** `321118339f4af8a2760fb7ab49d5b669f0cd2316e3f5a34f150ce7cd0a69c951`  
**Prepared:** November 20, 2026

## 1. Recommended topology

Use a small dedicated preview VPS/public IP. This is the cleanest way to keep preview online after production launches:

| Hostname | Destination | Data |
|---|---|---|
| `preview.fatukitchens.com` | Dedicated preview VPS IP | Preview PostgreSQL, Redis DB 1, preview queues |
| `fatukitchens.com` | Production VPS IP | Production PostgreSQL, Redis DB 0, production queues |
| `www.fatukitchens.com` | CNAME to production apex | Production only |

The preview IP must not be GoDaddy parking IP `15.197.148.33` or `3.33.130.190`.

### Same-VPS warning

The packaged preview Caddy and production Caddy both bind ports 80/443. They cannot run simultaneously on one VPS. Preview may temporarily use the future production VPS while production is offline, but before production cutover you must either:

1. move preview to a separate VPS and change only the `preview` A record; or
2. replace both public proxies with one deliberately configured shared edge proxy that routes each hostname to isolated Docker networks.

The recommended operational path is option 1. It leaves the verified v1.8.0 production deployment untouched and avoids a proxy/network merge during launch week.

## 2. GoDaddy DNS record

In GoDaddy → `fatukitchens.com` → DNS → Manage DNS, add or replace only the preview record:

| Type | Name | Value | TTL |
|---|---|---|---|
| A | `preview` | `REAL_PREVIEW_VPS_PUBLIC_IP` | 600 seconds or lowest available |

Delete only a conflicting `preview` A, AAAA, or CNAME record. Do not change:

- `NS45.domaincontrol.com`
- `NS46.domaincontrol.com`
- apex `@` or `www` records during preview setup
- MX, SPF, DKIM, DMARC, or other email/TXT records

## 3. Verify and upload the release

On the administrator computer:

```bash
export PREVIEW_IP='REAL_PREVIEW_VPS_PUBLIC_IP'
export SSH_USER='ubuntu'

printf '%s  %s\n' \
  '321118339f4af8a2760fb7ab49d5b669f0cd2316e3f5a34f150ce7cd0a69c951' \
  'Fatu_Kitchen_Launch_Release_v1.8.0.zip' | sha256sum -c -

scp Fatu_Kitchen_Launch_Release_v1.8.0.zip \
  "$SSH_USER@$PREVIEW_IP:/tmp/"

ssh "$SSH_USER@$PREVIEW_IP"
```

Expected checksum result:

```text
Fatu_Kitchen_Launch_Release_v1.8.0.zip: OK
```

Verify the SSH host-key fingerprint against the hosting-provider console before accepting a new host key.

## 4. Install Docker and unpack preview

On the preview Ubuntu VPS:

```bash
sudo apt-get update
sudo apt-get install -y unzip ca-certificates curl openssl dnsutils
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"

sudo mkdir -p /opt/fatu-preview
sudo chown "$USER":"$USER" /opt/fatu-preview
unzip -q /tmp/Fatu_Kitchen_Launch_Release_v1.8.0.zip \
  -d /opt/fatu-preview

cd /opt/fatu-preview/Fatu_Kitchen_Launch_Release_v1.8.0
cp .env.preview.runtime.example .env.preview
chmod 600 .env.preview
```

## 5. Configure isolated preview secrets

Generate unique preview-only values:

```bash
umask 077
DB_PASSWORD="$(openssl rand -hex 32)"
STAFF_KEY="$(openssl rand -hex 48)"
JWT_SECRET="$(openssl rand -hex 48)"
GUEST_SECRET="$(openssl rand -hex 48)"
SESSION_SECRET="$(openssl rand -hex 48)"

sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$DB_PASSWORD|" .env.preview
sed -i "s|^DATABASE_URL=.*|DATABASE_URL=postgresql://fatu_preview:$DB_PASSWORD@postgres-preview:5432/fatu_kitchen_preview|" .env.preview
sed -i "s|^STAFF_API_KEY=.*|STAFF_API_KEY=$STAFF_KEY|" .env.preview
sed -i "s|^CUSTOMER_JWT_SECRET=.*|CUSTOMER_JWT_SECRET=$JWT_SECRET|" .env.preview
sed -i "s|^GUEST_ACCESS_TOKEN_SECRET=.*|GUEST_ACCESS_TOKEN_SECRET=$GUEST_SECRET|" .env.preview
sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=$SESSION_SECRET|" .env.preview

unset DB_PASSWORD STAFF_KEY JWT_SECRET GUEST_SECRET SESSION_SECRET
grep -n 'CHANGE_ME' .env.preview
```

The final `grep` must return nothing. Confirm these preview controls remain exactly:

```dotenv
APP_ENVIRONMENT=preview
PAYMENT_MODE=sandbox
PUBLIC_BASE_URL=https://preview.fatukitchens.com
COOKIE_DOMAIN=preview.fatukitchens.com
ALLOWED_ORIGINS=https://preview.fatukitchens.com
PREVIEW_ACCESS_ENABLED=true
PREVIEW_DEMO_PAYMENT_ENABLED=true
POSTGRES_DB=fatu_kitchen_preview
REDIS_URL=redis://redis-preview:6379/1
KITCHEN_QUEUE_NAME=fatu-preview-kitchen-prep
PRINT_QUEUE_NAME=fatu-preview-kitchen-print
PRINT_DISPATCH_ENABLED=false
```

Do not enter production Stripe, PayPal, tax, database, Redis, session, or print-bridge secrets in `.env.preview`.

## 6. Create Basic Auth credentials

Choose a strong owner-preview password and create a Caddy hash:

```bash
read -r -s -p 'Choose Chef Fatu preview password: ' PREVIEW_PASSWORD
echo
export PREVIEW_PASSWORD

export PREVIEW_BASIC_AUTH_HASH="$(
  docker run --rm caddy:2.9-alpine \
    caddy hash-password --plaintext "$PREVIEW_PASSWORD"
)"
```

Store only the hash for service recreation:

```bash
printf "PREVIEW_BASIC_AUTH_HASH='%s'\n" \
  "$PREVIEW_BASIC_AUTH_HASH" > .preview-auth.env
chmod 600 .preview-auth.env
```

For a future restart/new SSH session:

```bash
cd /opt/fatu-preview/Fatu_Kitchen_Launch_Release_v1.8.0
set -a
. ./.preview-auth.env
set +a
read -r -s -p 'Preview password for verification: ' PREVIEW_PASSWORD
echo
export PREVIEW_PASSWORD
```

Share the username `chef` and password with Chef Fatu separately. Do not send the password in the same message as the URL.

## 7. Open only required ports

Configure the hosting-provider security group and UFW:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
sudo ufw status
```

Do not expose PostgreSQL 5432, Redis 6379, API 4100, storefront 3100, or tunnel port 8080 publicly. The preview Compose file binds application diagnostic ports to loopback only.

## 8. Start preview

After the `preview` A record targets this VPS:

```bash
cd /opt/fatu-preview/Fatu_Kitchen_Launch_Release_v1.8.0
set -a
. ./.preview-auth.env
set +a

./scripts/start-preview-vps.sh
```

The stack starts:

- PostgreSQL 16 database `fatu_kitchen_preview`
- Redis 7 using DB 1 and preview-only queues
- migrations `001–009`
- NestJS preview API
- BullMQ preview worker
- Next.js storefront
- Caddy with automatic TLS and Basic Auth

Inspect service state and logs:

```bash
docker compose -p fatu-preview --env-file .env.preview \
  -f docker-compose.preview.yml ps

docker compose -p fatu-preview --env-file .env.preview \
  -f docker-compose.preview.yml logs --tail=200 \
  migrate-preview api-preview worker-preview storefront-preview caddy-preview
```

## 9. DNS, TLS, and Basic Auth verification

Verify authoritative and public DNS:

```bash
dig +short @NS45.domaincontrol.com preview.fatukitchens.com A
dig +short @NS46.domaincontrol.com preview.fatukitchens.com A
dig +short @1.1.1.1 preview.fatukitchens.com A
```

All should return the real preview VPS IP.

Verify local services:

```bash
curl --fail http://127.0.0.1:4100/health
curl --fail --head 'http://127.0.0.1:3100/'
```

Verify unauthenticated requests are blocked:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' \
  'https://preview.fatukitchens.com/'

curl -sS -o /dev/null -w '%{http_code}\n' \
  'https://preview.fatukitchens.com/owner-review'
```

Expected for both: `401`.

Verify authenticated requests:

```bash
curl --fail --user "chef:$PREVIEW_PASSWORD" --head \
  'https://preview.fatukitchens.com/'

curl --fail --user "chef:$PREVIEW_PASSWORD" --head \
  'https://preview.fatukitchens.com/owner-review'
```

Expected: successful HTTPS response. Verify certificate names and dates:

```bash
echo | openssl s_client \
  -connect preview.fatukitchens.com:443 \
  -servername preview.fatukitchens.com 2>/dev/null | \
  openssl x509 -noout -issuer -subject -dates -ext subjectAltName
```

The certificate must include `preview.fatukitchens.com`.

## 10. Isolation controls

Preview stays separate from production through all of the following:

| Control | Preview | Production |
|---|---|---|
| Compose project | `fatu-preview` | `fatu-production` |
| PostgreSQL database | `fatu_kitchen_preview` | `fatu_kitchen_production` |
| PostgreSQL volume | Preview project volume | `fatu_kitchen_production_postgres` |
| Redis | `redis-preview`, DB 1 | `redis-production`, DB 0 |
| Kitchen queue | `fatu-preview-kitchen-prep` | `fatu-production-kitchen-prep` |
| Print queue | `fatu-preview-kitchen-print` | `fatu-production-kitchen-print` |
| Payment mode | Sandbox/synthetic | Live verified gateways |
| Physical printing | Disabled | Enabled only after acceptance |
| Cookie scope | `preview.fatukitchens.com` | `fatukitchens.com` |
| CORS | Preview origin only | Apex and `www` only |
| Public access | Basic Auth + noindex | Public after owner sign-off |

Operational rules:

- Never restore a production database dump into preview.
- Never copy preview customers, orders, synthetic payment events, feedback, Redis keys, or print jobs into production.
- Never use production gateway/webhook, tax, JWT, staff, session, Redis, database, or print-bridge secrets in preview.
- Never promote preview Docker volumes into production.
- Preview feedback may be exported only as a human-readable review report; it is not an order/payment migration source.
- Basic Auth protects the storefront, owner-review page, API routes, and health route.
- Caddy sends `X-Robots-Tag: noindex, nofollow, noarchive`.

## 11. Chef Fatu owner walkthrough

Open:

```text
https://preview.fatukitchens.com
https://preview.fatukitchens.com/owner-review
```

Use Basic Auth username `chef` and the preview password.

### Storefront and catalog

- [ ] Homepage loads over HTTPS with no certificate warning.
- [ ] All 16 dishes appear with official menu images.
- [ ] Each dish exposes Mixed Meat/Seafood × Full/Half—64 total variants.
- [ ] Prices remain $230/$120 for Mixed Meat and $280/$150 for Seafood.
- [ ] Potato Greens displays its availability/contact notice and respects the configured availability state.
- [ ] Ingredient, allergen, and approximate public-reference nutrition disclosures appear.

### Cart and checkout

- [ ] One half tray is blocked by the two-half-tray-unit rule—even if shipping/tax/tip would bring the qualifying total above $160.
- [ ] Two half-tray units pass the half-tray rule.
- [ ] A cart whose qualifying total is below $160 cannot continue.
- [ ] Merchandise after discounts, destination tax, $50 shipping, and optional tip contribute to the qualifying minimum.
- [ ] Required Allergy Information cannot be blank; `NONE` is allowed when accurate.
- [ ] “Made to Your Satisfaction — Kitchen Comments” accepts heat, seasoning, texture, sauce, and preparation preferences.
- [ ] Sunday 12:00 PM `America/Chicago` cutoff assigns the correct Tuesday UPS dispatch window.
- [ ] Preview checkout clearly indicates no real card charge.

### Kitchen and tickets

- [ ] Synthetic preview payment creates a green confirmed state only inside preview.
- [ ] Preview order enters only the preview kitchen queue.
- [ ] Letter/A4 and 4×6 payloads show the prominent allergy warning before customer comments.
- [ ] Physical printing remains disabled.
- [ ] Staff advances the sample order through Confirmed → Preparing → Ready → Dispatched/Shipped → Completed.

### Reorder

- [ ] Before completion, the sample order is not eligible for fast reorder.
- [ ] After staff marks it Completed, “Reorder Last Order” appears for the returning/lookup customer.
- [ ] Reorder rebuilds a new cart using current variants and prices.
- [ ] Reorder reruns Potato Greens availability, half-tray, address, and $160 validation.

### Owner feedback

- [ ] `/owner-review` loads only after Basic Auth.
- [ ] Chef Fatu submits what should stay, change, or be added plus launch recommendation.
- [ ] A feedback reference/confirmation is returned.
- [ ] Feedback appears only in the preview database and is not copied into production.

## 12. Quick final command

With `PREVIEW_PASSWORD` exported:

```bash
./scripts/verify-preview.sh
```

Then open both URLs on Chef Fatu's phone using cellular data as an external-network check.

## 13. Transition when production launches

If preview has its own VPS, no proxy change is required. Keep `preview` pointed to the preview IP and point only `@`/`www` to the production IP.

If preview temporarily used the production VPS, stop `caddy-preview` before starting production Caddy:

```bash
docker compose -p fatu-preview --env-file .env.preview \
  -f docker-compose.preview.yml stop caddy-preview
```

Preview data remains preserved, but the public preview URL will be unavailable until it is moved to a separate VPS or placed behind a deliberately configured single shared edge proxy. Never run both packaged Caddy containers on the same host ports.

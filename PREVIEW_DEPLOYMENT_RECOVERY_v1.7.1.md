# Preview Deployment Recovery v1.7.1

`15.197.148.33` is a GoDaddy parking destination. It is not the VPS that runs this application. A ZIP file and DNS record cannot serve the application by themselves: obtain a real Ubuntu VPS/public ingress with SSH and Docker access, deploy the stack there, and point only the `preview` A record to that real IP.

The preview-only Compose stack in this release provides PostgreSQL 16, Redis 7, migrations and catalog data `001–009`, NestJS API, BullMQ worker, Next.js storefront, Caddy, Basic Auth, automatic HTTPS, and a loopback port for temporary tunneling. Preview uses sandbox/synthetic payment only, an isolated database, and disabled physical printing.

## Required GoDaddy record

| Type | Name | Value | TTL |
|---|---|---|---|
| A | `preview` | `REAL_VPS_PUBLIC_IP` | 600 seconds or lowest available |

Delete only a conflicting `preview` A or CNAME record. Do not use `15.197.148.33` for the custom application. Preserve apex, `www`, MX, TXT, and nameservers until production cutover is separately approved.

## Copy and install on a real Ubuntu VPS

Run locally, replacing the example SSH target:

```bash
scp Fatu_Kitchen_Launch_Release_v1.7.1.zip ubuntu@REAL_VPS_PUBLIC_IP:/tmp/
ssh ubuntu@REAL_VPS_PUBLIC_IP
```

Run on the VPS:

```bash
sudo apt-get update
sudo apt-get install -y unzip ca-certificates curl openssl
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
sudo mkdir -p /opt/fatu-kitchen
sudo chown "$USER":"$USER" /opt/fatu-kitchen
unzip -q /tmp/Fatu_Kitchen_Launch_Release_v1.7.1.zip -d /opt/fatu-kitchen
cd /opt/fatu-kitchen/Fatu_Kitchen_Launch_Release_v1.7.1
cp .env.preview.runtime.example .env.preview
```

Fill the preview secrets without putting literal credentials in shell history:

```bash
DB_PASSWORD="$(openssl rand -hex 24)"
STAFF_KEY="$(openssl rand -hex 32)"
JWT_SECRET="$(openssl rand -hex 32)"
GUEST_SECRET="$(openssl rand -hex 32)"
SESSION_SECRET="$(openssl rand -hex 32)"

sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$DB_PASSWORD|" .env.preview
sed -i "s|^DATABASE_URL=.*|DATABASE_URL=postgresql://fatu_preview:$DB_PASSWORD@postgres-preview:5432/fatu_kitchen_preview|" .env.preview
sed -i "s|^STAFF_API_KEY=.*|STAFF_API_KEY=$STAFF_KEY|" .env.preview
sed -i "s|^CUSTOMER_JWT_SECRET=.*|CUSTOMER_JWT_SECRET=$JWT_SECRET|" .env.preview
sed -i "s|^GUEST_ACCESS_TOKEN_SECRET=.*|GUEST_ACCESS_TOKEN_SECRET=$GUEST_SECRET|" .env.preview
sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=$SESSION_SECRET|" .env.preview
grep -n 'CHANGE_ME' .env.preview && echo 'STOP: replace remaining placeholders' || true

read -r -s -p 'Choose owner-preview password: ' PREVIEW_PASSWORD; echo
export PREVIEW_PASSWORD
export PREVIEW_BASIC_AUTH_HASH="$(docker run --rm caddy:2.9-alpine caddy hash-password --plaintext "$PREVIEW_PASSWORD")"
```

Open only SSH, HTTP, and HTTPS at the host firewall/security group:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
```

Do not expose ports 3100, 4100, 5432, 6379, or 8080 publicly. They bind internally or to loopback.

## Migrate, seed, build, and start

```bash
./scripts/start-preview-vps.sh
```

That command builds the storefront/API/worker, starts isolated PostgreSQL and Redis, applies `001_core_schema.sql` followed by `002–009` in order, loads the catalog data contained in those migrations, starts the queues, and waits for API health.

Inspect status and logs:

```bash
docker compose -p fatu-preview --env-file .env.preview -f docker-compose.preview.yml ps
docker compose -p fatu-preview --env-file .env.preview -f docker-compose.preview.yml logs --tail=200 migrate-preview api-preview worker-preview storefront-preview caddy-preview
```

## Verify before DNS

```bash
curl --fail --show-error http://127.0.0.1:4100/health
curl --fail --head 'http://127.0.0.1:3100/owner-review?release=v1.7.1'
curl --fail --user "chef:$PREVIEW_PASSWORD" --head 'http://127.0.0.1:8080/owner-review?release=v1.7.1'
```

An unauthenticated request to port 8080 should return `401`; authenticated requests should reach the preview page.

## Verify DNS and SSL

After changing GoDaddy, both authoritative and public resolvers must return the real VPS address:

```bash
dig +short @NS45.domaincontrol.com preview.fatukitchens.com A
dig +short @1.1.1.1 preview.fatukitchens.com A
```

Caddy obtains the certificate automatically after DNS resolves to the VPS and inbound ports 80/443 are reachable. Then run:

```bash
curl --fail --user "chef:$PREVIEW_PASSWORD" --head \
  'https://preview.fatukitchens.com/owner-review?release=v1.7.1'
./scripts/verify-preview.sh
```

Share the HTTPS URL plus the `chef` username and preview password with Chef Fatu in separate messages. Do not share server, database, or API secrets.

## Immediate temporary shareable tunnel

After local health checks pass, run this in a second SSH session even while DNS is propagating:

```bash
cd /opt/fatu-kitchen/Fatu_Kitchen_Launch_Release_v1.7.1
docker run --rm --network fatu-preview_default cloudflare/cloudflared:latest \
  tunnel --no-autoupdate --url http://caddy-preview:8080
```

Cloudflared prints a temporary `https://...trycloudflare.com` URL. Append `/owner-review?release=v1.7.1`. The same `chef` Basic Auth credentials protect it. The link lasts only while that command runs and is suitable for a short owner walkthrough, not production.

If a public tunnel is unavailable, an SSH port forward confirms health from the operator's computer, but is not independently shareable:

```bash
ssh -L 8080:127.0.0.1:8080 ubuntu@REAL_VPS_PUBLIC_IP
```

Then open `http://localhost:8080/owner-review?release=v1.7.1` and use the preview credentials.

## Restart after logout or reboot

Docker services restart automatically. The Basic Auth hash is required if Compose must be recreated:

```bash
cd /opt/fatu-kitchen/Fatu_Kitchen_Launch_Release_v1.7.1
read -r -s -p 'Owner-preview password: ' PREVIEW_PASSWORD; echo
export PREVIEW_PASSWORD
export PREVIEW_BASIC_AUTH_HASH="$(docker run --rm caddy:2.9-alpine caddy hash-password --plaintext "$PREVIEW_PASSWORD")"
./scripts/start-preview-vps.sh
```

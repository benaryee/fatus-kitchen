# Fatu Kitchen Operator Handoff Checklist

**Purpose:** Safely operate the preview and production VPS environments without port conflicts or data crossover.  
**Release:** v1.8.0; verified archive and SHA-256 remain unchanged.

## 1. Choose the host topology

### Recommended: separate VPSs

- [ ] `preview.fatukitchens.com` points to the dedicated preview VPS IP.
- [ ] `fatukitchens.com` and `www.fatukitchens.com` point to the production VPS IP.
- [ ] Preview and production each own their own ports 80/443.
- [ ] No shared PostgreSQL volume, Redis volume, environment file, secrets, queues, or print bridge.

### Temporary: preview uses the future production VPS

- [ ] Production Caddy is not running while `caddy-preview` owns ports 80/443.
- [ ] Before production starts, stop preview Caddy without deleting preview volumes:

```bash
docker compose -p fatu-preview --env-file .env.preview \
  -f docker-compose.preview.yml stop caddy-preview
```

- [ ] Never add `-v` to this command.
- [ ] Confirm ports 80/443 are free before starting production Caddy.
- [ ] Move preview to a separate VPS or deliberately configure one shared edge proxy before expecting both hostnames to remain public on one machine.

## 2. Port 80/443 guard

Only one packaged Caddy container may bind public ports 80/443 on a VPS.

Before starting either environment:

```bash
sudo ss -lntp | grep -E ':(80|443)[[:space:]]' || true
docker ps --format 'table {{.Names}}\t{{.Ports}}' | grep -E 'caddy|0\.0\.0\.0:(80|443)' || true
```

Before production start:

```bash
docker ps --format '{{.Names}}' | grep -E 'caddy-preview|fatu-preview.*caddy' && \
  echo 'STOP: preview Caddy still owns public ports' || \
  echo 'Preview Caddy is not running'
```

Pass condition: no preview proxy is bound to public 80/443 when production Caddy starts.

## 3. Environment boundary

| Control | Preview | Production |
|---|---|---|
| Compose project | `fatu-preview` | `fatu-production` |
| Database | `fatu_kitchen_preview` | `fatu_kitchen_production` |
| Redis | `redis-preview:6379/1` | `redis-production:6379/0` |
| Kitchen queue | `fatu-preview-kitchen-prep` | `fatu-production-kitchen-prep` |
| Print queue | `fatu-preview-kitchen-print` | `fatu-production-kitchen-print` |
| Payment mode | `sandbox` | `live` |
| Synthetic payment | Enabled | Forbidden |
| Physical print dispatch | Disabled | Enabled only after printer acceptance |
| Cookie domain | `preview.fatukitchens.com` | `fatukitchens.com` |
| CORS | Preview origin only | Apex and `www` only |
| Public access | Basic Auth and noindex | Public after owner sign-off |

## 4. No-crossover checklist

- [ ] Never copy preview orders, customers, payment events, feedback records, kitchen jobs, print jobs, or Redis keys into production.
- [ ] Never restore a production database backup into preview.
- [ ] Never use preview database/Redis volumes to initialize production.
- [ ] Never place live Stripe, PayPal, tax-provider, session, JWT, staff, database, Redis, or print-bridge credentials in `.env.preview`.
- [ ] Never place synthetic-preview flags or preview origins in `.env.production`.
- [ ] Preview feedback may be exported only as a human-readable review report—not as production order/payment data.
- [ ] Preview manual-payment screens are demonstrations only; they must not reserve production inventory or kitchen capacity.
- [ ] Production validator passes before production startup.

Production guard values:

```dotenv
APP_ENVIRONMENT=production
PAYMENT_MODE=live
PREVIEW_ACCESS_ENABLED=false
PREVIEW_DEMO_PAYMENT_ENABLED=false
DATABASE_URL=.../fatu_kitchen_production
REDIS_URL=redis://redis-production:6379/0
```

Preview isolation values:

```dotenv
APP_ENVIRONMENT=preview
PAYMENT_MODE=sandbox
PREVIEW_ACCESS_ENABLED=true
PREVIEW_DEMO_PAYMENT_ENABLED=true
DATABASE_URL=.../fatu_kitchen_preview
REDIS_URL=redis://redis-preview:6379/1
PRINT_DISPATCH_ENABLED=false
```

## 5. Exact inputs required to deploy preview

Provide or confirm:

- [ ] Dedicated preview VPS public IPv4 address—or written confirmation that preview is temporarily using the future production VPS.
- [ ] SSH username, SSH port if not 22, and verified host-key fingerprint.
- [ ] SSH private key available to the deployment operator. Do not paste the private key into chat.
- [ ] Ubuntu version and confirmation the SSH user has sudo access.
- [ ] Hosting-provider firewall/security-group access.
- [ ] GoDaddy DNS access or an authorized person ready to create `A preview → PREVIEW_VPS_IP`.
- [ ] Preview Basic Auth password—or authorization for the operator to generate one and share it securely.
- [ ] ACME contact email; default is `fatuskitchen1@gmail.com`.
- [ ] Confirmation that ports 80/443 are available.
- [ ] Confirmation that no production secrets will be used in preview.
- [ ] Decision: permanent `preview.fatukitchens.com` or temporary tunnel URL.

## 6. Exact inputs required to deploy production

Provide or confirm:

- [ ] Real production VPS public IPv4 address; not GoDaddy parking IP `15.197.148.33` or `3.33.130.190`.
- [ ] Production SSH username, port, verified host-key fingerprint, and sudo access.
- [ ] SSH private key available securely to the operator.
- [ ] GoDaddy DNS access for `A @ → PRODUCTION_VPS_IP` and `CNAME www → @`.
- [ ] Live Stripe secret/publishable keys and production webhook signing secret.
- [ ] Live PayPal client ID/secret and production webhook ID.
- [ ] Live destination-tax provider URL and API key.
- [ ] Private print-bridge URL/token and confirmed printer models.
- [ ] Owner-controlled encrypted off-host backup destination.
- [ ] Monitoring/error-reporting DSN and notification recipients.
- [ ] Named technical, payment, kitchen, and incident leads.
- [ ] Chef Fatu's availability for final GO/NO-GO authorization.

Never send these secrets in ordinary chat or email. Enter them directly into the VPS secret file/provider secret manager.

## 7. Preview readiness check

```bash
docker compose -p fatu-preview --env-file .env.preview \
  -f docker-compose.preview.yml ps

curl -sS -o /dev/null -w '%{http_code}\n' \
  https://preview.fatukitchens.com/

curl --fail --user "chef:$PREVIEW_PASSWORD" --head \
  https://preview.fatukitchens.com/

curl --fail --user "chef:$PREVIEW_PASSWORD" --head \
  https://preview.fatukitchens.com/owner-review
```

Expected: unauthenticated request returns `401`; authenticated requests succeed over HTTPS.

## 8. Production start guard

Run only after preview Caddy is absent from public ports:

```bash
cd /opt/fatu-kitchen/Fatu_Kitchen_Launch_Release_v1.8.0
./scripts/validate-production-env.sh .env.production
./scripts/start-production-vps.sh
```

Stop immediately if the script reports preview Caddy, an unsafe IP, sandbox keys, preview flags, database/Redis crossover, or placeholders.

## 9. Final operator declaration

- [ ] I verified whether preview and production use separate hosts.
- [ ] I verified ownership of ports 80/443.
- [ ] I verified separate environment files, secrets, databases, Redis instances/namespaces, queues, cookies, and CORS origins.
- [ ] I verified no preview data was copied to production.
- [ ] I retained the verified v1.8.0 archive and SHA-256 unchanged.
- [ ] I recorded the cutover timestamp, operator, host IPs, and evidence location.

Operator: ____________________  Date/time: ____________________

Preview VPS IP: ____________________  Production VPS IP: ____________________

Result: READY / BLOCKED  Notes: ____________________________________________

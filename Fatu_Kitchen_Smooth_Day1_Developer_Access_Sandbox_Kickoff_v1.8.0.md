# Fatu's Kitchen - Smooth Day-1 Developer Access & Sandbox Kickoff Guide

**Release:** v1.8.0  
**Archive:** `Fatu_Kitchen_Launch_Release_v1.8.0.zip`  
**Expected SHA-256:** `321118339f4af8a2760fb7ab49d5b669f0cd2316e3f5a34f150ce7cd0a69c951`  
**Sandbox:** `fatu-preview` / `fatu_kitchen_preview` / Redis DB 1 / sandbox payments / printing disabled

## 1. Copy-paste developer welcome and access brief

**Subject: Fatu's Kitchen v1.8.0 - Developer Sandbox Access and Day-1 Start**

Welcome to the Fatu's Kitchen project. You are being given full technical access to the isolated development and preview environment so you can inspect the complete codebase, build and test changes, run migrations, review logs, query the preview database, inspect Redis/BullMQ queues, and operate the sandbox stack without touching production.

Your Day-1 access includes:

- The owner-controlled private Git repository containing the complete Next.js storefront, NestJS/TypeScript API, PostgreSQL migrations, Redis/BullMQ workers, Docker Compose files, Caddy configuration, catalog/media assets, tests, scripts and runbooks.
- SSH access to the sandbox Ubuntu VPS, including Docker/Compose, container logs, `fatu_kitchen_preview`, the preview Redis service using DB 1, and preview queue inspection.
- The protected preview site and `/owner-review?release=v1.8.0` route.
- Sandbox/synthetic payment and tax configuration only. Physical printing remains disabled with `PRINT_DISPATCH_ENABLED=false`.
- The v1.8.0 release archive and all developer, client, hosting, launch and sandbox-control documentation.

Before using the release archive, run:

```bash
sha256sum Fatu_Kitchen_Launch_Release_v1.8.0.zip
```

The only accepted result is:

```text
321118339f4af8a2760fb7ab49d5b669f0cd2316e3f5a34f150ce7cd0a69c951  Fatu_Kitchen_Launch_Release_v1.8.0.zip
```

Stop and notify the owner if the checksum differs.

Use the following change workflow:

1. Start from the current `staging` branch.
2. Create a focused branch using `feature/<short-name>`, `fix/<short-name>`, or `chore/<short-name>`.
3. Make small, reviewable commits with tests and updated documentation.
4. Push your branch and open a pull request into `staging`.
5. Include the issue, change summary, tests, screenshots or API evidence, migration/environment impact, locked-rule impact, rollback instructions and any owner decision required.
6. Do not push directly to `main`, force-push protected branches, use production secrets, copy real production data into sandbox, or deploy to production.

The following business rules are locked and cannot be changed without written owner approval: the 16 dishes and 64 active variants; $230/$120 Mixed Meat and $280/$150 Seafood pricing; minimum two Half Tray units; the strict $160 qualifying minimum; $50 Tuesday UPS shipping; Sunday 12:00 PM `America/Chicago` cutoff; contiguous-U.S. restrictions; Potato Greens availability check; required allergy input; allergy warnings before customer comments; manual Zelle/Cash App verification before capacity reservation; payment verification; food traceability; printing gates; and completed-order-only reorder with live revalidation.

Production remains owner-controlled. The owner retains production SSH keys, GoDaddy/DNS access, live payment/tax/print credentials, production database and Redis credentials, backup encryption keys, final merge/deploy approval and public-ordering authorization.

Please complete the Day-1 smoke check below, then send back:

- Git commit checked out
- `npm test`, `npm run typecheck`, and `npm run build` results
- Preview container status
- API health result
- Database name and Redis DB isolation confirmation
- Protected preview URL result
- Any blockers, without including secrets in the report

## 2. Developer Day-1 access and sandbox bring-up

Replace angle-bracket placeholders locally. Do not paste secrets into tickets, chat, Git or retained shell commands.

### A. Verify SSH and Git access

```bash
ssh -o IdentitiesOnly=yes -i ~/.ssh/<SANDBOX_KEY> <SANDBOX_USER>@<SANDBOX_HOST>

git ls-remote <REPO_SSH_URL> HEAD
git clone <REPO_SSH_URL> fatu-kitchen
cd fatu-kitchen
git checkout staging
git pull --ff-only origin staging
git status --short --branch
git rev-parse HEAD
```

Expected: SSH succeeds with the developer's named key, the private repository is readable, and `staging` is clean and current.

### B. Verify the canonical release archive

```bash
cd /path/to/the/archive
sha256sum Fatu_Kitchen_Launch_Release_v1.8.0.zip
```

Expected SHA-256:

```text
321118339f4af8a2760fb7ab49d5b669f0cd2316e3f5a34f150ce7cd0a69c951
```

Keep the archive unchanged. Git changes must start from the imported/tagged baseline and become a new release candidate.

### C. Confirm host prerequisites

```bash
uname -a
docker version
docker compose version
git --version
node --version
npm --version
df -h
free -h
```

The release expects Docker Compose v2. Host-based validation expects Node.js 22+ and npm 10+.

### D. Prepare the isolated preview environment

```bash
cd ~/fatu-kitchen
cp .env.preview.runtime.example .env.preview
chmod 600 .env.preview
```

Receive preview secrets through the approved secret manager and populate `.env.preview`. Then verify the non-secret isolation markers:

```bash
grep -E '^(APP_ENVIRONMENT|PAYMENT_MODE|PREVIEW_DEMO_PAYMENT_ENABLED|POSTGRES_DB|REDIS_URL|KITCHEN_QUEUE_NAME|PRINT_QUEUE_NAME|PRINT_DISPATCH_ENABLED)=' .env.preview

if grep -q 'CHANGE_ME' .env.preview; then
  echo 'BLOCKED: Replace every CHANGE_ME value before startup.'
  exit 1
fi
```

Required values:

```text
APP_ENVIRONMENT=preview
PAYMENT_MODE=sandbox
PREVIEW_DEMO_PAYMENT_ENABLED=true
POSTGRES_DB=fatu_kitchen_preview
REDIS_URL=redis://redis-preview:6379/1
KITCHEN_QUEUE_NAME=fatu-preview-kitchen-prep
PRINT_QUEUE_NAME=fatu-preview-kitchen-print
PRINT_DISPATCH_ENABLED=false
```

### E. Create the preview Basic Auth hash without placing the password in shell history

```bash
read -rsp 'Preview password: ' PREVIEW_PASSWORD
printf '\n'
export PREVIEW_PASSWORD
export PREVIEW_BASIC_AUTH_HASH="$(docker run --rm caddy:2.9-alpine caddy hash-password --plaintext "$PREVIEW_PASSWORD")"
test -n "$PREVIEW_BASIC_AUTH_HASH" && echo 'Preview Basic Auth hash ready.'
```

Use username `chef`. Deliver the password separately from the URL.

### F. Install, test and build

```bash
npm ci
npm run catalog:sync
npm test
npm run typecheck
npm run build
```

The v1.8.0 baseline recorded 56/56 passing tests. Investigate any difference before feature work begins.

### G. Start the sandbox stack

```bash
./scripts/start-preview-vps.sh
```

Equivalent direct command for diagnosis:

```bash
docker compose \
  -p fatu-preview \
  --env-file .env.preview \
  -f docker-compose.preview.yml \
  up -d --build
```

Expected services: `postgres-preview`, `redis-preview`, `migrate-preview`, `api-preview`, `worker-preview`, `storefront-preview`, and `caddy-preview`.

### H. Run the Day-1 smoke checks

```bash
PREVIEW_COMPOSE='docker compose -p fatu-preview --env-file .env.preview -f docker-compose.preview.yml'

$PREVIEW_COMPOSE ps
$PREVIEW_COMPOSE ps --status running

curl -fsS http://127.0.0.1:4100/health
curl -fsSI http://127.0.0.1:3100/
curl -fsSI -u "chef:${PREVIEW_PASSWORD}" \
  'http://127.0.0.1:8080/owner-review?release=v1.8.0'

$PREVIEW_COMPOSE exec -T postgres-preview \
  psql -U fatu_preview -d fatu_kitchen_preview \
  -Atc 'select current_database();'

$PREVIEW_COMPOSE exec -T redis-preview redis-cli -n 1 ping
$PREVIEW_COMPOSE exec -T redis-preview redis-cli INFO keyspace

$PREVIEW_COMPOSE exec -T api-preview sh -lc \
  'printf "%s\n" \
  "APP_ENVIRONMENT=$APP_ENVIRONMENT" \
  "PAYMENT_MODE=$PAYMENT_MODE" \
  "POSTGRES_DB=$POSTGRES_DB" \
  "REDIS_URL=$REDIS_URL" \
  "PREVIEW_DEMO_PAYMENT_ENABLED=$PREVIEW_DEMO_PAYMENT_ENABLED" \
  "PRINT_DISPATCH_ENABLED=$PRINT_DISPATCH_ENABLED"'
```

Expected:

- API health succeeds.
- PostgreSQL prints `fatu_kitchen_preview`.
- Redis DB 1 returns `PONG`; jobs use only `fatu-preview-*` queue names.
- Environment shows `preview`, `sandbox`, demo payments `true`, and physical printing `false`.
- Protected owner-review returns HTTP 2xx/3xx with valid Basic Auth.

If public preview DNS is active:

```bash
curl -fsSI -u "chef:${PREVIEW_PASSWORD}" 'https://preview.fatukitchens.com/'
curl -fsSI -u "chef:${PREVIEW_PASSWORD}" \
  'https://preview.fatukitchens.com/owner-review?release=v1.8.0'
```

**Release note:** the unchanged v1.8.0 helper scripts may print an informational URL containing `release=v1.7.1`. Use `release=v1.8.0` for this handoff; the query parameter does not require changing the canonical ZIP.

### I. Check logs only if a service is unhealthy

```bash
$PREVIEW_COMPOSE ps
$PREVIEW_COMPOSE logs --tail=150 postgres-preview redis-preview
$PREVIEW_COMPOSE logs --tail=150 migrate-preview api-preview
$PREVIEW_COMPOSE logs --tail=150 worker-preview storefront-preview caddy-preview
```

Never use `docker compose down -v`, Redis `FLUSHDB`/`FLUSHALL`, volume pruning, or destructive migration commands.

### J. Create the first working branch

```bash
git checkout staging
git pull --ff-only origin staging
git checkout -b feature/day1-sandbox-verification

# Add only an approved first change or non-secret verification note.
git status
git add <APPROVED_FILES>
git commit -m 'chore: record Day-1 sandbox verification'
git push -u origin feature/day1-sandbox-verification
```

Open a pull request to `staging`. Never commit `.env.preview`, private keys, passwords, tokens, database dumps, customer data or unredacted logs.

## 3. Owner Day-1 access readiness checklist

### Grant/share immediately

- [ ] Owner-controlled private Git repository with imported/tagged v1.8.0 baseline and `staging` branch.
- [ ] Developer's named Git account invited with write access, not owner/admin access.
- [ ] Protected `main`, required CI, pull-request review and no-force-push rules.
- [ ] Isolated Ubuntu sandbox VPS under the owner's cloud account.
- [ ] Developer SSH public key registered; no shared owner private key or password.
- [ ] Sandbox hostname/IP, SSH username and repository SSH URL.
- [ ] `.env.preview.runtime.example` plus preview-only secrets through a password manager/secret vault.
- [ ] Preview Basic Auth password separately from the preview URL.
- [ ] Sandbox/test payment and tax credentials only.
- [ ] Verified release ZIP and SHA-256 through owner-controlled storage.
- [ ] Developer Handoff PDF, client/operator handoff documents and release runbooks.
- [ ] First issue/backlog item, acceptance criteria and owner contact channel.
- [ ] Written reminder that `PRINT_DISPATCH_ENABLED=false` is mandatory in sandbox.

### Retain exclusively with the owner and Chef Fatu

- [ ] Production SSH keys, root recovery and cloud-account ownership.
- [ ] GoDaddy login, MFA/recovery codes, nameserver and DNS authority.
- [ ] Live Stripe/PayPal keys, webhook secrets, settlement/refund control and recovery.
- [ ] Zelle/Cash App login, banking credentials and financial statements.
- [ ] Production tax, print-bridge, PostgreSQL and Redis secrets.
- [ ] `.env.production`, backup encryption keys and off-host backup custody.
- [ ] Final `main` merge, production deployment, print enablement and public-ordering approval.

### Receive by the end of Day 1

- [ ] Developer identity, Git account and SSH public-key fingerprint recorded.
- [ ] Repository commit/tag and archive SHA-256 verified.
- [ ] 56/56 baseline tests, typecheck and build confirmed or discrepancy documented.
- [ ] All preview containers healthy.
- [ ] `fatu_kitchen_preview`, Redis DB 1 and `fatu-preview-*` queues confirmed.
- [ ] Synthetic/sandbox payments confirmed; physical printing confirmed disabled.
- [ ] Protected preview and owner-review routes confirmed.
- [ ] First pull request to `staging` opened successfully.
- [ ] Any blocker assigned an owner and target resolution time.

## Day-1 success definition

Day 1 is complete when the developer can clone the full owner-controlled repository, reproduce the verified baseline, operate the isolated preview stack, inspect its logs/database/queues, access the protected preview experience, and submit a clean pull request to `staging` - with no production credentials, data, DNS, payment accounts or deployment authority exposed.

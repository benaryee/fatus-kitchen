import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
const read = (path: string) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('production runtime template is live-only and preserves verified manual destinations', async () => {
  const env = await read('.env.production.runtime.example');
  for (const value of [
    'APP_ENVIRONMENT=production',
    'PAYMENT_MODE=live',
    'PREVIEW_ACCESS_ENABLED=false',
    'PREVIEW_DEMO_PAYMENT_ENABLED=false',
    'ALLOW_STAGING_TAX_ESTIMATES=false',
    'ZELLE_PHONE=+1 (346) 625-7988',
    'ZELLE_EMAIL=fatuskitchen1@gmail.com',
    "CASH_APP_TAG='$fatuskitchen'",
  ])
    assert.match(env, new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(env, /fatu_kitchen_production/);
  assert.match(env, /redis-production:6379\/0/);
});

test('production compose isolates durable data and excludes preview services', async () => {
  const compose = await read('docker-compose.production.yml');
  for (const service of [
    'postgres-production',
    'redis-production',
    'migrate-production',
    'api-production',
    'worker-production',
    'storefront-production',
    'caddy-production',
  ])
    assert.match(compose, new RegExp(service));
  for (const volume of ['fatu_kitchen_production_postgres', 'fatu_kitchen_production_redis'])
    assert.match(compose, new RegExp(volume));
  assert.doesNotMatch(compose, /api-preview|worker-preview|storefront-preview|caddy-preview/);
});

test('production proxy covers apex and www without exposing preview', async () => {
  const caddy = await read('deploy/caddy/Caddyfile.production');
  assert.match(caddy, /fatukitchens\.com/);
  assert.match(caddy, /www\.fatukitchens\.com/);
  assert.match(caddy, /redir https:\/\/fatukitchens\.com/);
  assert.doesNotMatch(caddy, /preview\.fatukitchens\.com/);
});

test('production migrations are ordered and checksum tracked', async () => {
  const migration = await read('scripts/migrate-production-container.sh');
  assert.match(migration, /app_schema_migrations/);
  assert.match(migration, /sha256sum/);
  const positions = [
    '001_core_schema.sql',
    '002_menu_catalog_and_manual_payments.sql',
    '009_reorder_and_owner_feedback_v1_7.sql',
  ].map((name) => migration.indexOf(name));
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual(
    [...positions].sort((a, b) => a - b),
    positions,
  );
});

test('production guard rejects parking addresses and keeps optional gateways fail closed', async () => {
  const guard = await read('scripts/validate-production-env.sh');
  assert.match(guard, /15\.197\.148\.33/);
  assert.match(guard, /3\.33\.130\.190/);
  assert.match(guard, /PREVIEW_DEMO_PAYMENT_ENABLED false/);
  assert.match(guard, /STRIPE_ENABLED/);
  assert.match(guard, /PAYPAL_ENABLED/);
  assert.match(guard, /enabled STRIPE_SECRET_KEY is not live-mode/);
  assert.match(guard, /PAYPAL_API_BASE_URL https:\/\/api-m\.paypal\.com/);
});

test('payment, queue, and email acceptance keeps allergy warning first', async () => {
  const [acceptance, payload] = await Promise.all([
    read('LIVE_PAYMENT_KITCHEN_PRINT_ACCEPTANCE.md'),
    read('apps/worker/src/order-notification.ts'),
  ]);
  assert.match(acceptance, /PENDING_MANUAL_VERIFICATION/);
  assert.match(acceptance, /reserves no inventory\/capacity/);
  assert.match(acceptance, /Redis\/outbox replay/);
  assert.match(acceptance, /Allergy block.*before “Made to Your Satisfaction/s);
  assert.ok(payload.indexOf('ALLERGY INFORMATION') < payload.indexOf('Made to Your Satisfaction'));
});

test('cutover and owner sign-off preserve locked order rules', async () => {
  const [runbook, signoff, monitoring] = await Promise.all([
    read('PRODUCTION_CUTOVER_RUNBOOK_v1.8.0.md'),
    read('CHEF_FATU_GO_LIVE_SIGN_OFF.md'),
    read('FIRST_WEEK_MONITORING_PLAN.md'),
  ]);
  for (const token of ['16 dishes', '64 active variants', '$160', '$50', 'Sunday 12:00 PM'])
    assert.match(
      `${runbook}\n${signoff}\n${monitoring}`,
      new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
    );
  assert.match(monitoring, /America\/Chicago/);
  assert.match(signoff, /Fatu Rimbert/);
});

test('all production cutover artifacts are packaged', async () => {
  for (const path of [
    '.env.production.runtime.example',
    'docker-compose.production.yml',
    'deploy/caddy/Caddyfile.production',
    'scripts/start-production-vps.sh',
    'scripts/verify-production.sh',
    'scripts/production-readiness-audit.sh',
    'scripts/verify-redis-replay.sh',
    'scripts/backup-production.sh',
    'PRODUCTION_CUTOVER_RUNBOOK_v1.8.0.md',
    'LIVE_PAYMENT_KITCHEN_PRINT_ACCEPTANCE.md',
    'CHEF_FATU_GO_LIVE_SIGN_OFF.md',
    'FIRST_WEEK_MONITORING_PLAN.md',
  ])
    await access(new URL(`../${path}`, import.meta.url));
});

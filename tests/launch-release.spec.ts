import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = (path: string) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
test('production and preview templates enforce separated modes and data', async () => {
  const [prod, preview] = await Promise.all([
    read('.env.production.runtime.example'),
    read('.env.preview.runtime.example'),
  ]);
  assert.match(prod, /APP_ENVIRONMENT=production/);
  assert.match(prod, /PAYMENT_MODE=live/);
  assert.match(prod, /PREVIEW_DEMO_PAYMENT_ENABLED=false/);
  assert.match(preview, /APP_ENVIRONMENT=preview/);
  assert.match(preview, /PAYMENT_MODE=sandbox/);
  assert.match(preview, /fatu_kitchen_preview/);
  assert.match(preview, /PREVIEW_DEMO_PAYMENT_ENABLED=true/);
  assert.notEqual(prod.match(/^DATABASE_URL=.*$/m)?.[0], preview.match(/^DATABASE_URL=.*$/m)?.[0]);
});
test('proxy maps all public names and protects preview', async () => {
  const caddy = await read('deploy/caddy/Caddyfile');
  for (const name of ['fatukitchens.com', 'www.fatukitchens.com', 'preview.fatukitchens.com'])
    assert.match(caddy, new RegExp(name.replaceAll('.', '\\.')));
  assert.match(caddy, /basic_auth/);
  assert.match(caddy, /X-Robots-Tag/);
});
test('preview synthetic payment is guarded and migration recognizes it', async () => {
  const [service, migration] = await Promise.all([
    read('apps/api/src/preview/preview-order.service.ts'),
    read('sql/008_launch_preview_and_print_compatibility_v1_6.sql'),
  ]);
  assert.match(service, /APP_ENVIRONMENT.*preview/);
  assert.match(service, /PAYMENT_MODE.*sandbox/);
  assert.match(service, /PREVIEW_DEMO_PAYMENT_ENABLED/);
  assert.match(migration, /PREVIEW_DEMO/);
  assert.match(migration, /environment = 'preview'/);
});
test('GoDaddy instructions use only the real-VPS record pattern', async () => {
  const doc = await read('GODADDY_DNS_SSL_RUNBOOK.md');
  assert.match(doc, /REAL_VPS_PUBLIC_IP/);
  assert.match(doc, /parking destinations/);
  assert.match(doc, /PRODUCTION_CUTOVER_RUNBOOK_v1\.8\.0/);
  assert.doesNotMatch(doc, /A \| `@` \| `15\.197\.148\.33`/);
});

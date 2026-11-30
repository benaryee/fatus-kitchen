import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
const read = (path: string) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
test('preview deployment is self-contained from core schema through migration 009', async () => {
  await access(new URL('../sql/001_core_schema.sql', import.meta.url));
  const compose = await read('docker-compose.preview.yml');
  for (const migration of [
    '001_core_schema.sql',
    '002_menu_catalog_and_manual_payments.sql',
    '009_reorder_and_owner_feedback_v1_7.sql',
  ])
    assert.match(compose, new RegExp(migration));
});
test('preview compose includes isolated data, app, worker, storefront and proxy services', async () => {
  const compose = await read('docker-compose.preview.yml');
  for (const service of [
    'postgres-preview',
    'redis-preview',
    'migrate-preview',
    'api-preview',
    'worker-preview',
    'storefront-preview',
    'caddy-preview',
  ])
    assert.match(compose, new RegExp(service));
  assert.match(compose, /127\.0\.0\.1:4100:4000/);
  assert.match(compose, /127\.0\.0\.1:3100:3000/);
});
test('public and tunnel preview paths retain basic auth', async () => {
  const caddy = await read('deploy/caddy/Caddyfile.preview');
  assert.match(caddy, /preview\.fatukitchens\.com/);
  assert.match(caddy, /:8080/);
  assert.match(caddy, /basic_auth/);
  assert.match(caddy, /X-Robots-Tag/);
});
test('recovery guide rejects the GoDaddy parking address as an application host', async () => {
  const guide = await read('PREVIEW_DEPLOYMENT_RECOVERY_v1.7.1.md');
  assert.match(guide, /15\.197\.148\.33.*GoDaddy parking/);
  assert.match(guide, /REAL_VPS_PUBLIC_IP/);
  assert.match(guide, /trycloudflare\.com/);
});

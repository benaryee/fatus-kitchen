import { matchSource } from './source-match.ts';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
test('signed gateway handlers and payment promotion service are packaged', () => {
  for (const path of [
    'apps/api/src/payments/webhook.controller.ts',
    'apps/api/src/payments/payment-promotion.service.ts',
    'apps/api/src/payments/paypal-verification.service.ts',
  ])
    assert.equal(existsSync(new URL(`../${path}`, import.meta.url)), true);
  matchSource(read('apps/api/src/payments/webhook.controller.ts'), /payment_status!=='paid'/);
});
test('migration prevents reservation before VERIFIED state', () => {
  const sql = read('sql/007_verified_payments_kitchen_and_order_access_v1_5.sql');
  matchSource(sql, /payment_verification_state = 'VERIFIED'/);
  matchSource(sql, /inventory_reserved_at IS NULL/);
  matchSource(sql, /UNIQUE \(provider, provider_event_id\)/);
});
test('manual identifiers and no-reservation messaging remain locked', () => {
  const env = read('.env.example');
  matchSource(env, /ZELLE_PHONE=\+1 \(346\) 625-7988/);
  matchSource(env, /ZELLE_EMAIL=fatuskitchen1@gmail.com/);
  matchSource(env, /CASH_APP_TAG='\$fatuskitchen'/);
  const ui = read('apps/storefront/src/components/KitchenDashboard.tsx');
  matchSource(ui, /No inventory, capacity, or kitchen slot is reserved while pending/);
});
test('worker emails allergies before Made to Your Satisfaction comments and provides owner milestones', () => {
  const source = read('apps/worker/src/order-notification.ts');
  assert.ok(source.indexOf('ALLERGY INFORMATION') < source.indexOf('Made to Your Satisfaction'));
  for (const kind of ['RECEIVED', 'READY', 'SHIPPED']) matchSource(source, new RegExp(kind));
});
test('guest lookup, authenticated history, reorder, order projection, dashboard and CI are included', () => {
  for (const path of [
    'apps/api/src/orders/order-access.controller.ts',
    'apps/api/src/orders/order-projection.service.ts',
    'apps/storefront/src/app/orders/page.tsx',
    'apps/storefront/src/app/kitchen/page.tsx',
    '.github/workflows/ci.yml',
    'CI_STAGING_COMMANDS.md',
  ])
    assert.equal(existsSync(new URL(`../${path}`, import.meta.url)), true);
});

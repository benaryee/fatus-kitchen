import { matchSource } from './source-match.ts';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
const root = resolve(import.meta.dirname, '..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
test('Sprint storefront and API entry points are packaged', () => {
  for (const file of [
    'apps/storefront/src/app/page.tsx',
    'apps/storefront/src/app/checkout/page.tsx',
    'apps/api/src/main.ts',
    'apps/api/src/checkout/checkout.service.ts',
    'docker-compose.staging.yml',
    '.env.example',
  ])
    assert.ok(existsSync(resolve(root, file)), `${file} missing`);
});
test('storefront contains all 16 official menu images', () => {
  assert.equal(
    readdirSync(resolve(root, 'apps/storefront/public/menu')).filter((name) => name.endsWith('.jpg')).length,
    16,
  );
});
test('environment template preserves verified manual-payment destinations', () => {
  const env = read('.env.example');
  matchSource(env, /\+1 \(346\) 625-7988/);
  matchSource(env, /fatuskitchen1@gmail\.com/);
  matchSource(env, /\$fatuskitchen/);
});
test('manual pending migration forbids reservation and queue flags by default', () => {
  const sql = read('sql/006_checkout_manual_payment_intents_v1_4.sql');
  matchSource(sql, /reserve_inventory boolean NOT NULL DEFAULT false/);
  matchSource(sql, /reserve_capacity boolean NOT NULL DEFAULT false/);
  matchSource(sql, /kitchen_queued boolean NOT NULL DEFAULT false/);
});
test('checkout copy keeps allergy information separate from satisfaction comments', () => {
  const component = read('apps/storefront/src/components/CheckoutForm.tsx');
  matchSource(component, /Allergy Information — Required/);
  matchSource(component, /Made to Your Satisfaction — Kitchen Comments/);
  matchSource(component, /Do not place allergy information only here/);
});

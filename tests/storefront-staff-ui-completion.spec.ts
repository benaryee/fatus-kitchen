import { doesNotMatchSource, matchSource } from './source-match.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { requiredPaymentCents } from '../packages/domain/src/payments.ts';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('checkout presents verified Zelle and Cash App instructions and hides optional gateways by configuration', () => {
  const source = read('apps/storefront/src/components/CheckoutForm.tsx');
  matchSource(source, /\+1 \(346\) 625-7988/);
  matchSource(source, /fatuskitchen1@gmail\.com/);
  matchSource(source, /\$fatuskitchen/);
  matchSource(source, /NEXT_PUBLIC_CARD_GATEWAYS_ENABLED/);
  matchSource(source, /No inventory|inventory, capacity, or kitchen prep is reserved/);
});

test('checkout captures allergy information before customer preference comments', () => {
  const source = read('apps/storefront/src/components/CheckoutForm.tsx');
  assert.ok(source.indexOf('Allergy Information') < source.indexOf('Made to Your Satisfaction'));
  matchSource(source, /allergyInput[^]*required/);
  matchSource(source, /Sunday at 12:00 PM Central \(America\/Chicago\)/);
});

test('catering supports either a 50 percent deposit or full upfront payment', () => {
  assert.equal(requiredPaymentCents('CATERING', 16000, 'CATERING_50_50'), 8000);
  assert.equal(requiredPaymentCents('CATERING', 16001, 'CATERING_50_50'), 8001);
  assert.equal(requiredPaymentCents('CATERING', 16000, 'FULL_UPFRONT'), 16000);
  const source = read('apps/storefront/src/components/CheckoutForm.tsx');
  matchSource(source, /CATERING_50_50/);
  matchSource(source, /FULL_UPFRONT/);
});

test('secure order status supports balance intents and cancellation', () => {
  const source = read('apps/storefront/src/components/CurrentOrderStatus.tsx');
  matchSource(source, /x-order-access-token/);
  matchSource(source, /manual-payment-intent/);
  matchSource(source, /\/cancel/);
});

test('registered account UI supports login, history, reorder and cancellation', () => {
  matchSource(read('apps/storefront/src/components/CustomerAccount.tsx'), /api\/auth\/\$\{/);
  const history = read('apps/storefront/src/components/RegisteredOrders.tsx');
  matchSource(history, /history\/reorder-last/);
  matchSource(history, /authorization:`Bearer/);
  matchSource(history, /\/cancel/);
});

test('manual reconciliation UI distinguishes actionable and expired or escalated intents', () => {
  const source = read('apps/storefront/src/components/KitchenDashboard.tsx');
  matchSource(source, /UNDERPAID_PENDING_RESOLUTION/);
  matchSource(source, /overpaymentDisposition/);
  matchSource(source, /expired or already escalated/);
});

test('kitchen UI covers cold-chain records, allocations, traceability and email milestones', () => {
  const source = read('apps/storefront/src/components/KitchenDashboard.tsx');
  for (const value of [
    'temperature-logs',
    'release',
    'allocations',
    'traceability',
    'RECEIVED',
    'READY',
    'SHIPPED',
    'Email-first fulfillment',
  ])
    matchSource(source, new RegExp(value));
  doesNotMatchSource(source, /print_jobs|retryPrint|NEXT_PUBLIC_PRINT/);
  const api = read('apps/api/src/kitchen/kitchen.service.ts');
  matchSource(api, /freeze_completed_at/);
  matchSource(api, /use_by_date/);
  matchSource(api, /Only released batches/);
});

test('preview and production compose builds keep optional card gateways disabled and omit printer wiring', () => {
  const preview = read('docker-compose.preview.yml');
  const production = read('docker-compose.production.yml');
  matchSource(preview, /NEXT_PUBLIC_CARD_GATEWAYS_ENABLED: "false"/);
  matchSource(production, /NEXT_PUBLIC_CARD_GATEWAYS_ENABLED: "false"/);
  doesNotMatchSource(preview, /NEXT_PUBLIC_PRINT_DISPATCH_ENABLED/);
  doesNotMatchSource(production, /NEXT_PUBLIC_PRINT_DISPATCH_ENABLED/);
});

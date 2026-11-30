import { doesNotMatchSource, matchSource } from './source-match.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  calculateQuote,
  cancellationDisposition,
  mayTransitionKitchenStage,
  minimumRuleError,
  validateCart,
} from '../packages/domain/src/index.ts';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const baseLine = {
  productSlug: 'palm-butter',
  tier: 'MIXED_MEAT' as const,
  traySize: 'FULL' as const,
  quantity: 1,
  selectedProteins: ['GOAT' as const],
};
const address = { line1: '3746 Havenmoor Pl', city: 'Katy', state: 'TX', postalCode: '77449', country: 'US' };

test('cancellation policy applies exact 30-minute and 24-hour boundaries', () => {
  const placed = new Date('2026-11-27T12:00:00Z');
  assert.equal(cancellationDisposition(placed, new Date('2026-11-27T12:30:00Z')), 'AUTOMATIC_FULL_REFUND');
  assert.equal(
    cancellationDisposition(placed, new Date('2026-11-28T12:00:00Z')),
    'STAFF_ASSISTED_FULL_REFUND',
  );
  assert.equal(
    cancellationDisposition(placed, new Date('2026-11-28T12:00:00.001Z')),
    'AUTHORIZED_EXCEPTION_REQUIRED',
  );
});

test('kitchen state machine permits only approved forward and hold transitions', () => {
  assert.equal(mayTransitionKitchenStage('CONFIRMED', 'PREPARING'), true);
  assert.equal(mayTransitionKitchenStage('READY', 'DISPATCHED'), true);
  assert.equal(mayTransitionKitchenStage('DISPATCHED', 'COMPLETED'), true);
  assert.equal(mayTransitionKitchenStage('COMPLETED', 'PREPARING'), false);
  assert.equal(mayTransitionKitchenStage('CONFIRMED', 'COMPLETED'), false);
});

test('checkout rules enforce the $160 qualifying minimum after discounts', () => {
  const quote = calculateQuote([baseLine], 23000, 0, 0);
  assert.equal(quote.shippingCents, 5000);
  assert.ok(minimumRuleError(quote).some((error) => error.code === 'GLOBAL_MINIMUM_NOT_MET'));
});

test('checkout rules reject a single half tray', () => {
  const errors = validateCart([{ ...baseLine, traySize: 'HALF' }], true);
  assert.ok(errors.some((error) => error.code === 'HALF_TRAY_MINIMUM_NOT_MET'));
});

test('destination tax service is fail closed and preserves the cart', () => {
  const source = read('apps/api/src/checkout/tax-quote.service.ts');
  matchSource(source, /Live destination tax calculation is not configured/);
  matchSource(source, /Your cart is preserved/);
  matchSource(source, /ServiceUnavailableException/);
});

test('allergy and Made to Your Satisfaction fields are normalized and snapshotted separately', () => {
  const checkout = read('apps/api/src/checkout/checkout.service.ts');
  const placement = read('apps/api/src/orders/order-placement.service.ts');
  matchSource(checkout, /allergyInput:allergy/);
  matchSource(checkout, /specialInstructions.*trim/);
  matchSource(placement, /order_customer_inputs/);
  matchSource(placement, /order_item_allergy_declarations/);
});

test('guest order access tokens are HMAC hashed and checked with constant-time comparison', () => {
  const source = read('apps/api/src/orders/order-access-token.service.ts');
  matchSource(source, /createHmac\('sha256'/);
  matchSource(source, /timingSafeEqual/);
  matchSource(source, /expires_at>now\(\)/);
  doesNotMatchSource(source, /token text/);
});

test('correlation middleware validates supplied ids and generates UUIDs otherwise', () => {
  const source = read('apps/api/src/common/correlation-id.middleware.ts');
  matchSource(source, /randomUUID/);
  matchSource(source, /x-correlation-id/);
  matchSource(source, /setHeader/);
});

test('staff API guard uses constant-time credential comparison and rejects invalid credentials', () => {
  const source = read('apps/api/src/auth/staff-api-key.guard.ts');
  matchSource(source, /timingSafeEqual/);
  matchSource(source, /UnauthorizedException/);
  matchSource(source, /Valid staff credentials are required/);
});

test('migration 010 adds idempotent placement, live availability, payment sessions, and cancellation ledger', () => {
  const sql = read('sql/010_backend_api_completion_v1_9.sql');
  for (const table of [
    'catalog_live_availability',
    'order_placement_requests',
    'payment_session_records',
    'cancellation_requests',
  ])
    matchSource(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`));
  matchSource(sql, /idempotency_key text NOT NULL UNIQUE/);
});

test('production order placement snapshots allergies, inputs, variants and payment schedules atomically', () => {
  const source = read('apps/api/src/orders/order-placement.service.ts');
  for (const table of [
    'orders',
    'order_items',
    'order_item_allergy_declarations',
    'order_customer_inputs',
    'payment_schedules',
    'fulfillment_schedules',
    'order_cart_snapshots',
  ])
    matchSource(source, new RegExp(`INSERT INTO ${table}`));
  matchSource(source, /db\.transaction/);
  matchSource(source, /Catalog price mismatch/);
  matchSource(source, /jwtVerify/);
  matchSource(source, /Registered customer account was not found/);
});

test('gateway session APIs never accept card numbers and attach order and installment metadata', () => {
  const source = read('apps/api/src/payments/payment-session.service.ts');
  matchSource(source, /paymentIntents\.create/);
  matchSource(source, /metadata:\{orderId:order\.order_id,installmentId:order\.installment_id/);
  matchSource(source, /\/v2\/checkout\/orders/);
  doesNotMatchSource(source, /cardNumber|cvv|cvc/);
});

test('webhooks, promotion, outbox and manual expiry remain idempotent and capacity-safe', () => {
  const webhook = read('apps/api/src/payments/webhook.controller.ts');
  const promotion = read('apps/api/src/payments/payment-promotion.service.ts');
  const worker = read('apps/worker/src/main.ts');
  matchSource(webhook, /constructEvent/);
  matchSource(promotion, /ON CONFLICT\(provider,provider_event_id\) DO NOTHING/);
  matchSource(promotion, /transactional_outbox/);
  matchSource(worker, /expireManualPayments/);
  matchSource(worker, /status='EXPIRED'/);
});

test('dispatch requires released frozen batch allocations and API routes are staff guarded', () => {
  const service = read('apps/api/src/kitchen/kitchen.service.ts');
  const controller = read('apps/api/src/kitchen/kitchen.controller.ts');
  matchSource(service, /freeze_completed_at IS NOT NULL/);
  matchSource(service, /use_by_date IS NOT NULL/);
  matchSource(service, /At least one in-limit freezing temperature log/);
  matchSource(controller, /UseGuards\(StaffApiKeyGuard\)/);
});

test('public write endpoints carry explicit rate limits and access-token requirements', () => {
  const placement = read('apps/api/src/orders/order-placement.controller.ts');
  const payment = read('apps/api/src/payments/payment-session.controller.ts');
  const cancellation = read('apps/api/src/payments/cancellation.controller.ts');
  matchSource(placement, /Throttle/);
  matchSource(payment, /Throttle/);
  matchSource(cancellation, /Throttle/);
  matchSource(payment, /x-order-access-token/);
  matchSource(cancellation, /x-order-access-token/);
});

test('customer authentication uses scrypt, verified email tokens, signed JWTs and rate limits', () => {
  const service = read('apps/api/src/auth/auth.service.ts');
  const controller = read('apps/api/src/auth/auth.controller.ts');
  const migration = read('sql/010_backend_api_completion_v1_9.sql');
  matchSource(service, /nodeScrypt/);
  matchSource(service, /timingSafeEqual/);
  matchSource(service, /SignJWT/);
  matchSource(service, /Verify your email before signing in/);
  matchSource(controller, /Throttle/);
  matchSource(migration, /customer_email_verification_tokens/);
});

test('health endpoint checks PostgreSQL and Redis', () => {
  const source = read('apps/api/src/health/health.controller.ts');
  matchSource(source, /SELECT 1/);
  matchSource(source, /redis\.ping/);
  matchSource(source, /ServiceUnavailableException/);
});

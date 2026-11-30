import { doesNotMatchSource, matchSource } from './source-match.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { validateEnv } from '../apps/api/src/config/env.ts';
import { PaymentPromotionService } from '../apps/api/dist/payments/payment-promotion.service.js';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const baseEnv = {
  DATABASE_URL: 'postgres://example',
  REDIS_URL: 'redis://example',
  ALLOWED_ORIGINS: 'https://preview.example',
  PUBLIC_BASE_URL: 'https://preview.example',
  COOKIE_DOMAIN: '.example',
  STRIPE_SECRET_KEY: 'sk_test_example',
  STRIPE_WEBHOOK_SECRET: 'whsec_example',
  PAYPAL_CLIENT_ID: 'sandbox',
  PAYPAL_CLIENT_SECRET: 'sandbox',
  PAYPAL_WEBHOOK_ID: 'sandbox',
  STAFF_API_KEY: 'sandbox-staff',
  CUSTOMER_JWT_SECRET: 'sandbox-customer-secret-at-least-32-bytes',
  GUEST_ACCESS_TOKEN_SECRET: 'sandbox-guest-secret-at-least-32-bytes',
  FULFILLMENT_ACTION_SECRET: 'sandbox-fulfillment-secret-at-least-32-bytes',
};

test('physical print dispatch is permanently retired in every environment', () => {
  assert.throws(
    () =>
      validateEnv({
        ...baseEnv,
        APP_ENVIRONMENT: 'production',
        PAYMENT_MODE: 'live',
        PRINT_DISPATCH_ENABLED: 'true',
      }),
    /Physical printing is retired/,
  );
  assert.equal(
    validateEnv({
      ...baseEnv,
      APP_ENVIRONMENT: 'preview',
      PAYMENT_MODE: 'sandbox',
      PRINT_DISPATCH_ENABLED: 'false',
    }).PRINT_DISPATCH_ENABLED,
    false,
  );
});

test('manual-payment-only mode starts without merchant gateway credentials', () => {
  const env = validateEnv({
    ...baseEnv,
    STRIPE_SECRET_KEY: '',
    STRIPE_WEBHOOK_SECRET: '',
    PAYPAL_CLIENT_ID: '',
    PAYPAL_CLIENT_SECRET: '',
    PAYPAL_WEBHOOK_ID: '',
    APP_ENVIRONMENT: 'preview',
    PAYMENT_MODE: 'sandbox',
    STRIPE_ENABLED: 'false',
    PAYPAL_ENABLED: 'false',
  });
  assert.equal(env.STRIPE_ENABLED, false);
  assert.equal(env.PAYPAL_ENABLED, false);
  assert.equal(env.STRIPE_SECRET_KEY, undefined);
  assert.throws(
    () =>
      validateEnv({
        ...baseEnv,
        APP_ENVIRONMENT: 'preview',
        PAYMENT_MODE: 'sandbox',
        STRIPE_ENABLED: 'true',
        STRIPE_SECRET_KEY: '',
        STRIPE_WEBHOOK_SECRET: '',
      }),
    /required only when STRIPE_ENABLED=true/,
  );
});

test('duplicate provider webhook returns an idempotent replay before side effects', async () => {
  const queries: string[] = [];
  const client = {
    query: async (sql: string) => {
      queries.push(sql);
      return { rowCount: 0, rows: [] };
    },
  };
  const db = { transaction: async (fn: (value: typeof client) => unknown) => fn(client) };
  const service = new PaymentPromotionService(db as never);
  const result = await service.promote({
    provider: 'STRIPE',
    providerEventId: 'evt-1',
    eventType: 'payment_intent.succeeded',
    providerTransactionId: 'pi-1',
    orderId: '00000000-0000-0000-0000-000000000001',
    installmentId: '00000000-0000-0000-0000-000000000002',
    amountCents: 16000,
    currency: 'USD',
    payload: {},
    source: 'SIGNED_WEBHOOK',
  });
  assert.deepEqual(result, { ok: true, duplicate: true });
  assert.equal(queries.length, 1);
});

test('balance payment promotion does not enqueue the kitchen a second time', async () => {
  const queries: string[] = [];
  const client = {
    query: async (sql: string) => {
      queries.push(sql);
      if (sql.includes('INSERT INTO payment_webhook_events')) return { rowCount: 1, rows: [{ id: 'event' }] };
      if (sql.includes('FROM payment_installments'))
        return {
          rowCount: 1,
          rows: [
            {
              id: 'installment',
              sequence_number: 2,
              installment_type: 'BALANCE',
              amount_due_cents: '12000',
              balance_remaining_cents: '12000',
            },
          ],
        };
      if (sql.includes('INSERT INTO verified_payment_promotions'))
        return { rowCount: 1, rows: [{ id: 'promotion' }] };
      if (sql.includes('UPDATE payment_schedules'))
        return { rowCount: 1, rows: [{ balance_remaining: '0' }] };
      return { rowCount: 1, rows: [] };
    },
  };
  const db = { transaction: async (fn: (value: typeof client) => unknown) => fn(client) };
  const service = new PaymentPromotionService(db as never);
  const result = await service.promote({
    provider: 'STRIPE',
    providerEventId: 'evt-balance',
    eventType: 'payment_intent.succeeded',
    providerTransactionId: 'pi-balance',
    orderId: '00000000-0000-0000-0000-000000000001',
    installmentId: '00000000-0000-0000-0000-000000000002',
    amountCents: 12000,
    currency: 'USD',
    payload: {},
    source: 'SIGNED_WEBHOOK',
  });
  assert.equal(result.balanceRemainingCents, 0);
  assert.equal(result.initialPaymentConfirmed, false);
  assert.ok(!queries.some((sql) => sql.includes('INSERT INTO transactional_outbox')));
  assert.ok(!queries.some((sql) => sql.includes('INSERT INTO fulfillment_reservations')));
});

test('migration 011 removes one-payment-per-order restriction and adds durable refund and print claims', () => {
  const sql = read('sql/011_payments_refunds_print_idempotency_v1_9.sql');
  for (const fragment of [
    'DROP CONSTRAINT IF EXISTS verified_payment_promotions_order_id_key',
    'verified_payment_promotions_installment_uq',
    'CREATE TABLE IF NOT EXISTS payment_refunds',
    'CREATE TABLE IF NOT EXISTS print_dispatch_requests',
  ])
    matchSource(sql, new RegExp(fragment));
});

test('gateway webhook signatures and installment replay keys are mandatory', () => {
  const stripe = read('apps/api/src/payments/webhook.controller.ts');
  const paypal = read('apps/api/src/payments/paypal-verification.service.ts');
  matchSource(stripe, /constructEvent/);
  matchSource(stripe, /missing_order_or_installment_metadata/);
  matchSource(stripe, /installmentId/);
  matchSource(paypal, /verify-webhook-signature/);
  matchSource(paypal, /verification_status!=='SUCCESS'/);
});

test('manual Zelle and Cash App flow supports underpayment, overpayment and catering balance intents', () => {
  const verification = read('apps/api/src/payments/manual-verification.service.ts');
  const sessions = read('apps/api/src/payments/payment-session.service.ts');
  matchSource(verification, /UNDERPAID_PENDING_RESOLUTION/);
  matchSource(verification, /VERIFIED_OVERPAYMENT_REFUND/);
  matchSource(verification, /amountAppliedCents/);
  matchSource(sessions, /CATERING_BALANCE/);
  matchSource(sessions, /\+1 \(346\) 625-7988/);
  matchSource(sessions, /\$fatuskitchen/);
});

test('cancellation workflow supports staff approval and per-payment manual completion', () => {
  const controller = read('apps/api/src/payments/cancellation.controller.ts');
  const service = read('apps/api/src/payments/cancellation.service.ts');
  matchSource(controller, /api\/staff\/cancellations/);
  matchSource(controller, /complete-manual/);
  matchSource(service, /payment_refunds/);
  matchSource(service, /cancellation-refund:/);
  matchSource(service, /MANUAL_REFUND_REQUIRED/);
});

test('reorder preserves allergy/comments and uses database-backed Potato Greens availability', () => {
  const source = read('apps/api/src/orders/order-access.service.ts');
  matchSource(source, /catalog_live_availability/);
  matchSource(source, /customerPreferences:row\.customer_preferences/);
  matchSource(source, /Allergy Information and Made to Your Satisfaction comments were preserved/);
  matchSource(source, /Sunday noon Central cutoff/);
});

test('runtime fulfillment is email and dashboard driven with no printer queue or retry route', () => {
  const api = read('apps/api/src/kitchen/kitchen.service.ts');
  const controller = read('apps/api/src/kitchen/kitchen.controller.ts');
  const worker = read('apps/worker/src/main.ts');
  doesNotMatchSource(api, /printQueue|retryPrint|print_dispatch_requests/);
  doesNotMatchSource(controller, /print-jobs|retryPrint/);
  doesNotMatchSource(worker, /PRINT_BRIDGE|printWorker|printQueue|buildPrintPayloads/);
  matchSource(worker, /fulfillmentMode: "EMAIL_AND_DASHBOARD"/);
});

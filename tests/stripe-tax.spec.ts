import assert from 'node:assert/strict';
import test from 'node:test';
import Stripe from 'stripe';
import { TaxQuoteService } from '../apps/api/dist/checkout/tax-quote.service.js';
import { validateEnv } from '../apps/api/src/config/env.ts';

const address = {
  line1: '3746 Havenmoor Pl',
  city: 'Katy',
  state: 'TX',
  postalCode: '77449',
  country: 'USA',
};

function serviceWith(create: (params: any) => Promise<unknown>) {
  const values: Record<string, unknown> = { STRIPE_TAX_API_KEY: 'rk_test_example' };
  const service = new TaxQuoteService({ get: (key: string) => values[key] } as any);
  (service as any).stripe = { tax: { calculations: { create } } };
  return service;
}

test('Stripe Tax receives the merchandise, shipping and normalized shipping address', async () => {
  let sent: any;
  const service = serviceWith(async (params) => {
    sent = params;
    return { id: 'taxcalc_123', tax_amount_exclusive: 1896 };
  });
  const quote = await service.quote(address, 23_000, 5_000);
  assert.deepEqual(quote, { quoteId: 'taxcalc_123', taxCents: 1896, source: 'STRIPE_TAX' });
  assert.equal(sent.currency, 'usd');
  assert.deepEqual(sent.line_items, [
    { amount: 23_000, reference: 'merchandise', tax_behavior: 'exclusive' },
  ]);
  assert.deepEqual(sent.shipping_cost, { amount: 5_000, tax_behavior: 'exclusive' });
  assert.equal(sent.customer_details.address_source, 'shipping');
  assert.equal(sent.customer_details.address.country, 'US');
  assert.equal(sent.customer_details.address.postal_code, '77449');
  assert.equal(sent.line_items[0].tax_code, undefined, 'category comes from Stripe Tax Settings');
});

test('an address Stripe cannot locate is a customer error, other failures fail closed', async () => {
  const invalid = serviceWith(async () => {
    throw new Stripe.errors.StripeInvalidRequestError({
      type: 'invalid_request_error',
      code: 'customer_tax_location_invalid',
      message: 'bad address',
    } as any);
  });
  await assert.rejects(invalid.quote(address, 23_000, 5_000), (error: any) => error.getStatus() === 400);

  const down = serviceWith(async () => {
    throw new Error('network');
  });
  await assert.rejects(
    down.quote(address, 23_000, 5_000),
    (error: any) => error.getStatus() === 503 && /cart is preserved/.test(error.message),
  );
});

test('production requires a live-mode Stripe Tax key', () => {
  const production = {
    DATABASE_URL: 'postgres://example',
    REDIS_URL: 'redis://example',
    ALLOWED_ORIGINS: 'https://fatukitchens.com',
    PUBLIC_BASE_URL: 'https://fatukitchens.com',
    COOKIE_DOMAIN: 'fatukitchens.com',
    STAFF_API_KEY: 'staff',
    CUSTOMER_JWT_SECRET: 'customer-secret-at-least-32-bytes-long',
    GUEST_ACCESS_TOKEN_SECRET: 'guest-secret-at-least-32-bytes-long',
    FULFILLMENT_ACTION_SECRET: 'fulfillment-secret-at-least-32-bytes',
    APP_ENVIRONMENT: 'production',
    PAYMENT_MODE: 'live',
  };
  assert.throws(() => validateEnv(production), /STRIPE_TAX_API_KEY is required/);
  assert.throws(() => validateEnv({ ...production, STRIPE_TAX_API_KEY: 'rk_test_x' }), /live-mode/);
  assert.equal(
    validateEnv({ ...production, STRIPE_TAX_API_KEY: 'rk_live_x' }).STRIPE_TAX_API_KEY,
    'rk_live_x',
  );
});

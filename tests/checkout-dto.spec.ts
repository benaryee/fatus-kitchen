import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PlaceOrderDto } from '../apps/api/dist/orders/order-placement.dto.js';

// Mirrors the global ValidationPipe options in apps/api/src/main.ts.
async function errorsFor(body: Record<string, unknown>) {
  const dto = plainToInstance(PlaceOrderDto, body, { enableImplicitConversion: true });
  return validate(dto, { whitelist: true, forbidNonWhitelisted: true });
}

const order = {
  lines: [
    {
      productSlug: 'palm-butter',
      tier: 'MIXED_MEAT',
      traySize: 'FULL',
      quantity: 1,
      selectedProteins: ['GOAT'],
    },
  ],
  address: { line1: '3746 Havenmoor Pl', city: 'Katy', state: 'TX', postalCode: '77449', country: 'US' },
  customerPreferences: { allergyInput: 'NONE' },
  customer: { firstName: 'Test', lastName: 'Customer', email: 'customer@example.com', phone: '3465550100' },
  paymentMethod: 'ZELLE',
};

test('a valid order body passes validation', async () => {
  assert.deepEqual(await errorsFor(order), []);
});

test('clients cannot submit their own discount amount', async () => {
  const errors = await errorsFor({ ...order, discountCents: 100_000 });
  assert.ok(errors.some((error) => error.property === 'discountCents'));
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { renderOrderNotification, type OrderNotificationSource } from '../src/order-notification.ts';

const source: OrderNotificationSource = {
  orderId: '11111111-1111-4111-8111-111111111111',
  orderNumber: 'FK-20261128-ORDER1',
  placedAt: '2026-11-28T15:00:00.000Z',
  orderType: 'CATERING',
  paymentMethod: 'ZELLE',
  paymentPlan: 'CATERING_50_50',
  paymentStatus: 'UNPAID',
  installmentStatus: 'UNPAID',
  amountDueCents: 14000,
  balanceRemainingCents: 28000,
  customer: { fullName: 'Test Customer', email: 'customer@example.com', phone: '+1 555 0100' },
  address: {
    line1: '100 Test Street',
    line2: 'Suite 2',
    city: 'Katy',
    state: 'TX',
    postalCode: '77449',
    country: 'US',
  },
  items: [
    {
      name: 'Cassava Leaf',
      sku: 'CASSAVA-LEAF-MIXED-MEAT-FULL',
      tier: 'MIXED_MEAT',
      traySize: 'FULL',
      quantity: 1,
      unitPriceCents: 23000,
      lineTotalCents: 23000,
      proteins: ['CHICKEN', 'GOAT'],
    },
  ],
  merchandiseSubtotalCents: 23000,
  discountCents: 0,
  taxCents: 0,
  shippingCents: 5000,
  tipCents: 0,
  qualifyingTotalCents: 28000,
  grandTotalCents: 28000,
  allergyInformation: 'SHELLFISH',
  specialInstructions: 'Medium heat; sauce separate.',
  staffUrl: 'https://preview.fatukitchens.com/kitchen?order=11111111-1111-4111-8111-111111111111',
  fulfillmentActions: {
    received: 'https://preview.fatukitchens.com/fulfillment-action?token=received',
    ready: 'https://preview.fatukitchens.com/fulfillment-action?token=ready',
    shipped: 'https://preview.fatukitchens.com/fulfillment-action?token=shipped',
  },
};

test('new-order email includes complete payment, customer, item, total, allergy and staff details', () => {
  const email = renderOrderNotification(source);
  for (const expected of [
    'FK-20261128-ORDER1',
    '11111111-1111-4111-8111-111111111111',
    'CATERING',
    'ZELLE',
    '50% catering deposit',
    '$140.00',
    '$280.00',
    'Test Customer',
    'customer@example.com',
    '100 Test Street',
    'Cassava Leaf',
    'MIXED MEAT FULL',
    '$230.00',
    '$50.00',
    'SHELLFISH',
    'Medium heat; sauce separate.',
    'https://preview.fatukitchens.com/kitchen',
    'FATU FK-20261128-ORDER1 RECEIVED',
    'FATU FK-20261128-ORDER1 READY',
    'FATU FK-20261128-ORDER1 SHIPPED',
  ]) {
    assert.match(email.text, new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.ok(email.html.indexOf('ALLERGY INFORMATION') < email.html.indexOf('Made to Your Satisfaction'));
  assert.equal(email.messageId, '<order-11111111-1111-4111-8111-111111111111@fatukitchens.com>');
});

test('HTML notification escapes customer-controlled content', () => {
  const email = renderOrderNotification({
    ...source,
    allergyInformation: '<script>alert(1)</script>',
    specialInstructions: '<b>extra hot</b>',
  });
  assert.doesNotMatch(email.html, /<script>|<b>extra hot<\/b>/);
  assert.match(email.html, /&lt;script&gt;/);
});

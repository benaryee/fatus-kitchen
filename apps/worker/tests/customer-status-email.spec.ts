import assert from 'node:assert/strict';
import test from 'node:test';
import { renderCustomerStatusEmail } from '../src/customer-status-email.ts';

test('customer status email renders received, ready and shipped milestones', () => {
  for (const milestone of ['RECEIVED', 'READY', 'SHIPPED'] as const) {
    const email = renderCustomerStatusEmail({
      orderId: '11111111-1111-4111-8111-111111111111',
      orderNumber: 'FK-20261128-TEST',
      customerName: 'Customer One',
      customerEmail: 'customer@example.com',
      milestone,
      trackingNumber: milestone === 'SHIPPED' ? '1Z999TEST' : undefined,
      orderStatusUrl: 'https://fatukitchens.com/orders',
    });
    assert.match(email.subject, /FK-20261128-TEST/);
    assert.match(email.text, /Customer One/);
    assert.match(email.html, /View order status/);
    if (milestone === 'SHIPPED') assert.match(email.text, /1Z999TEST/);
  }
});
test('customer status email escapes customer-controlled values', () => {
  const email = renderCustomerStatusEmail({
    orderId: '11111111-1111-4111-8111-111111111111',
    orderNumber: 'FK-TEST',
    customerName: '<script>alert(1)</script>',
    customerEmail: 'customer@example.com',
    milestone: 'READY',
    orderStatusUrl: 'https://fatukitchens.com/orders',
  });
  assert.doesNotMatch(email.html, /<script>/);
  assert.match(email.html, /&lt;script&gt;/);
});

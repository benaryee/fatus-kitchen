#!/usr/bin/env node
// End-to-end smoke test against a running API + worker on a migrated database.
// Walks one Zelle order from checkout to SHIPPED and one customer account through
// email verification. Run against local, CI or preview stacks only, never production.
//
//   API_URL=http://localhost:4000 STAFF_API_KEY=... STAFF_USER_ID=<uuid> \
//   DATABASE_URL=postgresql://... node scripts/smoke-test.mjs
//
// APP_ENVIRONMENT must be "development" on the API for the account check, which
// reads the development-only verification token. DATABASE_URL is optional and
// enables the transactional outbox delivery check.
import assert from 'node:assert/strict';

const API = (process.env.API_URL || 'http://localhost:4000').replace(/\/$/, '');
const STAFF_KEY = required('STAFF_API_KEY');
const STAFF_USER = required('STAFF_USER_ID');
const run = Date.now();

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

async function call(method, path, { body, headers = {}, staff = false, expect = 200 } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(staff ? { 'x-staff-api-key': STAFF_KEY } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  const expected = Array.isArray(expect) ? expect : [expect];
  assert.ok(
    expected.includes(response.status),
    `${method} ${path} returned ${response.status}, expected ${expected.join('/')}: ${JSON.stringify(data)}`,
  );
  return data;
}

async function step(name, work) {
  process.stdout.write(`- ${name} ... `);
  const result = await work();
  console.log('ok');
  return result;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function eventually(name, check, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${name}`);
    await sleep(500);
  }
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
  customerPreferences: { allergyInput: 'Peanuts', specialInstructions: 'Extra spicy' },
  customer: {
    firstName: 'Smoke',
    lastName: 'Test',
    email: `smoke-${run}@example.com`,
    phone: '3465550100',
  },
  paymentMethod: 'ZELLE',
};

await step('health', async () => {
  const health = await call('GET', '/health');
  assert.equal(health.database, 'ok');
  assert.equal(health.redis, 'ok');
});

await step('client discount is rejected', () =>
  call('POST', '/api/orders', {
    body: { ...order, discountCents: 100_000 },
    headers: { 'x-idempotency-key': `smoke-discount-${run}` },
    expect: 400,
  }),
);

const placed = await step('place Zelle order', async () => {
  const data = await call('POST', '/api/orders', {
    body: order,
    headers: { 'x-idempotency-key': `smoke-order-${run}` },
    expect: [200, 201],
  });
  assert.ok(data.orderId && data.orderAccessToken && data.manualPayment?.intentId);
  assert.equal(data.paymentConfirmed, false);
  return data;
});
const guest = { 'x-order-access-token': placed.orderAccessToken };

await step('guest order status', async () => {
  const status = await call('GET', `/api/orders/${placed.orderId}/status`, { headers: guest });
  assert.equal(status.orderNumber, placed.orderNumber);
});

await step('guest order lookup', () =>
  call('POST', '/api/orders/guest/lookup', {
    body: { orderNumber: placed.orderNumber, email: order.customer.email, postalCode: '77449' },
    expect: [200, 201],
  }),
);

await step('underpayment is held, not confirmed', async () => {
  const data = await call('POST', `/api/staff/manual-payments/${placed.manualPayment.intentId}/verify`, {
    staff: true,
    body: {
      amountReceivedCents: placed.amountDueCents - 1000,
      providerTransactionId: `SMOKE-UNDER-${run}`,
      staffUserId: STAFF_USER,
    },
    expect: [200, 201],
  });
  assert.equal(data.paymentConfirmed, false);
});

await step('exact payment confirms the order', async () => {
  const data = await call('POST', `/api/staff/manual-payments/${placed.manualPayment.intentId}/verify`, {
    staff: true,
    body: {
      amountReceivedCents: placed.amountDueCents,
      providerTransactionId: `SMOKE-EXACT-${run}`,
      staffUserId: STAFF_USER,
    },
    expect: [200, 201],
  });
  assert.equal(data.paymentConfirmed, true);
});

const kitchenRecord = await step('worker queues the order for the kitchen', () =>
  eventually('kitchen queue record', async () => {
    const queue = await call('GET', '/api/staff/kitchen/queue', { staff: true });
    return queue.items.find((item) => item.order_id === placed.orderId);
  }),
);

const milestone = (name, extra = {}, expect = [200, 201]) =>
  call('POST', `/api/staff/fulfillment/orders/${placed.orderId}/milestones`, {
    staff: true,
    body: { milestone: name, staffUserId: STAFF_USER, ...extra },
    expect,
  });

await step('milestone RECEIVED', () => milestone('RECEIVED'));
await step('kitchen stage PREPARING', () =>
  call('PATCH', `/api/staff/kitchen/queue/${kitchenRecord.id}/status`, {
    staff: true,
    body: { stage: 'PREPARING', staffUserId: STAFF_USER },
  }),
);
await step('milestone READY', () => milestone('READY'));
await step('shipping is blocked without batch traceability', () =>
  milestone('SHIPPED', { trackingNumber: '1ZSMOKE' }, 409),
);

const batch = await step('create, log and release a frozen batch', async () => {
  const created = await call('POST', '/api/staff/kitchen/batches', {
    staff: true,
    body: {
      lotCode: `SMOKE-${run}`,
      recipeName: 'Palm Butter',
      plannedQuantity: 10,
      unit: 'tray',
      preparedByUserId: STAFF_USER,
    },
    expect: [200, 201],
  });
  const hoursAgo = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString();
  await call('POST', `/api/staff/kitchen/batches/${created.id}/temperature-logs`, {
    staff: true,
    body: {
      eventType: 'FREEZE',
      measuredTemperatureF: -5,
      measuredAt: hoursAgo(1),
      recordedByUserId: STAFF_USER,
      withinLimit: true,
    },
    expect: [200, 201],
  });
  const released = await call('PATCH', `/api/staff/kitchen/batches/${created.id}/release`, {
    staff: true,
    body: {
      preparedAt: hoursAgo(6),
      freezeStartedAt: hoursAgo(5),
      freezeCompletedAt: hoursAgo(1),
      useByDate: new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10),
      releasedByUserId: STAFF_USER,
    },
  });
  assert.equal(released.status, 'RELEASED');
  return created;
});

await step('allocate the batch to the order item', async () => {
  const trace = await call('GET', `/api/staff/kitchen/queue/${kitchenRecord.id}/traceability`, {
    staff: true,
  });
  for (const item of trace.items)
    await call('POST', `/api/staff/kitchen/batches/${batch.id}/allocations`, {
      staff: true,
      body: {
        orderItemId: item.id,
        quantityAllocated: item.quantity,
        packageIdentifier: `PKG-${run}`,
        packedByUserId: STAFF_USER,
      },
      expect: [200, 201],
    });
});

await step('milestone SHIPPED with tracking', async () => {
  const data = await milestone('SHIPPED', { trackingNumber: '1ZSMOKE' });
  assert.equal(data.status, 'SHIPPED');
});

await step('shipped orders cannot be cancelled', () =>
  call('POST', `/api/orders/${placed.orderId}/cancel`, {
    headers: { ...guest, 'x-idempotency-key': `smoke-cancel-${run}` },
    body: { reason: 'smoke test' },
    expect: 409,
  }),
);

const account = { email: `smoke-account-${run}@example.com`, password: 'correct horse battery staple' };
await step('register, verify email and sign in', async () => {
  const registered = await call('POST', '/api/auth/register', {
    body: { ...account, firstName: 'Smoke', lastName: 'Account', phone: '3465550101' },
    expect: [200, 201],
  });
  assert.ok(
    registered.developmentVerificationToken,
    'API must run with APP_ENVIRONMENT=development for this check',
  );
  await call('POST', '/api/auth/login', { body: account, expect: 401 });
  await call('POST', '/api/auth/verify-email', {
    body: { token: registered.developmentVerificationToken },
    expect: [200, 201],
  });
  const session = await call('POST', '/api/auth/login', { body: account, expect: [200, 201] });
  await call('GET', '/api/orders/history', { headers: { authorization: `Bearer ${session.accessToken}` } });
});

if (process.env.DATABASE_URL) {
  await step('worker delivers every outbox email', async () => {
    const { default: pg } = await import('pg');
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    try {
      const expected = [
        'ORDER_PLACED_NOTIFICATION',
        'ORDER_PAYMENT_VERIFIED',
        'CUSTOMER_STATUS_RECEIVED',
        'CUSTOMER_STATUS_READY',
        'CUSTOMER_STATUS_SHIPPED',
      ];
      await eventually('outbox delivery', async () => {
        const rows = await db.query(
          `SELECT event_type,published_at IS NOT NULL published,last_error FROM transactional_outbox WHERE aggregate_id=$1`,
          [placed.orderId],
        );
        const published = rows.rows.filter((row) => row.published).map((row) => row.event_type);
        return expected.every((type) => published.includes(type));
      });
      const verification = await db.query(
        `SELECT count(*)::int n FROM transactional_outbox WHERE event_type='CUSTOMER_EMAIL_VERIFICATION' AND payload->>'recipient'=$1 AND published_at IS NOT NULL`,
        [account.email],
      );
      assert.equal(verification.rows[0].n, 1);
    } finally {
      await db.end();
    }
  });
}

console.log(`\nSmoke test passed for order ${placed.orderNumber}.`);

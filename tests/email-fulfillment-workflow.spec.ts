import { doesNotMatchSource, matchSource } from './source-match.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { FulfillmentService } from '../apps/api/dist/fulfillment/fulfillment.service.js';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('confirmed email milestone is atomic and creates one customer notification event', async () => {
  const queries: string[] = [];
  const client = {
    query: async (sql: string) => {
      queries.push(sql);
      if (sql.startsWith('SELECT o.id'))
        return {
          rowCount: 1,
          rows: [
            {
              id: '11111111-1111-4111-8111-111111111111',
              order_number: 'FK-TEST',
              status: 'CONFIRMED',
              payment_verification_state: 'VERIFIED',
            },
          ],
        };
      if (sql.includes('INSERT INTO transactional_outbox')) return { rowCount: 1, rows: [{ id: 'event' }] };
      if (sql.includes('SELECT id,stage FROM kitchen_queue_records'))
        return { rowCount: 1, rows: [{ id: 'kitchen', stage: 'CONFIRMED' }] };
      return { rowCount: 1, rows: [] };
    },
  };
  const db = { transaction: async (fn: (value: typeof client) => unknown) => fn(client) };
  const config = {
    getOrThrow: () => 'test-only-fulfillment-secret-at-least-32-characters',
    get: () => undefined,
  };
  const service = new FulfillmentService(db as never, config as never);
  const result = await service.applyMilestone({
    orderId: '11111111-1111-4111-8111-111111111111',
    milestone: 'RECEIVED',
    source: 'STAFF_DASHBOARD',
  });
  assert.equal(result.status, 'CONFIRMED');
  assert.ok(queries.some((sql) => sql.includes('INSERT INTO transactional_outbox')));
  assert.ok(queries.some((sql) => sql.includes('order_status_history')));
});

test('email fulfillment cannot confirm an unverified manual payment', async () => {
  const client = {
    query: async () => ({
      rowCount: 1,
      rows: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          order_number: 'FK-TEST',
          status: 'PAYMENT_REVIEW',
          payment_verification_state: 'PENDING',
        },
      ],
    }),
  };
  const db = { transaction: async (fn: (value: typeof client) => unknown) => fn(client) };
  const config = {
    getOrThrow: () => 'test-only-fulfillment-secret-at-least-32-characters',
    get: () => undefined,
  };
  const service = new FulfillmentService(db as never, config as never);
  await assert.rejects(
    () =>
      service.applyMilestone({
        orderId: '11111111-1111-4111-8111-111111111111',
        milestone: 'RECEIVED',
        source: 'STAFF_DASHBOARD',
      }),
    /Cleared payment must be verified/,
  );
});

test('inbound reply path requires HMAC, owner sender, replay claim and strict commands', () => {
  const source =
    read('apps/api/src/fulfillment/fulfillment.service.ts') +
    read('apps/api/src/fulfillment/fulfillment.controller.ts');
  for (const fragment of [
    'x-inbound-signature',
    'INBOUND_EMAIL_',
    'timingSafeEqual',
    'ORDER_NOTIFICATION_EMAIL',
    'CUSTOMER_STATUS_',
  ])
    matchSource(source, new RegExp(fragment));
  matchSource(source, /FATU\\s\+/);
});

test('email-first UI and worker contain no active physical printer integration', () => {
  const worker = read('apps/worker/src/main.ts');
  const dashboard = read('apps/storefront/src/components/KitchenDashboard.tsx');
  doesNotMatchSource(worker, /PRINT_BRIDGE_URL|PRINT_BRIDGE_TOKEN|dispatch-print|printWorker/);
  doesNotMatchSource(dashboard, /print_jobs|Retry.*print|NEXT_PUBLIC_PRINT/);
  matchSource(dashboard, /Email-first fulfillment is active/);
});

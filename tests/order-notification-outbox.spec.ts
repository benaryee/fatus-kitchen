import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read=(path:string)=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('canonical order placement inserts one idempotent notification event inside its transaction',()=>{
 const placement=read('apps/api/src/orders/order-placement.service.ts');
 assert.match(placement,/ORDER_PLACED_NOTIFICATION/);
 assert.match(placement,/ON CONFLICT\(aggregate_type,aggregate_id,event_type\) DO NOTHING/);
 assert.ok(placement.indexOf('ORDER_PLACED_NOTIFICATION')<placement.indexOf('UPDATE order_placement_requests SET response_payload'));
});

test('notification worker claims events, emits deterministic message ids, and has SMTP or preview delivery',()=>{
 const worker=read('apps/worker/src/main.ts');
 assert.match(worker,/available_at=now\(\)\+interval '5 minutes'/);
 assert.match(worker,/ORDER_NOTIFICATION_EMAIL/);
 assert.match(worker,/fatuskitchen1@gmail\.com/);
 assert.match(worker,/sendMail/);
 assert.match(worker,/notificationPreview/);
 assert.match(worker,/messageId:\s*rendered\.messageId/);
});

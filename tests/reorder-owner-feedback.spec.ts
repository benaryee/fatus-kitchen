import { matchSource } from './source-match.ts';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
const read = (path: string) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
test('fast reorder is limited to completed canonical orders', async () => {
  const service = await read('apps/api/src/orders/order-access.service.ts');
  matchSource(service, /order_status!=='COMPLETED'/);
  matchSource(service, /o\.status='COMPLETED'/);
  matchSource(service, /Only completed orders are eligible/);
});
test('reorder rebuild queries current variants and keeps checkout revalidation', async () => {
  const service = await read('apps/api/src/orders/order-access.service.ts');
  matchSource(service, /catalog_product_variants/);
  matchSource(service, /publication_status!='ACTIVE'|publication_status!=='ACTIVE'/);
  matchSource(service, /requiresCheckoutRevalidation:true/);
  matchSource(service, /destination tax/);
  matchSource(service, /\$50 shipping/);
  matchSource(service, /\$160 qualifying minimum/);
});
test('registered and guest reorder actions are present', async () => {
  const [controller, registered, guest] = await Promise.all([
    read('apps/api/src/orders/order-access.controller.ts'),
    read('apps/storefront/src/components/RegisteredOrders.tsx'),
    read('apps/storefront/src/components/GuestOrders.tsx'),
  ]);
  matchSource(controller, /history\/reorder-last/);
  matchSource(registered, /Reorder Last Order/);
  matchSource(guest, /Reorder Last Order/);
});
test('kitchen completion synchronizes canonical order status', async () => {
  const service = await read('apps/api/src/kitchen/kitchen.service.ts');
  matchSource(service, /UPDATE orders SET status/);
  matchSource(service, /COMPLETED/);
});
test('owner feedback is preview-only and persisted by migration 009', async () => {
  const [service, migration, page, runbook] = await Promise.all([
    read('apps/api/src/preview/owner-feedback.service.ts'),
    read('sql/009_reorder_and_owner_feedback_v1_7.sql'),
    read('apps/storefront/src/app/owner-review/page.tsx'),
    read('OWNER_REVIEW_FEEDBACK_WORKFLOW.md'),
  ]);
  matchSource(service, /APP_ENVIRONMENT.*preview/);
  matchSource(migration, /owner_preview_feedback/);
  matchSource(page, /preview\.fatukitchens\.com\/owner-review/);
  matchSource(runbook, /LAUNCH_BLOCKER/);
});

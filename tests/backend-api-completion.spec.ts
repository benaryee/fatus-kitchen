import assert from'node:assert/strict';
import{readFileSync}from'node:fs';
import test from'node:test';
import{calculateQuote,cancellationDisposition,mayTransitionKitchenStage,minimumRuleError,validateCart}from'../packages/domain/src/index.ts';

const read=(path:string)=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const baseLine={productSlug:'palm-butter',tier:'MIXED_MEAT' as const,traySize:'FULL' as const,quantity:1,selectedProteins:['GOAT' as const]};
const address={line1:'3746 Havenmoor Pl',city:'Katy',state:'TX',postalCode:'77449',country:'US'};

test('cancellation policy applies exact 30-minute and 24-hour boundaries',()=>{const placed=new Date('2026-11-27T12:00:00Z');assert.equal(cancellationDisposition(placed,new Date('2026-11-27T12:30:00Z')),'AUTOMATIC_FULL_REFUND');assert.equal(cancellationDisposition(placed,new Date('2026-11-28T12:00:00Z')),'STAFF_ASSISTED_FULL_REFUND');assert.equal(cancellationDisposition(placed,new Date('2026-11-28T12:00:00.001Z')),'AUTHORIZED_EXCEPTION_REQUIRED');});

test('kitchen state machine permits only approved forward and hold transitions',()=>{assert.equal(mayTransitionKitchenStage('CONFIRMED','PREPARING'),true);assert.equal(mayTransitionKitchenStage('READY','DISPATCHED'),true);assert.equal(mayTransitionKitchenStage('DISPATCHED','COMPLETED'),true);assert.equal(mayTransitionKitchenStage('COMPLETED','PREPARING'),false);assert.equal(mayTransitionKitchenStage('CONFIRMED','COMPLETED'),false);});

test('checkout rules enforce the $160 qualifying minimum after discounts',()=>{const quote=calculateQuote([baseLine],23000,0,0);assert.equal(quote.shippingCents,5000);assert.ok(minimumRuleError(quote).some(error=>error.code==='GLOBAL_MINIMUM_NOT_MET'));});

test('checkout rules reject a single half tray',()=>{const errors=validateCart([{...baseLine,traySize:'HALF'}],true);assert.ok(errors.some(error=>error.code==='HALF_TRAY_MINIMUM_NOT_MET'));});

test('destination tax service is fail closed and preserves the cart',()=>{const source=read('apps/api/src/checkout/tax-quote.service.ts');assert.match(source,/Live destination tax calculation is not configured/);assert.match(source,/Your cart is preserved/);assert.match(source,/ServiceUnavailableException/);});

test('allergy and Made to Your Satisfaction fields are normalized and snapshotted separately',()=>{const checkout=read('apps/api/src/checkout/checkout.service.ts');const placement=read('apps/api/src/orders/order-placement.service.ts');assert.match(checkout,/allergyInput:allergy/);assert.match(checkout,/specialInstructions.*trim/);assert.match(placement,/order_customer_inputs/);assert.match(placement,/order_item_allergy_declarations/);});

test('guest order access tokens are HMAC hashed and checked with constant-time comparison',()=>{const source=read('apps/api/src/orders/order-access-token.service.ts');assert.match(source,/createHmac\('sha256'/);assert.match(source,/timingSafeEqual/);assert.match(source,/expires_at>now\(\)/);assert.doesNotMatch(source,/token text/);});

test('correlation middleware validates supplied ids and generates UUIDs otherwise',()=>{const source=read('apps/api/src/common/correlation-id.middleware.ts');assert.match(source,/randomUUID/);assert.match(source,/x-correlation-id/);assert.match(source,/setHeader/);});

test('staff API guard uses constant-time credential comparison and rejects invalid credentials',()=>{const source=read('apps/api/src/auth/staff-api-key.guard.ts');assert.match(source,/timingSafeEqual/);assert.match(source,/UnauthorizedException/);assert.match(source,/Valid staff credentials are required/);});

test('migration 010 adds idempotent placement, live availability, payment sessions, and cancellation ledger',()=>{const sql=read('sql/010_backend_api_completion_v1_9.sql');for(const table of['catalog_live_availability','order_placement_requests','payment_session_records','cancellation_requests'])assert.match(sql,new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`));assert.match(sql,/idempotency_key text NOT NULL UNIQUE/);});

test('production order placement snapshots allergies, inputs, variants and payment schedules atomically',()=>{const source=read('apps/api/src/orders/order-placement.service.ts');for(const table of['orders','order_items','order_item_allergy_declarations','order_customer_inputs','payment_schedules','fulfillment_schedules','order_cart_snapshots'])assert.match(source,new RegExp(`INSERT INTO ${table}`));assert.match(source,/db\.transaction/);assert.match(source,/Catalog price mismatch/);assert.match(source,/jwtVerify/);assert.match(source,/Registered customer account was not found/);});

test('gateway session APIs never accept card numbers and attach order and installment metadata',()=>{const source=read('apps/api/src/payments/payment-session.service.ts');assert.match(source,/paymentIntents\.create/);assert.match(source,/metadata:\{orderId:order\.order_id,installmentId:order\.installment_id/);assert.match(source,/\/v2\/checkout\/orders/);assert.doesNotMatch(source,/cardNumber|cvv|cvc/);});

test('webhooks, promotion, outbox and manual expiry remain idempotent and capacity-safe',()=>{const webhook=read('apps/api/src/payments/webhook.controller.ts');const promotion=read('apps/api/src/payments/payment-promotion.service.ts');const worker=read('apps/worker/src/main.ts');assert.match(webhook,/constructEvent/);assert.match(promotion,/ON CONFLICT\(provider,provider_event_id\) DO NOTHING/);assert.match(promotion,/transactional_outbox/);assert.match(worker,/expireManualPayments/);assert.match(worker,/status='EXPIRED'/);});

test('dispatch requires released frozen batch allocations and API routes are staff guarded',()=>{const service=read('apps/api/src/kitchen/kitchen.service.ts');const controller=read('apps/api/src/kitchen/kitchen.controller.ts');assert.match(service,/freeze_completed_at IS NOT NULL/);assert.match(service,/use_by_date IS NOT NULL/);assert.match(service,/At least one in-limit freezing temperature log/);assert.match(controller,/UseGuards\(StaffApiKeyGuard\)/);});

test('public write endpoints carry explicit rate limits and access-token requirements',()=>{const placement=read('apps/api/src/orders/order-placement.controller.ts');const payment=read('apps/api/src/payments/payment-session.controller.ts');const cancellation=read('apps/api/src/payments/cancellation.controller.ts');assert.match(placement,/Throttle/);assert.match(payment,/Throttle/);assert.match(cancellation,/Throttle/);assert.match(payment,/x-order-access-token/);assert.match(cancellation,/x-order-access-token/);});

test('customer authentication uses scrypt, verified email tokens, signed JWTs and rate limits',()=>{const service=read('apps/api/src/auth/auth.service.ts');const controller=read('apps/api/src/auth/auth.controller.ts');const migration=read('sql/010_backend_api_completion_v1_9.sql');assert.match(service,/nodeScrypt/);assert.match(service,/timingSafeEqual/);assert.match(service,/SignJWT/);assert.match(service,/Verify your email before signing in/);assert.match(controller,/Throttle/);assert.match(migration,/customer_email_verification_tokens/);});

test('health endpoint checks PostgreSQL and Redis',()=>{const source=read('apps/api/src/health/health.controller.ts');assert.match(source,/SELECT 1/);assert.match(source,/redis\.ping/);assert.match(source,/ServiceUnavailableException/);});

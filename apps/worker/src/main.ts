import { createFulfillmentActionToken, type FulfillmentMilestone } from '@fatu/domain';
import { Queue, Worker, type Job } from 'bullmq';
import { Redis } from 'ioredis';
import nodemailer from 'nodemailer';
import { Pool } from 'pg';
import { renderCustomerStatusEmail } from './customer-status-email.js';
import { renderOrderNotification, type OrderNotificationSource } from './order-notification.js';
import { renderVerificationEmail } from './verification-email.js';

const databaseUrl = required('DATABASE_URL');
const redisUrl = required('REDIS_URL');
const kitchenQueueName = process.env.KITCHEN_QUEUE_NAME || 'kitchen-prep';
const concurrency = Number(process.env.QUEUE_CONCURRENCY || 4);
const publicBaseUrl = (process.env.PUBLIC_BASE_URL || 'https://fatukitchens.com').replace(/\/$/, '');
const fulfillmentActionSecret = required('FULFILLMENT_ACTION_SECRET');
const db = new Pool({ connectionString: databaseUrl, max: 8, application_name: 'fatu-kitchen-worker' });
const redis = new Redis(redisUrl, { maxRetriesPerRequest: null });
const kitchenQueue = new Queue(kitchenQueueName, { connection: redis });
const notificationRecipient = process.env.ORDER_NOTIFICATION_EMAIL?.trim() || 'fatuskitchen1@gmail.com';
const notificationMode =
  process.env.ORDER_NOTIFICATION_MODE?.trim().toLowerCase() === 'smtp' ? 'smtp' : 'preview';
const smtpUrl = usable(process.env.SMTP_URL);
const smtpHost = usable(process.env.SMTP_HOST);
const smtpUser = usable(process.env.SMTP_USER);
const smtpPassword = usable(process.env.SMTP_PASSWORD);
const smtpConfigured =
  notificationMode === 'smtp' && Boolean(smtpUrl || (smtpHost && smtpUser && smtpPassword));
const mailer = smtpConfigured
  ? nodemailer.createTransport(
      smtpUrl || {
        host: smtpHost!,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === 'true',
        auth: { user: smtpUser!, pass: smtpPassword! },
      },
    )
  : null;

function required(key: string) {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is required`);
  return value;
}

function usable(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed && !trimmed.includes('<replace-') && !trimmed.startsWith('CHANGE_ME') ? trimmed : undefined;
}

function actionUrl(orderId: string, orderNumber: string, milestone: FulfillmentMilestone) {
  const token = createFulfillmentActionToken(
    { orderId, orderNumber, milestone, expiresAt: Date.now() + 14 * 24 * 60 * 60_000 },
    fulfillmentActionSecret,
  );
  return `${publicBaseUrl}/fulfillment-action?token=${encodeURIComponent(token)}`;
}

async function pumpOutbox() {
  const events = await db.query<{ id: string; aggregate_id: string; payload: { orderId: string } }>(
    `UPDATE transactional_outbox SET attempts=attempts+1 WHERE id IN(SELECT id FROM transactional_outbox WHERE event_type='ORDER_PAYMENT_VERIFIED' AND published_at IS NULL AND available_at<=now() ORDER BY created_at LIMIT 25 FOR UPDATE SKIP LOCKED) RETURNING id,aggregate_id,payload`,
  );
  for (const event of events.rows) {
    try {
      await kitchenQueue.add(
        'prepare-order',
        { orderId: event.payload.orderId || event.aggregate_id, outboxId: event.id },
        {
          jobId: `order-${event.aggregate_id}`,
          attempts: 5,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: 500,
          removeOnFail: 1000,
        },
      );
      await db.query(`UPDATE transactional_outbox SET published_at=now(),last_error=NULL WHERE id=$1`, [
        event.id,
      ]);
    } catch (error) {
      await db.query(
        `UPDATE transactional_outbox SET last_error=$2,available_at=now()+interval '30 seconds' WHERE id=$1`,
        [event.id, error instanceof Error ? error.message : String(error)],
      );
    }
  }
}

async function expireManualPayments() {
  await db.query(
    `WITH expired AS(UPDATE manual_payment_intents SET status='EXPIRED',updated_at=now() WHERE status IN('PENDING_MANUAL_VERIFICATION','UNDERPAID_PENDING_RESOLUTION') AND expires_at<=now() RETURNING order_id) UPDATE orders o SET status='CANCELLED',payment_status='FAILED',updated_at=now() FROM expired e WHERE o.id=e.order_id AND o.status IN('AWAITING_PAYMENT','PAYMENT_REVIEW')`,
  );
  await db.query(
    `UPDATE order_operational_state s SET payment_verification_state='FAILED',updated_at=now() WHERE payment_verification_state IN('PENDING','UNDERPAID') AND EXISTS(SELECT 1 FROM manual_payment_intents m WHERE m.order_id=s.order_id AND m.status='EXPIRED')`,
  );
}

async function orderNotificationSource(orderId: string): Promise<OrderNotificationSource> {
  const result = await db.query<any>(
    `SELECT o.id order_id,o.order_number,o.placed_at,o.order_type::text,o.payment_plan::text,o.payment_status::text,o.merchandise_subtotal,o.discount_total,o.tax_total,o.shipping_total,o.tip_total,o.grand_total,o.qualifying_total,c.first_name,c.last_name,c.email,c.phone,a.line1,a.line2,a.city,a.state_code,a.postal_code,a.country_code,input.allergy_input,input.special_instructions,s.status::text installment_status,s.required_to_confirm,s.balance_remaining,COALESCE(m.method::text,'NOT_SELECTED') payment_method FROM orders o JOIN customers c ON c.id=o.customer_id JOIN order_addresses a ON a.order_id=o.id AND a.address_type='SHIPPING' JOIN order_customer_inputs input ON input.order_id=o.id JOIN payment_schedules s ON s.order_id=o.id LEFT JOIN LATERAL(SELECT method FROM manual_payment_intents WHERE order_id=o.id ORDER BY created_at LIMIT 1)m ON true WHERE o.id=$1`,
    [orderId],
  );
  if (!result.rowCount) throw new Error(`Canonical order ${orderId} was not found for notification.`);
  const row = result.rows[0];
  const items = await db.query<any>(
    `SELECT i.product_name_snapshot name,i.sku_snapshot sku,i.quantity,i.unit_final_price,i.line_total,COALESCE(v.tier::text,split_part(i.sku_snapshot,'-',2)) tier,COALESCE(v.tray_size::text,split_part(i.sku_snapshot,'-',3)) tray_size,COALESCE((SELECT jsonb_agg(x.value_name_snapshot ORDER BY x.sort_order,x.id) FROM order_item_selections x WHERE x.order_item_id=i.id AND x.selection_type='PROTEIN'),'[]'::jsonb) proteins FROM order_items i LEFT JOIN catalog_product_variants v ON v.id=i.variant_id WHERE i.order_id=$1 ORDER BY i.created_at`,
    [orderId],
  );
  const cents = (value: unknown) => Math.round(Number(value) * 100);
  const staffBase = (process.env.STAFF_DASHBOARD_URL || publicBaseUrl).replace(/\/$/, '');
  return {
    orderId: row.order_id,
    orderNumber: row.order_number,
    placedAt: new Date(row.placed_at).toISOString(),
    orderType: row.order_type,
    paymentMethod: row.payment_method,
    paymentPlan: row.payment_plan,
    paymentStatus: row.payment_status,
    installmentStatus: row.installment_status,
    amountDueCents: cents(row.required_to_confirm),
    balanceRemainingCents: cents(row.balance_remaining),
    customer: { fullName: `${row.first_name} ${row.last_name}`.trim(), email: row.email, phone: row.phone },
    address: {
      line1: row.line1,
      line2: row.line2 || undefined,
      city: row.city,
      state: row.state_code,
      postalCode: row.postal_code,
      country: row.country_code,
    },
    items: items.rows.map((item) => ({
      name: item.name,
      sku: item.sku,
      tier: item.tier,
      traySize: item.tray_size,
      quantity: Number(item.quantity),
      unitPriceCents: cents(item.unit_final_price),
      lineTotalCents: cents(item.line_total),
      proteins: Array.isArray(item.proteins) ? item.proteins : [],
    })),
    merchandiseSubtotalCents: cents(row.merchandise_subtotal),
    discountCents: cents(row.discount_total),
    taxCents: cents(row.tax_total),
    shippingCents: cents(row.shipping_total),
    tipCents: cents(row.tip_total),
    qualifyingTotalCents: cents(row.qualifying_total),
    grandTotalCents: cents(row.grand_total),
    allergyInformation: row.allergy_input,
    specialInstructions: row.special_instructions || undefined,
    staffUrl: `${staffBase}/kitchen?order=${encodeURIComponent(orderId)}`,
    fulfillmentActions: {
      received: actionUrl(orderId, row.order_number, 'RECEIVED'),
      ready: actionUrl(orderId, row.order_number, 'READY'),
      shipped: actionUrl(orderId, row.order_number, 'SHIPPED'),
    },
  };
}

async function pumpOrderNotifications() {
  const events = await db.query<{ id: string; aggregate_id: string }>(
    `UPDATE transactional_outbox SET attempts=attempts+1,available_at=now()+interval '5 minutes' WHERE id IN(SELECT id FROM transactional_outbox WHERE event_type='ORDER_PLACED_NOTIFICATION' AND published_at IS NULL AND available_at<=now() ORDER BY created_at LIMIT 10 FOR UPDATE SKIP LOCKED) RETURNING id,aggregate_id`,
  );
  for (const event of events.rows) {
    try {
      const source = await orderNotificationSource(event.aggregate_id);
      const rendered = renderOrderNotification(source);
      if (mailer) {
        await mailer.sendMail({
          from: process.env.SMTP_FROM || `Fatu's Kitchen Orders <${notificationRecipient}>`,
          replyTo: notificationRecipient,
          to: notificationRecipient,
          subject: rendered.subject,
          text: rendered.text,
          html: rendered.html,
          messageId: rendered.messageId,
          headers: { 'X-Fatu-Order-ID': source.orderId, 'X-Fatu-Order-Number': source.orderNumber },
        });
        await completeEmailEvent(event.id, {
          delivery: {
            mode: 'SMTP',
            recipient: notificationRecipient,
            messageId: rendered.messageId,
            sentAt: new Date().toISOString(),
          },
        });
      } else {
        await completeEmailEvent(event.id, {
          notificationPreview: {
            mode: 'SANDBOX_PREVIEW',
            recipient: notificationRecipient,
            ...rendered,
            renderedAt: new Date().toISOString(),
          },
        });
      }
      console.info(mailer ? 'order-notification-sent' : 'order-notification-preview', {
        orderNumber: source.orderNumber,
        recipient: notificationRecipient,
        messageId: rendered.messageId,
      });
    } catch (error) {
      await failEmailEvent(event.id, error);
    }
  }
}

async function pumpCustomerStatusNotifications() {
  const events = await db.query<{
    id: string;
    aggregate_id: string;
    event_type: string;
    payload: { milestone?: FulfillmentMilestone; trackingNumber?: string };
  }>(
    `UPDATE transactional_outbox SET attempts=attempts+1,available_at=now()+interval '5 minutes' WHERE id IN(SELECT id FROM transactional_outbox WHERE event_type LIKE 'CUSTOMER_STATUS_%' AND published_at IS NULL AND available_at<=now() ORDER BY created_at LIMIT 20 FOR UPDATE SKIP LOCKED) RETURNING id,aggregate_id,event_type,payload`,
  );
  for (const event of events.rows) {
    try {
      const milestone = (event.payload.milestone ||
        event.event_type.replace('CUSTOMER_STATUS_', '')) as FulfillmentMilestone;
      const result = await db.query<any>(
        `SELECT o.order_number,c.first_name,c.last_name,c.email,s.dispatch_payload->>'trackingNumber' tracking_number FROM orders o JOIN customers c ON c.id=o.customer_id JOIN order_cart_snapshots s ON s.order_id=o.id WHERE o.id=$1`,
        [event.aggregate_id],
      );
      if (!result.rowCount)
        throw new Error(`Order ${event.aggregate_id} was not found for customer status email.`);
      const row = result.rows[0];
      const rendered = renderCustomerStatusEmail({
        orderId: event.aggregate_id,
        orderNumber: row.order_number,
        customerName: `${row.first_name} ${row.last_name}`.trim(),
        customerEmail: row.email,
        milestone,
        trackingNumber: event.payload.trackingNumber || row.tracking_number || undefined,
        orderStatusUrl: `${publicBaseUrl}/orders`,
      });
      if (mailer) {
        await mailer.sendMail({
          from: process.env.SMTP_FROM || `Fatu's Kitchen <${notificationRecipient}>`,
          replyTo: notificationRecipient,
          to: row.email,
          subject: rendered.subject,
          text: rendered.text,
          html: rendered.html,
          messageId: rendered.messageId,
        });
        await completeEmailEvent(event.id, {
          delivery: {
            mode: 'SMTP',
            recipient: row.email,
            messageId: rendered.messageId,
            sentAt: new Date().toISOString(),
          },
        });
      } else {
        await completeEmailEvent(event.id, {
          notificationPreview: {
            mode: 'SANDBOX_PREVIEW',
            recipient: row.email,
            ...rendered,
            renderedAt: new Date().toISOString(),
          },
        });
      }
      console.info(mailer ? 'customer-status-sent' : 'customer-status-preview', {
        orderNumber: row.order_number,
        milestone,
        messageId: rendered.messageId,
      });
    } catch (error) {
      await failEmailEvent(event.id, error);
    }
  }
}

async function pumpVerificationEmails() {
  const events = await db.query<{
    id: string;
    aggregate_id: string;
    payload: { recipient: string; verificationUrl: string };
  }>(
    `UPDATE transactional_outbox SET attempts=attempts+1,available_at=now()+interval '5 minutes' WHERE id IN(SELECT id FROM transactional_outbox WHERE event_type='CUSTOMER_EMAIL_VERIFICATION' AND published_at IS NULL AND available_at<=now() ORDER BY created_at LIMIT 20 FOR UPDATE SKIP LOCKED) RETURNING id,aggregate_id,payload`,
  );
  for (const event of events.rows) {
    try {
      const rendered = renderVerificationEmail({
        tokenId: event.aggregate_id,
        recipient: event.payload.recipient,
        verificationUrl: event.payload.verificationUrl,
      });
      if (mailer) {
        await mailer.sendMail({
          from: process.env.SMTP_FROM || `Fatu's Kitchen <${notificationRecipient}>`,
          replyTo: notificationRecipient,
          to: event.payload.recipient,
          subject: rendered.subject,
          text: rendered.text,
          html: rendered.html,
          messageId: rendered.messageId,
        });
        // The URL carries a live login-activation token; drop it once delivered.
        await completeEmailEvent(
          event.id,
          { delivery: { mode: 'SMTP', messageId: rendered.messageId, sentAt: new Date().toISOString() } },
          ['verificationUrl'],
        );
      } else {
        await completeEmailEvent(event.id, {
          notificationPreview: {
            mode: 'SANDBOX_PREVIEW',
            recipient: event.payload.recipient,
            ...rendered,
            renderedAt: new Date().toISOString(),
          },
        });
      }
      console.info(mailer ? 'verification-email-sent' : 'verification-email-preview', {
        messageId: rendered.messageId,
      });
    } catch (error) {
      await failEmailEvent(event.id, error);
    }
  }
}

async function completeEmailEvent(id: string, payload: Record<string, unknown>, removeKeys: string[] = []) {
  await db.query(
    `UPDATE transactional_outbox SET published_at=now(),last_error=NULL,payload=(payload-$3::text[])||$2::jsonb WHERE id=$1`,
    [id, JSON.stringify(payload), removeKeys],
  );
}

async function failEmailEvent(id: string, error: unknown) {
  await db.query(
    `UPDATE transactional_outbox SET last_error=$2,available_at=now()+interval '2 minutes' WHERE id=$1`,
    [id, error instanceof Error ? error.message : String(error)],
  );
}

const kitchenWorker = new Worker(
  kitchenQueueName,
  async (job: Job<{ orderId: string }>) => {
    const result = await db.query<{ id: string }>(
      `INSERT INTO kitchen_queue_records(order_id,queue_job_id,allergy_alert,customer_comment_review_required) SELECT $1,$2,true,COALESCE(length(trim(input.special_instructions))>0,false) FROM order_customer_inputs input WHERE input.order_id=$1 ON CONFLICT(order_id) DO UPDATE SET queue_job_id=EXCLUDED.queue_job_id,updated_at=now() RETURNING id`,
      [job.data.orderId, String(job.id)],
    );
    if (!result.rowCount) throw new Error(`Order ${job.data.orderId} has no customer input snapshot.`);
    await db.query(
      `UPDATE order_operational_state SET kitchen_queued_at=COALESCE(kitchen_queued_at,now()),updated_at=now() WHERE order_id=$1 AND payment_verification_state='VERIFIED'`,
      [job.data.orderId],
    );
    return { recordId: result.rows[0].id, fulfillmentMode: 'EMAIL_AND_DASHBOARD' };
  },
  { connection: redis, concurrency },
);

kitchenWorker.on('error', (error: Error) => console.error('kitchen-worker', error));
redis.on('error', (error: Error) => console.error('redis', error));
const outboxTimer = setInterval(
  () => void pumpOutbox().catch((error: unknown) => console.error('outbox', error)),
  2000,
);
const notificationTimer = setInterval(() => {
  void pumpOrderNotifications().catch((error: unknown) => console.error('order-notifications', error));
  void pumpCustomerStatusNotifications().catch((error: unknown) =>
    console.error('customer-status-notifications', error),
  );
  void pumpVerificationEmails().catch((error: unknown) => console.error('verification-emails', error));
}, 5000);
const expiryTimer = setInterval(
  () => void expireManualPayments().catch((error: unknown) => console.error('manual-expiry', error)),
  60_000,
);
outboxTimer.unref();
notificationTimer.unref();
expiryTimer.unref();
void pumpOutbox();
void pumpOrderNotifications();
void pumpCustomerStatusNotifications();
void pumpVerificationEmails();
void expireManualPayments();

async function shutdown() {
  clearInterval(outboxTimer);
  clearInterval(notificationTimer);
  clearInterval(expiryTimer);
  await Promise.all([kitchenWorker.close(), kitchenQueue.close()]);
  await mailer?.close();
  await redis.quit();
  await db.end();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());

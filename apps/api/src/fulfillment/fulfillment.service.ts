import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { verifyFulfillmentActionToken, type FulfillmentMilestone } from '@fatu/domain';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { DatabaseService } from '../config/database.service.js';
import type { InboundFulfillmentEmailDto } from './fulfillment.dto.js';

interface ApplyMilestoneInput {
  orderId?: string;
  orderNumber?: string;
  milestone: FulfillmentMilestone;
  trackingNumber?: string;
  staffUserId?: string;
  source: 'SIGNED_EMAIL_ACTION' | 'INBOUND_EMAIL_REPLY' | 'STAFF_DASHBOARD';
  note?: string;
}
const STATUS_RANK: Record<string, number> = {
  AWAITING_PAYMENT: 0,
  PAYMENT_REVIEW: 0,
  CONFIRMED: 1,
  PREPARING: 1,
  READY: 2,
  SHIPPED: 3,
  COMPLETED: 4,
};

@Injectable()
export class FulfillmentService {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
  ) {}

  previewAction(token: string) {
    const claims = this.verifyToken(token);
    return {
      valid: true,
      orderId: claims.orderId,
      orderNumber: claims.orderNumber,
      milestone: claims.milestone,
      expiresAt: new Date(claims.expiresAt).toISOString(),
      trackingOptional: claims.milestone === 'SHIPPED',
    };
  }

  async applySignedAction(token: string, trackingNumber?: string) {
    const claims = this.verifyToken(token);
    return this.applyMilestone({
      ...claims,
      trackingNumber,
      source: 'SIGNED_EMAIL_ACTION',
      note: 'Owner confirmed from the signed fulfillment email action.',
    });
  }

  applyStaffAction(orderId: string, input: Omit<ApplyMilestoneInput, 'orderId' | 'source'>) {
    return this.applyMilestone({ ...input, orderId, source: 'STAFF_DASHBOARD' });
  }

  async applyInboundReply(
    body: InboundFulfillmentEmailDto,
    rawBody: Buffer,
    timestamp: string,
    signature: string,
  ) {
    this.verifyInboundSignature(rawBody, timestamp, signature);
    const owner =
      this.config.get<string>('ORDER_NOTIFICATION_EMAIL')?.trim().toLowerCase() || 'fatuskitchen1@gmail.com';
    const sender =
      body.from
        .match(/<([^>]+)>/)?.[1]
        ?.trim()
        .toLowerCase() || body.from.trim().toLowerCase();
    if (sender !== owner)
      throw new ForbiddenException(
        'Inbound fulfillment commands are accepted only from the configured owner address.',
      );
    const command = `${body.subject}\n${body.text}`.match(
      /FATU\s+(FK-[A-Z0-9-]+)\s+(RECEIVED|READY|SHIPPED)(?:\s+([A-Z0-9._-]{4,120}))?/i,
    );
    if (!command)
      throw new BadRequestException(
        'Reply command must use: FATU <order-number> RECEIVED, READY, or SHIPPED [tracking-number].',
      );
    const orderNumber = command[1].toUpperCase();
    const milestone = command[2].toUpperCase() as FulfillmentMilestone;
    const trackingNumber = milestone === 'SHIPPED' ? command[3] : undefined;
    const order = await this.db.query<{ id: string }>(`SELECT id FROM orders WHERE order_number=$1`, [
      orderNumber,
    ]);
    if (!order.rowCount) throw new NotFoundException('Order referenced by the email command was not found.');
    const replayKey = createHash('sha256').update(body.messageId).digest('hex').slice(0, 32);
    const claimed = await this.db.query(
      `INSERT INTO transactional_outbox(aggregate_type,aggregate_id,event_type,payload,published_at) VALUES('ORDER',$1,$2,$3::jsonb,now()) ON CONFLICT(aggregate_type,aggregate_id,event_type) DO NOTHING RETURNING id`,
      [order.rows[0].id, `INBOUND_EMAIL_${replayKey}`, JSON.stringify({ messageId: body.messageId, sender })],
    );
    if (!claimed.rowCount) return { ok: true, duplicate: true, orderId: order.rows[0].id, milestone };
    return this.applyMilestone({
      orderId: order.rows[0].id,
      orderNumber,
      milestone,
      trackingNumber,
      source: 'INBOUND_EMAIL_REPLY',
      note: `Owner email reply ${body.messageId}`,
    });
  }

  async applyMilestone(input: ApplyMilestoneInput) {
    const trackingNumber = input.trackingNumber?.trim() || undefined;
    if (input.milestone === 'SHIPPED' && trackingNumber && !/^[A-Za-z0-9._-]{4,120}$/.test(trackingNumber)) {
      throw new BadRequestException('Tracking number contains unsupported characters.');
    }
    return this.db.transaction(async (client) => {
      const order = await client.query<{
        id: string;
        order_number: string;
        status: string;
        payment_verification_state: string;
      }>(
        `SELECT o.id,o.order_number,o.status::text,s.payment_verification_state FROM orders o JOIN order_operational_state s ON s.order_id=o.id WHERE ($1::uuid IS NOT NULL AND o.id=$1::uuid) OR ($2::text IS NOT NULL AND o.order_number=$2) FOR UPDATE OF o,s`,
        [input.orderId ?? null, input.orderNumber ?? null],
      );
      if (!order.rowCount) throw new NotFoundException('Order not found.');
      const current = order.rows[0];
      if (input.orderNumber && current.order_number !== input.orderNumber)
        throw new UnauthorizedException('Order action token does not match the canonical order.');
      if (['CANCELLED', 'CANCELLATION_REQUESTED'].includes(current.status))
        throw new ConflictException('Cancelled orders cannot advance through fulfillment.');
      if (current.payment_verification_state !== 'VERIFIED') {
        throw new ConflictException(
          'Cleared payment must be verified before the order can be confirmed or fulfilled.',
        );
      }
      const desiredStatus =
        input.milestone === 'RECEIVED' ? 'CONFIRMED' : input.milestone === 'READY' ? 'READY' : 'SHIPPED';
      const desiredStage =
        input.milestone === 'RECEIVED' ? 'CONFIRMED' : input.milestone === 'READY' ? 'READY' : 'DISPATCHED';
      if ((STATUS_RANK[current.status] ?? -1) > (STATUS_RANK[desiredStatus] ?? -1)) {
        return {
          ok: true,
          duplicate: true,
          orderId: current.id,
          orderNumber: current.order_number,
          milestone: input.milestone,
          status: current.status,
        };
      }
      if (input.milestone === 'SHIPPED') {
        const missing = await client.query<{ count: string }>(
          `SELECT count(*)::text count FROM order_items i WHERE i.order_id=$1 AND NOT EXISTS(SELECT 1 FROM order_item_batch_allocations a JOIN production_batches b ON b.id=a.production_batch_id WHERE a.order_item_id=i.id AND b.status='RELEASED' AND b.freeze_completed_at IS NOT NULL AND b.use_by_date IS NOT NULL)`,
          [current.id],
        );
        if (Number(missing.rows[0].count) > 0)
          throw new ConflictException(
            'Every order item needs a released frozen batch allocation and use-by date before shipping.',
          );
      }
      const eventType = `CUSTOMER_STATUS_${input.milestone}`;
      const event = await client.query<{ id: string }>(
        `INSERT INTO transactional_outbox(aggregate_type,aggregate_id,event_type,payload) VALUES('ORDER',$1,$2,$3::jsonb) ON CONFLICT(aggregate_type,aggregate_id,event_type) DO NOTHING RETURNING id`,
        [
          current.id,
          eventType,
          JSON.stringify({
            orderId: current.id,
            milestone: input.milestone,
            trackingNumber: trackingNumber ?? null,
          }),
        ],
      );
      if (!event.rowCount)
        return {
          ok: true,
          duplicate: true,
          orderId: current.id,
          orderNumber: current.order_number,
          milestone: input.milestone,
          status: desiredStatus,
        };
      const kitchen = await client.query<{ id: string; stage: string }>(
        `SELECT id,stage FROM kitchen_queue_records WHERE order_id=$1 FOR UPDATE`,
        [current.id],
      );
      if (!kitchen.rowCount)
        throw new ConflictException(
          'The paid order has not reached the kitchen queue yet. Retry after queue processing completes.',
        );
      await client.query(
        `UPDATE kitchen_queue_records SET stage=$2,completed_at=CASE WHEN $2='DISPATCHED' THEN COALESCE(completed_at,now()) ELSE completed_at END,updated_at=now() WHERE order_id=$1`,
        [current.id, desiredStage],
      );
      await client.query(
        `UPDATE orders SET status=$2::order_status,confirmed_at=CASE WHEN $2='CONFIRMED' THEN COALESCE(confirmed_at,now()) ELSE confirmed_at END,updated_at=now() WHERE id=$1`,
        [current.id, desiredStatus],
      );
      if (trackingNumber) {
        await client.query(
          `UPDATE order_cart_snapshots SET dispatch_payload=jsonb_set(COALESCE(dispatch_payload,'{}'::jsonb),'{trackingNumber}',to_jsonb($2::text),true) WHERE order_id=$1`,
          [current.id, trackingNumber],
        );
      }
      await client.query(
        `INSERT INTO kitchen_status_history(kitchen_record_id,from_stage,to_stage,changed_by,note) VALUES($1,$2,$3,$4,$5)`,
        [
          kitchen.rows[0].id,
          kitchen.rows[0].stage,
          desiredStage,
          input.staffUserId ?? null,
          input.note ?? input.source,
        ],
      );
      await client.query(
        `INSERT INTO order_status_history(order_id,previous_status,new_status,changed_by_user_id,reason) VALUES($1,$2::order_status,$3::order_status,$4,$5)`,
        [
          current.id,
          current.status,
          desiredStatus,
          input.staffUserId ?? null,
          `${input.source}: ${input.milestone}${trackingNumber ? ` (${trackingNumber})` : ''}`,
        ],
      );
      return {
        ok: true,
        duplicate: false,
        orderId: current.id,
        orderNumber: current.order_number,
        milestone: input.milestone,
        status: desiredStatus,
        trackingNumber,
      };
    });
  }

  private verifyToken(token: string) {
    try {
      return verifyFulfillmentActionToken(token, this.config.getOrThrow<string>('FULFILLMENT_ACTION_SECRET'));
    } catch (error) {
      throw new UnauthorizedException(
        error instanceof Error ? error.message : 'Invalid fulfillment action token.',
      );
    }
  }

  private verifyInboundSignature(rawBody: Buffer, timestamp: string, received: string) {
    const secret = this.config.get<string>('INBOUND_MAIL_WEBHOOK_SECRET')?.trim();
    if (!secret) throw new UnauthorizedException('Inbound mail processing is not configured.');
    const numeric = Number(timestamp);
    if (!Number.isFinite(numeric) || Math.abs(Date.now() - numeric * 1000) > 5 * 60_000)
      throw new UnauthorizedException('Inbound mail timestamp is outside the five-minute acceptance window.');
    const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex');
    const a = Buffer.from(received || '');
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b))
      throw new UnauthorizedException('Inbound mail signature is invalid.');
  }
}

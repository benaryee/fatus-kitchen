import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { cancellationDisposition } from '@fatu/domain';
import Stripe from 'stripe';
import { DatabaseService } from '../config/database.service.js';
import { OrderAuthorizationService } from '../orders/order-authorization.service.js';
import type { ManualRefundCompletionDto, StaffCancellationApprovalDto } from './cancellation.dto.js';

interface RefundRow {
  id: string;
  payment_id: string;
  provider: 'STRIPE' | 'PAYPAL' | 'ZELLE' | 'CASH_APP';
  amount: string;
  status: string;
  provider_transaction_id: string | null;
}
@Injectable()
export class CancellationService {
  private readonly stripe?: Stripe;
  private readonly paypalEnabled: boolean;
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
    private readonly access: OrderAuthorizationService,
  ) {
    this.stripe = config.get<boolean>('STRIPE_ENABLED')
      ? new Stripe(config.getOrThrow<string>('STRIPE_SECRET_KEY'))
      : undefined;
    this.paypalEnabled = config.get<boolean>('PAYPAL_ENABLED') === true;
  }
  async pending() {
    const result = await this.db.query(
      `SELECT c.*,o.order_number,COALESCE(jsonb_agg(jsonb_build_object('refundId',r.id,'provider',r.provider,'amount',r.amount,'status',r.status,'failureMessage',r.failure_message)) FILTER(WHERE r.id IS NOT NULL),'[]'::jsonb) refunds FROM cancellation_requests c JOIN orders o ON o.id=c.order_id LEFT JOIN payment_refunds r ON r.cancellation_request_id=c.id WHERE c.status IN('STAFF_REVIEW_REQUIRED','MANUAL_REFUND_REQUIRED','FAILED') GROUP BY c.id,o.order_number ORDER BY c.created_at`,
    );
    return { items: result.rows };
  }
  async request(
    orderId: string,
    token: string | undefined,
    authorization: string | undefined,
    key: string,
    reason?: string,
  ) {
    if (!key?.trim()) throw new ConflictException('X-Idempotency-Key is required.');
    await this.access.assert(orderId, token, authorization);
    const found = await this.db.query<{ placed_at: Date; status: string }>(
      `SELECT placed_at,status::text FROM orders WHERE id=$1`,
      [orderId],
    );
    if (!found.rowCount) throw new NotFoundException('Order not found.');
    if (['CANCELLED', 'COMPLETED', 'SHIPPED'].includes(found.rows[0].status))
      throw new ConflictException(`Order cannot be cancelled from ${found.rows[0].status}.`);
    const policy = cancellationDisposition(new Date(found.rows[0].placed_at), new Date());
    if (policy === 'AUTHORIZED_EXCEPTION_REQUIRED')
      throw new ConflictException(
        'Orders older than 24 hours require an authorized operational or quality exception.',
      );
    const requestedStatus = policy === 'STAFF_ASSISTED_FULL_REFUND' ? 'STAFF_REVIEW_REQUIRED' : 'APPROVED';
    const claim = await this.db.query<{ id: string; order_id: string; status: string }>(
      `INSERT INTO cancellation_requests(order_id,idempotency_key,policy_disposition,reason,status) VALUES($1,$2,$3,$4,$5) ON CONFLICT(idempotency_key) DO UPDATE SET idempotency_key=EXCLUDED.idempotency_key RETURNING id,order_id,status`,
      [orderId, key.trim(), policy, reason ?? null, requestedStatus],
    );
    if (claim.rows[0].order_id !== orderId)
      throw new ConflictException('Idempotency key was already used for another order.');
    if (claim.rows[0].status === 'COMPLETED')
      return { ok: true, idempotentReplay: true, status: 'COMPLETED' };
    await this.db.query(`UPDATE orders SET status='CANCELLATION_REQUESTED',updated_at=now() WHERE id=$1`, [
      orderId,
    ]);
    if (policy === 'STAFF_ASSISTED_FULL_REFUND')
      return { ok: true, policy, status: 'STAFF_REVIEW_REQUIRED', fullRefundEligible: true };
    return this.processApproved(claim.rows[0].id, orderId);
  }
  async approve(requestId: string, dto: StaffCancellationApprovalDto) {
    const approved = await this.db.query<{ order_id: string; status: string }>(
      `UPDATE cancellation_requests SET status='APPROVED',approved_by=$2,approved_at=now(),reason=concat_ws(E'\n',reason,$3),updated_at=now() WHERE id=$1 AND status IN('STAFF_REVIEW_REQUIRED','FAILED') RETURNING order_id,status`,
      [requestId, dto.staffUserId, dto.note ?? null],
    );
    if (!approved.rowCount)
      throw new ConflictException('Cancellation is not awaiting staff approval or retry.');
    return this.processApproved(requestId, approved.rows[0].order_id);
  }
  async completeManualRefund(refundId: string, dto: ManualRefundCompletionDto) {
    const result = await this.db.query<{ cancellation_request_id: string; order_id: string }>(
      `UPDATE payment_refunds r SET status='COMPLETED',manual_reference=$2,completed_by=$3,completed_at=now(),updated_at=now(),failure_message=NULL FROM cancellation_requests c WHERE r.id=$1 AND r.cancellation_request_id=c.id AND r.status='MANUAL_ACTION_REQUIRED' RETURNING r.cancellation_request_id,c.order_id`,
      [refundId, dto.manualReference.trim(), dto.staffUserId],
    );
    if (!result.rowCount) throw new ConflictException('Manual refund is not awaiting completion.');
    await this.db.query(
      `UPDATE payments SET status='REFUNDED',updated_at=now() WHERE id=(SELECT payment_id FROM payment_refunds WHERE id=$1)`,
      [refundId],
    );
    return this.finishIfComplete(result.rows[0].cancellation_request_id, result.rows[0].order_id, dto.note);
  }
  private async processApproved(requestId: string, orderId: string) {
    await this.db.query(
      `INSERT INTO payment_refunds(cancellation_request_id,payment_id,provider,amount) SELECT $1,p.id,p.provider,p.amount FROM payments p WHERE p.order_id=$2 AND p.status='SUCCEEDED' ON CONFLICT(cancellation_request_id,payment_id) DO NOTHING`,
      [requestId, orderId],
    );
    const rows = await this.db.query<RefundRow>(
      `SELECT r.id,r.payment_id,r.provider::text,r.amount::text,r.status,p.provider_transaction_id FROM payment_refunds r JOIN payments p ON p.id=r.payment_id WHERE r.cancellation_request_id=$1 ORDER BY r.created_at FOR UPDATE OF r`,
      [requestId],
    );
    if (!rows.rowCount) return this.finishIfComplete(requestId, orderId);
    for (const refund of rows.rows) {
      if (refund.status === 'COMPLETED' || refund.status === 'MANUAL_ACTION_REQUIRED') continue;
      if (refund.provider === 'ZELLE' || refund.provider === 'CASH_APP') {
        await this.db.query(
          `UPDATE payment_refunds SET status='MANUAL_ACTION_REQUIRED',updated_at=now() WHERE id=$1`,
          [refund.id],
        );
        continue;
      }
      if (!refund.provider_transaction_id) {
        await this.failRefund(requestId, refund.id, 'Captured provider transaction identifier is missing.');
        continue;
      }
      try {
        await this.db.query(
          `UPDATE payment_refunds SET status='PROCESSING',failure_message=NULL,updated_at=now() WHERE id=$1`,
          [refund.id],
        );
        const amountCents = Math.round(Number(refund.amount) * 100);
        const providerRefundId =
          refund.provider === 'STRIPE'
            ? await this.refundStripe(refund.provider_transaction_id, refund.id, amountCents)
            : await this.refundPayPal(refund.provider_transaction_id, refund.id, amountCents);
        await this.db.transaction(async (client) => {
          await client.query(
            `UPDATE payment_refunds SET status='COMPLETED',provider_refund_id=$2,completed_at=now(),updated_at=now() WHERE id=$1`,
            [refund.id, providerRefundId],
          );
          await client.query(`UPDATE payments SET status='REFUNDED',updated_at=now() WHERE id=$1`, [
            refund.payment_id,
          ]);
        });
      } catch (error) {
        await this.failRefund(requestId, refund.id, error instanceof Error ? error.message : String(error));
      }
    }
    return this.finishIfComplete(requestId, orderId);
  }
  private async refundStripe(paymentIntent: string, refundRowId: string, amount: number) {
    if (!this.stripe) throw new Error('Stripe refund adapter is disabled; staff action is required.');
    const refund = await this.stripe.refunds.create(
      { payment_intent: paymentIntent, amount, reason: 'requested_by_customer' },
      { idempotencyKey: `cancellation-refund:${refundRowId}` },
    );
    return refund.id;
  }
  private async refundPayPal(captureId: string, refundRowId: string, amount: number) {
    if (!this.paypalEnabled) throw new Error('PayPal refund adapter is disabled; staff action is required.');
    const base = this.config.getOrThrow<string>('PAYPAL_API_BASE_URL');
    const basic = Buffer.from(
      `${this.config.getOrThrow<string>('PAYPAL_CLIENT_ID')}:${this.config.getOrThrow<string>('PAYPAL_CLIENT_SECRET')}`,
    ).toString('base64');
    const tokenResponse = await fetch(`${base}/v1/oauth2/token`, {
      method: 'POST',
      headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    if (!tokenResponse.ok) throw new Error('PayPal refund token request failed.');
    const token = (await tokenResponse.json()) as { access_token: string };
    const response = await fetch(`${base}/v2/payments/captures/${encodeURIComponent(captureId)}/refund`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token.access_token}`,
        'content-type': 'application/json',
        'paypal-request-id': `cancellation-refund-${refundRowId}`,
      },
      body: JSON.stringify({ amount: { currency_code: 'USD', value: (amount / 100).toFixed(2) } }),
    });
    if (!response.ok) throw new Error(`PayPal refund failed with HTTP ${response.status}.`);
    const body = (await response.json()) as { id: string };
    return body.id;
  }
  private async failRefund(requestId: string, refundId: string, message: string) {
    await this.db.transaction(async (client) => {
      await client.query(
        `UPDATE payment_refunds SET status='FAILED',failure_message=$2,updated_at=now() WHERE id=$1`,
        [refundId, message],
      );
      await client.query(
        `UPDATE cancellation_requests SET status='FAILED',failure_message=$2,updated_at=now() WHERE id=$1`,
        [requestId, message],
      );
    });
  }
  private async finishIfComplete(requestId: string, orderId: string, note?: string) {
    const remaining = await this.db.query<{ count: string; total: string }>(
      `SELECT count(*) FILTER(WHERE status<>'COMPLETED')::text count,COALESCE(sum(amount),0)::text total FROM payment_refunds WHERE cancellation_request_id=$1`,
      [requestId],
    );
    if (Number(remaining.rows[0].count) > 0) {
      const manual = await this.db.query<{ count: string }>(
        `SELECT count(*)::text count FROM payment_refunds WHERE cancellation_request_id=$1 AND status='MANUAL_ACTION_REQUIRED'`,
        [requestId],
      );
      const status = Number(manual.rows[0].count) > 0 ? 'MANUAL_REFUND_REQUIRED' : 'FAILED';
      await this.db.query(`UPDATE cancellation_requests SET status=$2,updated_at=now() WHERE id=$1`, [
        requestId,
        status,
      ]);
      return { ok: true, status, fullRefundApproved: true };
    }
    await this.db.transaction(async (client) => {
      await client.query(
        `UPDATE cancellation_requests SET status='COMPLETED',refund_total=$2,completed_at=now(),updated_at=now(),reason=concat_ws(E'\n',reason,$3) WHERE id=$1`,
        [requestId, Number(remaining.rows[0].total), note ?? null],
      );
      await client.query(
        `UPDATE orders SET status='CANCELLED',payment_status=CASE WHEN EXISTS(SELECT 1 FROM payments WHERE order_id=$1) THEN 'REFUNDED'::payment_status ELSE payment_status END,updated_at=now() WHERE id=$1`,
        [orderId],
      );
      await client.query(
        `UPDATE order_operational_state SET payment_verification_state=CASE WHEN payment_verification_state='VERIFIED' THEN 'REFUNDED' ELSE payment_verification_state END,updated_at=now() WHERE order_id=$1`,
        [orderId],
      );
      await client.query(
        `UPDATE fulfillment_reservations SET reservation_state='RELEASED',released_at=now() WHERE order_id=$1 AND reservation_state='ACTIVE'`,
        [orderId],
      );
      await client.query(
        `INSERT INTO order_status_history(order_id,new_status,reason) VALUES($1,'CANCELLED','Customer cancellation policy applied')`,
        [orderId],
      );
    });
    return {
      ok: true,
      status: 'COMPLETED',
      fullRefundApproved: true,
      refundTotal: Number(remaining.rows[0].total),
    };
  }
}

import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DatabaseService } from '../config/database.service.js';

export interface VerifiedPayment {
  provider: 'STRIPE' | 'PAYPAL' | 'ZELLE' | 'CASH_APP' | 'PREVIEW_DEMO';
  providerEventId: string;
  eventType: string;
  providerTransactionId: string;
  orderId: string;
  installmentId?: string;
  amountCents: number;
  amountAppliedCents?: number;
  currency: string;
  payload: unknown;
  verifiedBy?: string;
  source: 'SIGNED_WEBHOOK' | 'STAFF_RECONCILIATION' | 'PREVIEW_SYNTHETIC';
}
interface InstallmentRow {
  id: string;
  sequence_number: number;
  installment_type: string;
  amount_due_cents: string;
  balance_remaining_cents: string;
}

@Injectable()
export class PaymentPromotionService {
  constructor(private readonly db: DatabaseService) {}
  async promote(input: VerifiedPayment) {
    if (input.currency.toUpperCase() !== 'USD')
      throw new UnprocessableEntityException('Only USD payments can promote an order.');
    if (!Number.isInteger(input.amountCents) || input.amountCents <= 0)
      throw new UnprocessableEntityException('Verified payment amount must be positive integer cents.');
    return this.db
      .transaction(async (client) => {
        const eventProvider =
          input.provider === 'ZELLE'
            ? 'MANUAL_ZELLE'
            : input.provider === 'CASH_APP'
              ? 'MANUAL_CASH_APP'
              : input.provider;
        const claimed = await client.query<{ id: string }>(
          `INSERT INTO payment_webhook_events(provider,provider_event_id,event_type,order_id,payload) VALUES($1,$2,$3,$4,$5::jsonb) ON CONFLICT(provider,provider_event_id) DO NOTHING RETURNING id`,
          [
            eventProvider,
            input.providerEventId,
            input.eventType,
            input.orderId,
            JSON.stringify(input.payload),
          ],
        );
        if (!claimed.rowCount) return { ok: true, duplicate: true };
        const eventId = claimed.rows[0].id;
        const installment = await client.query<InstallmentRow>(
          `SELECT i.id,i.sequence_number,i.installment_type,(i.amount_due*100)::bigint::text amount_due_cents,(s.balance_remaining*100)::bigint::text balance_remaining_cents FROM payment_installments i JOIN payment_schedules s ON s.id=i.payment_schedule_id WHERE s.order_id=$1 AND ($2::uuid IS NULL OR i.id=$2::uuid) AND i.status IN('UNPAID','PROCESSING') ORDER BY i.sequence_number LIMIT 1 FOR UPDATE OF i,s`,
          [input.orderId, input.installmentId ?? null],
        );
        if (!installment.rowCount)
          throw new NotFoundException('No unpaid installment is eligible for this payment.');
        const due = Number(installment.rows[0].amount_due_cents);
        const applied = input.amountAppliedCents ?? input.amountCents;
        if (input.amountCents < due || applied < due)
          throw new UnprocessableEntityException(
            `Verified amount is below the installment amount of ${due} cents.`,
          );
        if (!Number.isInteger(applied) || applied <= 0 || applied > input.amountCents)
          throw new UnprocessableEntityException('Applied payment amount is invalid.');
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO verified_payment_promotions(order_id,installment_id,webhook_event_id,payment_provider,provider_transaction_id,amount_verified_cents,amount_applied_cents,currency,verified_by,verification_source) VALUES($1,$2,$3,$4,$5,$6,$7,'USD',$8,$9) ON CONFLICT DO NOTHING RETURNING id`,
          [
            input.orderId,
            installment.rows[0].id,
            eventId,
            input.provider,
            input.providerTransactionId,
            input.amountCents,
            applied,
            input.verifiedBy ?? null,
            input.source,
          ],
        );
        if (!inserted.rowCount) {
          await client.query(
            `UPDATE payment_webhook_events SET processing_state='IGNORED',processed_at=now() WHERE id=$1`,
            [eventId],
          );
          return { ok: true, duplicate: true };
        }
        if (input.provider !== 'PREVIEW_DEMO') {
          const method =
            input.provider === 'PAYPAL'
              ? 'PAYPAL'
              : input.provider === 'ZELLE' || input.provider === 'CASH_APP'
                ? 'MANUAL'
                : 'CARD';
          await client.query(
            `INSERT INTO payments(order_id,installment_id,provider,method_type,status,amount,provider_transaction_id,idempotency_key,is_manual,captured_at) VALUES($1,$2,$3::payment_provider,$4::payment_method_type,'SUCCEEDED',$5,$6,$7,$8,now()) ON CONFLICT(idempotency_key) DO NOTHING`,
            [
              input.orderId,
              installment.rows[0].id,
              input.provider,
              method,
              input.amountCents / 100,
              input.providerTransactionId,
              `${input.provider}:${input.providerEventId}`,
              input.provider === 'ZELLE' || input.provider === 'CASH_APP',
            ],
          );
        }
        await client.query(
          `UPDATE payment_installments SET status='PAID',paid_at=COALESCE(paid_at,now()),updated_at=now() WHERE id=$1`,
          [installment.rows[0].id],
        );
        const schedule = await client.query<{ balance_remaining: string }>(
          `UPDATE payment_schedules SET balance_remaining=GREATEST(0,balance_remaining-($2::numeric/100)),status=CASE WHEN GREATEST(0,balance_remaining-($2::numeric/100))=0 THEN 'PAID'::payment_status ELSE 'BALANCE_DUE'::payment_status END,updated_at=now() WHERE order_id=$1 RETURNING balance_remaining::text`,
          [input.orderId, applied],
        );
        const balanceRemainingCents = Math.round(Number(schedule.rows[0].balance_remaining) * 100);
        const initial = installment.rows[0].sequence_number === 1;
        if (initial) {
          await client.query(
            `UPDATE order_operational_state SET payment_verification_state='VERIFIED',paid_at=COALESCE(paid_at,now()),inventory_reserved_at=COALESCE(inventory_reserved_at,now()),kitchen_capacity_reserved_at=COALESCE(kitchen_capacity_reserved_at,now()),updated_at=now() WHERE order_id=$1`,
            [input.orderId],
          );
          await client.query(
            `UPDATE orders SET status='CONFIRMED',payment_status=CASE WHEN $2=0 THEN 'PAID'::payment_status ELSE 'DEPOSIT_PAID'::payment_status END,confirmed_at=COALESCE(confirmed_at,now()),updated_at=now() WHERE id=$1`,
            [input.orderId, balanceRemainingCents],
          );
          await client.query(
            `INSERT INTO fulfillment_reservations(order_id,reservation_type) VALUES($1,'INVENTORY'),($1,'KITCHEN_CAPACITY') ON CONFLICT(order_id,reservation_type) DO NOTHING`,
            [input.orderId],
          );
          await client.query(
            `INSERT INTO transactional_outbox(aggregate_type,aggregate_id,event_type,payload) VALUES('ORDER',$1::uuid,'ORDER_PAYMENT_VERIFIED',jsonb_build_object('orderId',$1::uuid::text,'promotionId',$2::text)) ON CONFLICT(aggregate_type,aggregate_id,event_type) DO NOTHING`,
            [input.orderId, inserted.rows[0].id],
          );
        } else
          await client.query(
            `UPDATE orders SET payment_status=CASE WHEN $2=0 THEN 'PAID'::payment_status ELSE 'BALANCE_DUE'::payment_status END,updated_at=now() WHERE id=$1`,
            [input.orderId, balanceRemainingCents],
          );
        await client.query(
          `UPDATE payment_webhook_events SET processing_state='PROCESSED',processed_at=now() WHERE id=$1`,
          [eventId],
        );
        return {
          ok: true,
          duplicate: false,
          promotionId: inserted.rows[0].id,
          installmentId: installment.rows[0].id,
          installmentType: installment.rows[0].installment_type,
          initialPaymentConfirmed: initial,
          balanceRemainingCents,
          paymentConfirmed: true,
        };
      })
      .catch((error) => {
        if (error?.code === '23505') throw new ConflictException('Provider transaction was already applied.');
        throw error;
      });
  }
}

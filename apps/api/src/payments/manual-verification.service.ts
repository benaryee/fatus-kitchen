import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { reconcileManualAmount } from '@fatu/domain';
import { DatabaseService } from '../config/database.service.js';
import { PaymentPromotionService } from './payment-promotion.service.js';
import type { ManualVerificationDto } from './manual-verification.dto.js';
interface Intent {
  id: string;
  order_id: string | null;
  installment_id: string | null;
  sequence_number: number;
  method: 'ZELLE' | 'CASH_APP';
  amount_due_cents: string;
  status: string;
}
@Injectable()
export class ManualVerificationService {
  constructor(
    private readonly db: DatabaseService,
    private readonly promotion: PaymentPromotionService,
  ) {}
  async pending() {
    const result = await this.db.query(
      `SELECT m.id,m.order_id,m.installment_id,m.intent_kind,m.method,m.status,m.amount_due_cents,m.received_amount_cents,m.provider_transaction_id,m.expires_at,m.created_at,o.order_number,i.installment_type,i.sequence_number FROM manual_payment_intents m LEFT JOIN orders o ON o.id=m.order_id LEFT JOIN payment_installments i ON i.id=m.installment_id WHERE m.status IN('PENDING_MANUAL_VERIFICATION','UNDERPAID_PENDING_RESOLUTION','EXPIRED','PAYMENT_CONFIRMED_OVERPAYMENT_REVIEW') ORDER BY CASE m.status WHEN 'UNDERPAID_PENDING_RESOLUTION' THEN 1 WHEN 'PENDING_MANUAL_VERIFICATION' THEN 2 WHEN 'PAYMENT_CONFIRMED_OVERPAYMENT_REVIEW' THEN 3 ELSE 4 END,m.created_at ASC LIMIT 200`,
    );
    return {
      items: result.rows.map((row) => ({
        ...row,
        reserveInventory: false,
        reserveKitchenCapacity: false,
        kitchenQueued: false,
        actionable: ['PENDING_MANUAL_VERIFICATION', 'UNDERPAID_PENDING_RESOLUTION'].includes(row.status),
      })),
    };
  }
  async verify(intentId: string, dto: ManualVerificationDto) {
    const result = await this.db.query<Intent>(
      `SELECT m.id,m.order_id,m.installment_id,i.sequence_number,m.method,m.amount_due_cents,m.status FROM manual_payment_intents m LEFT JOIN payment_installments i ON i.id=m.installment_id WHERE m.id=$1`,
      [intentId],
    );
    if (!result.rowCount) throw new NotFoundException('Manual payment intent not found.');
    const intent = result.rows[0];
    if (!intent.order_id || !intent.installment_id)
      throw new BadRequestException('This intent is not linked to an order installment.');
    if (!['PENDING_MANUAL_VERIFICATION', 'UNDERPAID_PENDING_RESOLUTION'].includes(intent.status))
      throw new BadRequestException(`Intent cannot be verified from ${intent.status}.`);
    const due = Number(intent.amount_due_cents);
    const decision = reconcileManualAmount(due, dto.amountReceivedCents, dto.overpaymentDisposition);
    await this.db.query(
      `INSERT INTO manual_payment_verification_audit(manual_payment_intent_id,staff_user_id,amount_received_cents,provider_transaction_id,decision,note) VALUES($1,$2,$3,$4,$5,$6)`,
      [
        intentId,
        dto.staffUserId ?? null,
        dto.amountReceivedCents,
        dto.providerTransactionId,
        decision,
        dto.note ?? null,
      ],
    );
    if (decision === 'UNDERPAID_HOLD') {
      await this.db.query(
        `UPDATE manual_payment_intents SET status='UNDERPAID_PENDING_RESOLUTION',received_amount_cents=$2,provider_transaction_id=$3,expires_at=now()+interval '24 hours',updated_at=now() WHERE id=$1`,
        [intentId, dto.amountReceivedCents, dto.providerTransactionId],
      );
      if (intent.sequence_number === 1)
        await this.db.query(
          `UPDATE order_operational_state SET payment_verification_state='UNDERPAID',updated_at=now() WHERE order_id=$1`,
          [intent.order_id],
        );
      return {
        ok: true,
        paymentConfirmed: false,
        status: 'UNDERPAID_PENDING_RESOLUTION',
        installmentSequence: intent.sequence_number,
        resolutionExpiresInMinutes: 1440,
        reserveInventory: false,
        reserveKitchenCapacity: false,
        kitchenQueued: false,
      };
    }
    const amountAppliedCents = decision === 'VERIFIED_OVERPAYMENT_REFUND' ? due : dto.amountReceivedCents;
    const promoted = await this.promotion.promote({
      provider: intent.method,
      providerEventId: `manual:${intentId}:${dto.providerTransactionId}`,
      eventType: 'MANUAL_PAYMENT_VERIFIED',
      providerTransactionId: dto.providerTransactionId,
      orderId: intent.order_id,
      installmentId: intent.installment_id,
      amountCents: dto.amountReceivedCents,
      amountAppliedCents,
      currency: 'USD',
      payload: { intentId, decision, note: dto.note ?? null },
      verifiedBy: dto.staffUserId,
      source: 'STAFF_RECONCILIATION',
    });
    const confirmedStatus = decision.startsWith('VERIFIED_OVERPAYMENT')
      ? 'PAYMENT_CONFIRMED_OVERPAYMENT_REVIEW'
      : 'PAYMENT_CONFIRMED';
    await this.db.query(
      `UPDATE manual_payment_intents SET status=$2,received_amount_cents=$3,provider_transaction_id=$4,verified_at=now(),verified_by=$5,reserve_inventory=true,reserve_capacity=true,updated_at=now() WHERE id=$1`,
      [
        intentId,
        confirmedStatus,
        dto.amountReceivedCents,
        dto.providerTransactionId,
        dto.staffUserId ?? null,
      ],
    );
    return {
      ...promoted,
      manualIntentStatus: confirmedStatus,
      amountAppliedCents,
      overpaymentCents: Math.max(0, dto.amountReceivedCents - due),
      overpaymentDisposition: decision.startsWith('VERIFIED_OVERPAYMENT') ? decision : null,
    };
  }
}

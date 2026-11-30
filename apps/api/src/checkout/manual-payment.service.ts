import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MANUAL_PAYMENT_EXPIRATION_MINUTES } from '@fatu/domain';
import { DatabaseService } from '../config/database.service.js';
import type { CheckoutQuoteDto } from './dto/checkout.dto.js';
import { CheckoutService } from './checkout.service.js';
interface PendingRow {
  id: string;
  status: string;
  expires_at: Date;
  method: string;
  amount_due_cents: number;
}
@Injectable()
export class ManualPaymentService {
  constructor(
    private readonly checkout: CheckoutService,
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
  ) {}
  async createPending(dto: CheckoutQuoteDto, idempotencyKey: string) {
    if (!idempotencyKey?.trim()) throw new BadRequestException('X-Idempotency-Key is required.');
    if (!dto.orderId)
      throw new BadRequestException('Create the pending order before opening a manual-payment intent.');
    if (dto.paymentMethod !== 'ZELLE' && dto.paymentMethod !== 'CASH_APP')
      throw new BadRequestException('Choose ZELLE or CASH_APP.');
    const validation = await this.checkout.quote(dto);
    if (!validation.ok || !validation.quote) throw new BadRequestException(validation);
    const amountDue =
      dto.orderType === 'CATERING'
        ? Math.ceil(validation.quote.qualifyingTotalCents / 2)
        : validation.quote.qualifyingTotalCents;
    const expiresAt = new Date(Date.now() + MANUAL_PAYMENT_EXPIRATION_MINUTES * 60_000);
    const result = await this.db.query<PendingRow>(
      `INSERT INTO manual_payment_intents(idempotency_key,order_id,method,status,order_type,qualifying_total_cents,amount_due_cents,currency,customer_payload,cart_payload,tax_quote_id,expires_at,reserve_inventory,reserve_capacity,kitchen_queued) VALUES($1,$2,$3,'PENDING_MANUAL_VERIFICATION',$4,$5,$6,'USD',$7::jsonb,$8::jsonb,$9,$10,false,false,false) ON CONFLICT(idempotency_key) DO UPDATE SET idempotency_key=EXCLUDED.idempotency_key RETURNING id,status,expires_at,method,amount_due_cents`,
      [
        idempotencyKey,
        dto.orderId ?? null,
        dto.paymentMethod,
        dto.orderType,
        validation.quote.qualifyingTotalCents,
        amountDue,
        JSON.stringify({ address: dto.address, preferences: validation.customerPreferences }),
        JSON.stringify(dto.lines),
        validation.taxQuote?.quoteId,
        expiresAt,
      ],
    );
    const pending = result.rows[0];
    const destination =
      dto.paymentMethod === 'ZELLE'
        ? `Zelle: ${this.config.get<string>('ZELLE_PHONE')} or ${this.config.get<string>('ZELLE_EMAIL')}`
        : `Cash App: ${this.config.get<string>('CASH_APP_TAG')}`;
    return {
      ...validation,
      manualPayment: {
        intentId: pending.id,
        status: pending.status,
        method: pending.method,
        amountDueCents: pending.amount_due_cents,
        expiresAt: pending.expires_at,
        reserveInventory: false,
        reserveKitchenCapacity: false,
        kitchenQueued: false,
        instructions: [
          `Send the exact amount to ${destination}.`,
          `Include intent ${pending.id} in the memo or note.`,
          'Your order is not confirmed and no inventory or kitchen capacity is held until staff verifies cleared funds.',
        ],
      },
    };
  }
}

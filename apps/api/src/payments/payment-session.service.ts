import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { DatabaseService } from '../config/database.service.js';
import { OrderAuthorizationService } from '../orders/order-authorization.service.js';
import type { ManualPaymentIntentDto, PaymentSessionDto } from './payment-session.dto.js';

interface DueInstallment {
  order_id: string;
  order_number: string;
  order_type: 'STANDARD' | 'CATERING';
  qualifying_total_cents: string;
  installment_id: string;
  installment_type: 'FULL' | 'DEPOSIT' | 'BALANCE';
  sequence_number: number;
  amount_due_cents: string;
  cart_payload: unknown;
  quote_payload: Record<string, unknown>;
}
@Injectable()
export class PaymentSessionService {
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
  private async nextInstallment(orderId: string): Promise<DueInstallment> {
    const found = await this.db.query<DueInstallment>(
      `SELECT o.id order_id,o.order_number,o.order_type::text,(o.qualifying_total*100)::bigint::text qualifying_total_cents,i.id installment_id,i.installment_type::text,i.sequence_number,(i.amount_due*100)::bigint::text amount_due_cents,c.cart_payload,c.quote_payload FROM orders o JOIN payment_schedules s ON s.order_id=o.id JOIN payment_installments i ON i.payment_schedule_id=s.id JOIN order_cart_snapshots c ON c.order_id=o.id JOIN order_operational_state ops ON ops.order_id=o.id WHERE o.id=$1 AND o.status NOT IN('CANCELLED','CANCELLATION_REQUESTED','COMPLETED','SHIPPED') AND i.status IN('UNPAID','PROCESSING') AND (i.sequence_number=1 OR ops.payment_verification_state='VERIFIED') ORDER BY i.sequence_number LIMIT 1`,
      [orderId],
    );
    if (!found.rowCount) throw new ConflictException('No unpaid installment is eligible for payment.');
    return found.rows[0];
  }
  async create(
    orderId: string,
    token: string | undefined,
    authorization: string | undefined,
    idempotencyKey: string,
    dto: PaymentSessionDto,
  ) {
    if (!idempotencyKey?.trim()) throw new BadRequestException('X-Idempotency-Key is required.');
    await this.access.assert(orderId, token, authorization);
    if (dto.provider === 'STRIPE' && !this.stripe)
      throw new ConflictException('Card and wallet payments are not enabled yet. Choose Zelle or Cash App.');
    if (dto.provider === 'PAYPAL' && !this.paypalEnabled)
      throw new ConflictException('PayPal is not enabled yet. Choose Zelle or Cash App.');
    const order = await this.nextInstallment(orderId);
    const prior = await this.db.query<{ provider: string; client_payload: Record<string, unknown> }>(
      `SELECT provider,client_payload FROM payment_session_records WHERE idempotency_key=$1 AND order_id=$2`,
      [idempotencyKey.trim(), orderId],
    );
    if (prior.rowCount) {
      if (prior.rows[0].provider !== dto.provider)
        throw new ConflictException('Idempotency key was already used for another payment provider.');
      return {
        ok: true,
        provider: prior.rows[0].provider,
        ...prior.rows[0].client_payload,
        idempotentReplay: true,
      };
    }
    const amount = Number(order.amount_due_cents);
    if (dto.provider === 'STRIPE') return this.createStripe(order, amount, dto.method, idempotencyKey.trim());
    if (dto.method !== 'PAYPAL') throw new BadRequestException('PayPal provider requires the PAYPAL method.');
    return this.createPayPal(order, amount, idempotencyKey.trim());
  }
  async createManual(
    orderId: string,
    token: string | undefined,
    authorization: string | undefined,
    idempotencyKey: string,
    dto: ManualPaymentIntentDto,
  ) {
    if (!idempotencyKey?.trim()) throw new BadRequestException('X-Idempotency-Key is required.');
    await this.access.assert(orderId, token, authorization);
    const order = await this.nextInstallment(orderId);
    const prior = await this.db.query<{
      id: string;
      method: string;
      status: string;
      expires_at: Date;
      amount_due_cents: string;
    }>(
      `SELECT id,method,status,expires_at,amount_due_cents FROM manual_payment_intents WHERE idempotency_key=$1 AND order_id=$2`,
      [idempotencyKey.trim(), orderId],
    );
    if (prior.rowCount) {
      if (prior.rows[0].method !== dto.method)
        throw new ConflictException('Idempotency key was already used for another manual method.');
      return this.manualResponse(order, prior.rows[0], true);
    }
    const quoteId = String(
      order.quote_payload?.taxQuoteId ?? order.quote_payload?.quoteId ?? `order:${orderId}`,
    );
    const created = await this.db.query<{
      id: string;
      method: string;
      status: string;
      expires_at: Date;
      amount_due_cents: string;
    }>(
      `INSERT INTO manual_payment_intents(idempotency_key,order_id,installment_id,intent_kind,method,status,order_type,qualifying_total_cents,amount_due_cents,currency,customer_payload,cart_payload,tax_quote_id,expires_at,reserve_inventory,reserve_capacity,kitchen_queued) VALUES($1,$2,$3,$4,$5,'PENDING_MANUAL_VERIFICATION',$6,$7,$8,'USD',$9::jsonb,$10::jsonb,$11,now()+interval '4 hours',false,false,false) RETURNING id,method,status,expires_at,amount_due_cents`,
      [
        idempotencyKey.trim(),
        orderId,
        order.installment_id,
        order.installment_type === 'BALANCE' ? 'CATERING_BALANCE' : 'INITIAL',
        dto.method,
        order.order_type,
        Number(order.qualifying_total_cents),
        Number(order.amount_due_cents),
        JSON.stringify({ orderNumber: order.order_number }),
        JSON.stringify(order.cart_payload),
        quoteId,
      ],
    );
    return this.manualResponse(order, created.rows[0], false);
  }
  private manualResponse(
    order: DueInstallment,
    intent: { id: string; method: string; status: string; expires_at: Date; amount_due_cents: string },
    replay: boolean,
  ) {
    const destination =
      intent.method === 'ZELLE' ? `+1 (346) 625-7988 or fatuskitchen1@gmail.com` : `$fatuskitchen`;
    return {
      ok: true,
      intentId: intent.id,
      installmentId: order.installment_id,
      installmentType: order.installment_type,
      method: intent.method,
      status: intent.status,
      amountDueCents: Number(intent.amount_due_cents),
      expiresAt: intent.expires_at,
      idempotentReplay: replay,
      reserveInventory: false,
      reserveKitchenCapacity: false,
      kitchenQueued: false,
      instructions: [
        `Send the exact amount to ${destination}.`,
        `Include order ${order.order_number} in the memo or note.`,
        'No new inventory or kitchen capacity is reserved until staff verifies cleared funds.',
      ],
    };
  }
  private async createStripe(order: DueInstallment, amount: number, method: string, key: string) {
    if (!this.stripe) throw new ConflictException('Card payments are disabled.');
    const intent = await this.stripe.paymentIntents.create(
      {
        amount,
        currency: 'usd',
        automatic_payment_methods: { enabled: true },
        metadata: {
          orderId: order.order_id,
          installmentId: order.installment_id,
          installmentType: order.installment_type,
          orderNumber: order.order_number,
          requestedMethod: method,
        },
        description: `Fatu's Kitchen ${order.order_number}`,
      },
      { idempotencyKey: key },
    );
    const payload = {
      clientSecret: intent.client_secret,
      paymentIntentId: intent.id,
      installmentId: order.installment_id,
      installmentType: order.installment_type,
      amountDueCents: amount,
      walletEligibility: 'Determined securely by Stripe and the customer browser/device.',
    };
    await this.record(order.order_id, order, 'STRIPE', intent.id, key, payload, amount);
    return { ok: true, provider: 'STRIPE', ...payload, idempotentReplay: false };
  }
  private async paypalToken() {
    const base = this.config.getOrThrow<string>('PAYPAL_API_BASE_URL');
    const basic = Buffer.from(
      `${this.config.getOrThrow<string>('PAYPAL_CLIENT_ID')}:${this.config.getOrThrow<string>('PAYPAL_CLIENT_SECRET')}`,
    ).toString('base64');
    const response = await fetch(`${base}/v1/oauth2/token`, {
      method: 'POST',
      headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    if (!response.ok) throw new BadRequestException('PayPal session could not be initialized.');
    return response.json() as Promise<{ access_token: string }>;
  }
  private async createPayPal(order: DueInstallment, amount: number, key: string) {
    const base = this.config.getOrThrow<string>('PAYPAL_API_BASE_URL');
    const token = await this.paypalToken();
    const response = await fetch(`${base}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token.access_token}`,
        'content-type': 'application/json',
        'paypal-request-id': key,
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: order.order_number,
            custom_id: `${order.order_id}|${order.installment_id}`,
            amount: { currency_code: 'USD', value: (amount / 100).toFixed(2) },
          },
        ],
        application_context: {
          return_url: `${this.config.getOrThrow<string>('PUBLIC_BASE_URL')}/checkout/complete?order=${order.order_id}`,
          cancel_url: `${this.config.getOrThrow<string>('PUBLIC_BASE_URL')}/checkout?order=${order.order_id}`,
        },
      }),
    });
    if (!response.ok) throw new BadRequestException('PayPal order could not be created.');
    const body = (await response.json()) as { id: string; links?: Array<{ rel: string; href: string }> };
    const payload = {
      paypalOrderId: body.id,
      approvalUrl: body.links?.find((link) => link.rel === 'approve')?.href,
      installmentId: order.installment_id,
      installmentType: order.installment_type,
      amountDueCents: amount,
    };
    await this.record(order.order_id, order, 'PAYPAL', body.id, key, payload, amount);
    return { ok: true, provider: 'PAYPAL', ...payload, idempotentReplay: false };
  }
  private async record(
    orderId: string,
    order: DueInstallment,
    provider: string,
    sessionId: string,
    key: string,
    payload: Record<string, unknown>,
    amount: number,
  ) {
    await this.db.transaction(async (client) => {
      await client.query(
        `INSERT INTO payment_session_records(order_id,installment_id,installment_type,requested_amount_cents,provider,provider_session_id,idempotency_key,client_payload) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb) ON CONFLICT(idempotency_key) DO NOTHING`,
        [
          orderId,
          order.installment_id,
          order.installment_type,
          amount,
          provider,
          sessionId,
          key,
          JSON.stringify(payload),
        ],
      );
      await client.query(
        `UPDATE payment_installments SET status='PROCESSING',updated_at=now() WHERE id=$1 AND status='UNPAID'`,
        [order.installment_id],
      );
    });
  }
}

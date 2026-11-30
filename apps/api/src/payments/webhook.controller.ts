import { BadRequestException, Controller, Headers, NotFoundException, Post, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import Stripe from 'stripe';
import { decimalUsdToCents } from '@fatu/domain';
import { PaymentPromotionService } from './payment-promotion.service.js';
import { PayPalVerificationService } from './paypal-verification.service.js';

@Controller('api/webhooks')
export class WebhookController {
  private readonly stripe?: Stripe;
  private readonly stripeSecret?: string;
  private readonly paypalEnabled: boolean;
  constructor(
    config: ConfigService,
    private readonly promotion: PaymentPromotionService,
    private readonly paypal: PayPalVerificationService,
  ) {
    this.stripe = config.get<boolean>('STRIPE_ENABLED')
      ? new Stripe(config.getOrThrow<string>('STRIPE_SECRET_KEY'))
      : undefined;
    this.stripeSecret = config.get<string>('STRIPE_WEBHOOK_SECRET');
    this.paypalEnabled = config.get<boolean>('PAYPAL_ENABLED') === true;
  }
  @Post('stripe') async stripeWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string,
  ) {
    if (!this.stripe || !this.stripeSecret) throw new NotFoundException('Stripe webhook is disabled.');
    if (!req.rawBody || !signature)
      throw new BadRequestException('Stripe raw body and signature are required.');
    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(req.rawBody, signature, this.stripeSecret);
    } catch {
      throw new BadRequestException('Invalid Stripe webhook signature.');
    }
    if (
      ![
        'payment_intent.succeeded',
        'checkout.session.completed',
        'checkout.session.async_payment_succeeded',
      ].includes(event.type)
    )
      return { received: true, ignored: true };
    const object = event.data.object as Stripe.PaymentIntent | Stripe.Checkout.Session;
    if ('payment_status' in object && object.payment_status !== 'paid')
      return { received: true, ignored: true, reason: 'checkout_session_not_paid' };
    const metadata = object.metadata ?? {};
    const orderId = metadata.orderId;
    const installmentId = metadata.installmentId;
    if (!orderId || !installmentId)
      return { received: true, ignored: true, reason: 'missing_order_or_installment_metadata' };
    const amount = 'amount_received' in object ? object.amount_received : object.amount_total;
    const transactionId =
      'payment_intent' in object && typeof object.payment_intent === 'string'
        ? object.payment_intent
        : object.id;
    if (!Number.isInteger(amount) || !amount)
      throw new BadRequestException('Stripe event is missing a verified amount.');
    return this.promotion.promote({
      provider: 'STRIPE',
      providerEventId: event.id,
      eventType: event.type,
      providerTransactionId: transactionId,
      orderId,
      installmentId,
      amountCents: Number(amount),
      currency: object.currency ?? '',
      payload: event,
      source: 'SIGNED_WEBHOOK',
    });
  }
  @Post('paypal') async paypalWebhook(
    @Req() req: Request,
    @Headers() rawHeaders: Record<string, string | undefined>,
  ) {
    if (!this.paypalEnabled) throw new NotFoundException('PayPal webhook is disabled.');
    const event = req.body as {
      id: string;
      event_type: string;
      resource?: { id?: string; custom_id?: string; amount?: { currency_code?: string; value?: string } };
    };
    await this.paypal.verify(rawHeaders, event);
    if (event.event_type !== 'PAYMENT.CAPTURE.COMPLETED') return { received: true, ignored: true };
    const [orderId, installmentId] = String(event.resource?.custom_id ?? '').split('|');
    const value = event.resource?.amount?.value;
    const currency = event.resource?.amount?.currency_code;
    if (!event.id || !orderId || !installmentId || !value || !currency || !event.resource?.id)
      throw new BadRequestException(
        'PayPal event is missing order, installment, amount, currency, or transaction identifiers.',
      );
    return this.promotion.promote({
      provider: 'PAYPAL',
      providerEventId: event.id,
      eventType: event.event_type,
      providerTransactionId: event.resource.id,
      orderId,
      installmentId,
      amountCents: decimalUsdToCents(value),
      currency,
      payload: event,
      source: 'SIGNED_WEBHOOK',
    });
  }
}

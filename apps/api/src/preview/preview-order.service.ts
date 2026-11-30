import { ForbiddenException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { CheckoutService } from '../checkout/checkout.service.js';
import { DatabaseService } from '../config/database.service.js';
import { OrderProjectionService } from '../orders/order-projection.service.js';
import { PaymentPromotionService } from '../payments/payment-promotion.service.js';
import type { PreviewOrderDto } from './preview-order.dto.js';

type QuoteResult = {
  ok: boolean;
  errors?: unknown[];
  quote?: {
    merchandiseCents: number;
    discountCents: number;
    merchandiseAfterDiscountsCents: number;
    taxCents: number;
    shippingCents: number;
    tipCents: number;
    qualifyingTotalCents: number;
  };
  taxQuote?: Record<string, unknown>;
  dispatch?: { shipDate?: string };
  customerPreferences?: Record<string, unknown>;
};

@Injectable()
export class PreviewOrderService {
  constructor(
    private readonly config: ConfigService,
    private readonly checkout: CheckoutService,
    private readonly db: DatabaseService,
    private readonly projection: OrderProjectionService,
    private readonly promotion: PaymentPromotionService,
  ) {}
  private assertPreview() {
    if (
      this.config.get<string>('APP_ENVIRONMENT') !== 'preview' ||
      this.config.get<string>('PAYMENT_MODE') !== 'sandbox' ||
      !this.config.get<boolean>('PREVIEW_DEMO_PAYMENT_ENABLED')
    )
      throw new ForbiddenException(
        'Synthetic checkout is available only in the isolated preview environment.',
      );
  }
  async place(input: PreviewOrderDto) {
    this.assertPreview();
    const result = (await this.checkout.quote(input)) as QuoteResult;
    if (!result.ok || !result.quote || !result.dispatch || !result.customerPreferences)
      throw new UnprocessableEntityException({
        message: 'Preview order validation failed.',
        errors: result.errors ?? [],
      });
    const quote = result.quote;
    const orderId = randomUUID();
    const customerId = randomUUID();
    const orderNumber = `FKP-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const orderTotal = quote.qualifyingTotalCents / 100;
    const amountDueCents =
      input.orderType === 'CATERING' ? Math.ceil(quote.qualifyingTotalCents / 2) : quote.qualifyingTotalCents;
    const amountDue = amountDueCents / 100;
    const allergyText = input.customerPreferences.allergyInput.trim();
    const hasAllergy = allergyText.toUpperCase() !== 'NONE';
    await this.db.transaction(async (client) => {
      await client.query(
        `INSERT INTO customers(id,first_name,last_name,email,phone,is_guest) VALUES($1,$2,$3,$4,$5,true)`,
        [
          customerId,
          input.firstName.trim(),
          input.lastName.trim(),
          input.email.toLowerCase(),
          input.phone.trim(),
        ],
      );
      await client.query(
        `INSERT INTO orders(id,order_number,customer_id,order_type,status,payment_status,payment_plan,merchandise_subtotal,discount_total,tax_total,shipping_total,tip_total,grand_total,qualifying_total,customer_comments) VALUES($1,$2,$3,$4,'AWAITING_PAYMENT','UNPAID',$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          orderId,
          orderNumber,
          customerId,
          input.orderType,
          input.orderType === 'CATERING' ? 'CATERING_50_50' : 'FULL_UPFRONT',
          quote.merchandiseCents / 100,
          quote.discountCents / 100,
          quote.taxCents / 100,
          quote.shippingCents / 100,
          quote.tipCents / 100,
          orderTotal,
          quote.qualifyingTotalCents / 100,
          input.customerPreferences.specialInstructions?.trim() || null,
        ],
      );
      await client.query(
        `INSERT INTO order_addresses(order_id,address_type,recipient_name,line1,line2,city,state_code,postal_code,country_code,phone) VALUES($1,'SHIPPING',$2,$3,$4,$5,$6,$7,'US',$8)`,
        [
          orderId,
          `${input.firstName.trim()} ${input.lastName.trim()}`,
          input.address.line1,
          input.address.line2 ?? null,
          input.address.city,
          input.address.state.toUpperCase(),
          input.address.postalCode,
          input.phone.trim(),
        ],
      );
      for (const line of input.lines) {
        const variant = await client.query<{
          product_id: string;
          variant_id: string;
          name: string;
          price: string;
          metadata: Record<string, unknown>;
        }>(
          `SELECT p.id product_id,v.id variant_id,p.name,v.price,p.metadata FROM catalog_products p JOIN catalog_product_variants v ON v.product_id=p.id WHERE p.slug=$1 AND v.tier=$2 AND v.tray_size=$3 AND p.publication_status='ACTIVE' AND v.is_active=true`,
          [line.productSlug, line.tier, line.traySize],
        );
        if (!variant.rowCount)
          throw new UnprocessableEntityException(`Unavailable catalog selection: ${line.productSlug}.`);
        const itemId = randomUUID();
        const unit = Number(variant.rows[0].price);
        await client.query(
          `INSERT INTO order_items(id,order_id,product_id,variant_id,product_name_snapshot,sku_snapshot,description_snapshot,quantity,unit_base_price,unit_final_price,line_total,customer_instructions) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10,$11)`,
          [
            itemId,
            orderId,
            variant.rows[0].product_id,
            variant.rows[0].variant_id,
            variant.rows[0].name,
            `${line.productSlug}-${line.tier}-${line.traySize}`.toUpperCase(),
            `${line.tier} ${line.traySize} tray`,
            line.quantity,
            unit,
            unit * line.quantity,
            input.customerPreferences.specialInstructions?.trim() || null,
          ],
        );
        for (const protein of line.selectedProteins)
          await client.query(
            `INSERT INTO order_item_selections(order_item_id,selection_type,group_name_snapshot,value_name_snapshot) VALUES($1,'PROTEIN','Protein', $2)`,
            [itemId, protein],
          );
        await client.query(
          `INSERT INTO order_item_allergy_declarations(order_item_id,has_declared_allergy,customer_allergy_text,acknowledgement_version,acknowledged_at,risk_level,review_status,recipe_allergens_snapshot,label_allergens_snapshot) VALUES($1,$2,$3,'v1.6-preview',now(),$4,$5,$6::jsonb,$6::jsonb)`,
          [
            itemId,
            hasAllergy,
            hasAllergy ? allergyText : null,
            hasAllergy ? 'HIGH' : 'NONE',
            hasAllergy ? 'PENDING' : 'NOT_REQUIRED',
            JSON.stringify(variant.rows[0].metadata?.allergenBaseline ?? []),
          ],
        );
      }
      const schedule = await client.query<{ id: string }>(
        `INSERT INTO payment_schedules(order_id,schedule_type,order_total,required_to_confirm,balance_remaining) VALUES($1,$2,$3,$4,$3) RETURNING id`,
        [orderId, input.orderType === 'CATERING' ? 'CATERING_50_50' : 'FULL_UPFRONT', orderTotal, amountDue],
      );
      const initialInstallment = await client.query<{ id: string }>(
        `INSERT INTO payment_installments(payment_schedule_id,installment_type,sequence_number,amount_due) VALUES($1,$2,1,$3) RETURNING id`,
        [schedule.rows[0].id, input.orderType === 'CATERING' ? 'DEPOSIT' : 'FULL', amountDue],
      );
      if (input.orderType === 'CATERING')
        await client.query(
          `INSERT INTO payment_installments(payment_schedule_id,installment_type,sequence_number,amount_due) VALUES($1,'BALANCE',2,$2)`,
          [schedule.rows[0].id, orderTotal - amountDue],
        );
      await client.query(
        `INSERT INTO fulfillment_schedules(order_id,schedule_type,minimum_lead_hours,earliest_eligible_at,requested_ship_date) VALUES($1,$2,$3,now()+($3||' hours')::interval,$4::date)`,
        [
          orderId,
          input.orderType,
          input.orderType === 'CATERING' ? 96 : 48,
          result.dispatch?.shipDate ?? null,
        ],
      );
    });
    await this.projection.registerPending({
      orderId,
      orderNumber,
      customerId,
      guestEmail: input.email.toLowerCase(),
      destinationPostalCode: input.address.postalCode,
      orderType: input.orderType,
      amountDueCents,
      environment: 'preview',
      isDemo: true,
      cartPayload: input.lines,
      customerPreferences: result.customerPreferences,
      destinationAddress: input.address as unknown as Record<string, unknown>,
      quotePayload: quote as unknown as Record<string, unknown>,
      dispatchPayload: result.dispatch as Record<string, unknown>,
    });
    const installment = await this.db.query<{ id: string }>(
      `SELECT i.id FROM payment_installments i JOIN payment_schedules s ON s.id=i.payment_schedule_id WHERE s.order_id=$1 AND i.sequence_number=1`,
      [orderId],
    );
    const syntheticId = `preview_${randomUUID()}`;
    const promoted = await this.promotion.promote({
      provider: 'PREVIEW_DEMO',
      providerEventId: syntheticId,
      eventType: 'PREVIEW_DEMO_PAYMENT_SUCCEEDED',
      providerTransactionId: syntheticId,
      orderId,
      installmentId: installment.rows[0].id,
      amountCents: amountDueCents,
      currency: 'USD',
      payload: { preview: true, charged: false },
      source: 'PREVIEW_SYNTHETIC',
    });
    return {
      ok: true,
      demo: true,
      charged: false,
      orderId,
      orderNumber,
      paymentConfirmed: true,
      amountAuthorizedCents: amountDueCents,
      queueStatus: 'PAYMENT_VERIFIED_PENDING_WORKER',
      dispatch: result.dispatch,
      promotion: promoted,
    };
  }
}

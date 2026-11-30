import {
  ConflictException,
  Injectable,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { requiredPaymentCents, type CartLineInput } from '@fatu/domain';
import { createHash, randomUUID } from 'node:crypto';
import { jwtVerify } from 'jose';
import { CheckoutService } from '../checkout/checkout.service.js';
import { DatabaseService } from '../config/database.service.js';
import type { PlaceOrderDto } from './order-placement.dto.js';
import { OrderAccessTokenService } from './order-access-token.service.js';

type QuoteResult = {
  ok: boolean;
  errors?: unknown[];
  quote?: {
    merchandiseCents: number;
    discountCents: number;
    merchandiseAfterDiscountsCents: number;
    shippingCents: number;
    taxCents: number;
    tipCents: number;
    qualifyingTotalCents: number;
  };
  taxQuote?: { quoteId: string };
  dispatch?: Record<string, unknown> & { shipDate?: string };
  customerPreferences?: Record<string, unknown> & {
    allergyInput?: string;
    specialInstructions?: string | null;
    shippingNotes?: string | null;
    holidayRequest?: string | null;
  };
};

@Injectable()
export class OrderPlacementService {
  constructor(
    private readonly checkout: CheckoutService,
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
    private readonly tokens: OrderAccessTokenService,
  ) {}

  async place(dto: PlaceOrderDto, idempotencyKey: string, authorization?: string) {
    if (!idempotencyKey?.trim() || idempotencyKey.length > 200)
      throw new ConflictException('A valid X-Idempotency-Key is required.');
    const quoteResult = (await this.checkout.quote(dto)) as QuoteResult;
    if (
      !quoteResult.ok ||
      !quoteResult.quote ||
      !quoteResult.taxQuote ||
      !quoteResult.dispatch ||
      !quoteResult.customerPreferences
    )
      throw new UnprocessableEntityException({
        message: 'Order validation failed.',
        errors: quoteResult.errors ?? [],
      });
    const quote = quoteResult.quote;
    const taxQuote = quoteResult.taxQuote;
    const dispatch = quoteResult.dispatch;
    const preferences = quoteResult.customerPreferences;
    const requestHash = createHash('sha256').update(JSON.stringify(dto)).digest('hex');
    const orderId = randomUUID();
    let customerId: string = randomUUID();
    let registeredCustomer = false;
    if (authorization) {
      if (!authorization.startsWith('Bearer ')) throw new UnauthorizedException('Invalid customer session.');
      try {
        const { payload } = await jwtVerify(
          authorization.slice(7),
          new TextEncoder().encode(this.config.getOrThrow<string>('CUSTOMER_JWT_SECRET')),
          { algorithms: ['HS256'], issuer: 'fatu-kitchen', audience: 'storefront' },
        );
        if (typeof payload.sub !== 'string') throw new Error('missing subject');
        customerId = payload.sub;
        registeredCustomer = true;
      } catch {
        throw new UnauthorizedException('Invalid or expired customer session.');
      }
    }
    const orderNumber = `FK-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 8).toUpperCase()}`;
    if (dto.orderType !== 'CATERING' && dto.paymentPlan === 'CATERING_50_50')
      throw new UnprocessableEntityException('The 50% deposit plan is available only for catering orders.');
    const paymentPlan = dto.orderType === 'CATERING' ? (dto.paymentPlan ?? 'CATERING_50_50') : 'FULL_UPFRONT';
    const total = quote.qualifyingTotalCents;
    const amountDue = requiredPaymentCents(dto.orderType, total, paymentPlan);
    const accessToken = this.tokens.issue(orderId, idempotencyKey.trim());
    const response = await this.db.transaction(async (client) => {
      const claim = await client.query<{ id: string }>(
        `INSERT INTO order_placement_requests(idempotency_key,request_hash,order_id) VALUES($1,$2,$3) ON CONFLICT(idempotency_key) DO NOTHING RETURNING id`,
        [idempotencyKey.trim(), requestHash, orderId],
      );
      if (!claim.rowCount) {
        const prior = await client.query<{
          request_hash: string;
          order_id: string;
          response_payload: Record<string, unknown> | null;
        }>(
          `SELECT request_hash,order_id,response_payload FROM order_placement_requests WHERE idempotency_key=$1 FOR UPDATE`,
          [idempotencyKey.trim()],
        );
        if (!prior.rowCount || prior.rows[0].request_hash !== requestHash)
          throw new ConflictException('Idempotency key was already used for a different request.');
        if (!prior.rows[0].response_payload)
          throw new ConflictException('The original order request is still processing.');
        return {
          ...prior.rows[0].response_payload,
          orderAccessToken: this.tokens.issue(prior.rows[0].order_id, idempotencyKey.trim()),
          idempotentReplay: true,
        };
      }

      const variants = new Map<
        string,
        {
          product_id: string;
          variant_id: string;
          name: string;
          description: string;
          price: string;
          allergens: unknown;
        }
      >();
      for (const line of dto.lines as CartLineInput[]) {
        const found = await client.query<{
          product_id: string;
          variant_id: string;
          name: string;
          description: string;
          price: string;
          allergens: unknown;
        }>(
          `SELECT p.id product_id,v.id variant_id,p.name,COALESCE(p.long_description,p.short_description,p.name) description,v.price,COALESCE(r.allergen_review,'{}'::jsonb) allergens FROM catalog_products p JOIN catalog_product_variants v ON v.product_id=p.id LEFT JOIN product_recipe_drafts r ON r.product_id=p.id WHERE p.slug=$1 AND v.tier=$2 AND v.tray_size=$3 AND p.publication_status='ACTIVE' AND v.is_active=true`,
          [line.productSlug, line.tier, line.traySize],
        );
        if (!found.rowCount)
          throw new UnprocessableEntityException(`Unavailable catalog selection: ${line.productSlug}.`);
        const expected = Number(found.rows[0].price) * 100;
        if (
          expected !==
          (
            {
              MIXED_MEAT_FULL: 23000,
              MIXED_MEAT_HALF: 12000,
              SEAFOOD_FULL: 28000,
              SEAFOOD_HALF: 15000,
            } as Record<string, number>
          )[`${line.tier}_${line.traySize}`]
        )
          throw new UnprocessableEntityException(`Catalog price mismatch for ${line.productSlug}.`);
        variants.set(`${line.productSlug}:${line.tier}:${line.traySize}`, found.rows[0]);
      }

      if (registeredCustomer) {
        const account = await client.query(
          `SELECT id FROM customers WHERE id=$1 AND is_guest=false FOR UPDATE`,
          [customerId],
        );
        if (!account.rowCount) throw new UnauthorizedException('Registered customer account was not found.');
      } else
        await client.query(
          `INSERT INTO customers(id,first_name,last_name,email,phone,is_guest) VALUES($1,$2,$3,$4,$5,true)`,
          [
            customerId,
            dto.customer.firstName.trim(),
            dto.customer.lastName.trim(),
            dto.customer.email.trim().toLowerCase(),
            dto.customer.phone.trim(),
          ],
        );
      await client.query(
        `INSERT INTO orders(id,order_number,customer_id,order_type,status,payment_status,payment_plan,merchandise_subtotal,discount_total,tax_total,shipping_total,tip_total,grand_total,qualifying_total,customer_comments) VALUES($1,$2,$3,$4,'AWAITING_PAYMENT','UNPAID',$5,$6,$7,$8,$9,$10,$11,$11,$12)`,
        [
          orderId,
          orderNumber,
          customerId,
          dto.orderType,
          paymentPlan,
          quote.merchandiseCents / 100,
          quote.discountCents / 100,
          quote.taxCents / 100,
          quote.shippingCents / 100,
          quote.tipCents / 100,
          total / 100,
          preferences.specialInstructions ?? null,
        ],
      );
      await client.query(
        `INSERT INTO order_addresses(order_id,address_type,recipient_name,line1,line2,city,state_code,postal_code,country_code,phone) VALUES($1,'SHIPPING',$2,$3,$4,$5,$6,$7,'US',$8)`,
        [
          orderId,
          `${dto.customer.firstName.trim()} ${dto.customer.lastName.trim()}`,
          dto.address.line1.trim(),
          dto.address.line2?.trim() || null,
          dto.address.city.trim(),
          dto.address.state.toUpperCase(),
          dto.address.postalCode.trim(),
          dto.customer.phone.trim(),
        ],
      );
      await client.query(
        `INSERT INTO order_customer_inputs(order_id,allergy_input,special_instructions,shipping_notes,holiday_request,kitchen_review_status) VALUES($1,$2,$3,$4,$5,$6)`,
        [
          orderId,
          String(preferences.allergyInput),
          preferences.specialInstructions ?? null,
          preferences.shippingNotes ?? null,
          preferences.holidayRequest ?? null,
          preferences.specialInstructions ? 'PENDING_REVIEW' : 'NOT_REQUIRED',
        ],
      );
      const allergy = String(preferences.allergyInput).trim();
      const hasAllergy = !['NONE', 'NO', 'NO KNOWN ALLERGIES'].includes(allergy.toUpperCase());
      for (const line of dto.lines as CartLineInput[]) {
        const variant = variants.get(`${line.productSlug}:${line.tier}:${line.traySize}`)!;
        const itemId = randomUUID();
        const unitCents = Math.round(Number(variant.price) * 100);
        await client.query(
          `INSERT INTO order_items(id,order_id,product_id,variant_id,product_name_snapshot,sku_snapshot,description_snapshot,quantity,unit_base_price,unit_final_price,line_total,customer_instructions) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10,$11)`,
          [
            itemId,
            orderId,
            variant.product_id,
            variant.variant_id,
            variant.name,
            `${line.productSlug}-${line.tier}-${line.traySize}`.toUpperCase(),
            variant.description,
            line.quantity,
            unitCents / 100,
            (unitCents * line.quantity) / 100,
            preferences.specialInstructions ?? null,
          ],
        );
        for (const protein of line.selectedProteins)
          await client.query(
            `INSERT INTO order_item_selections(order_item_id,selection_type,group_name_snapshot,value_name_snapshot) VALUES($1,'PROTEIN','Protein',$2)`,
            [itemId, protein],
          );
        await client.query(
          `INSERT INTO order_item_allergy_declarations(order_item_id,has_declared_allergy,customer_allergy_text,acknowledgement_version,acknowledged_at,risk_level,review_status,recipe_allergens_snapshot,label_allergens_snapshot) VALUES($1,$2,$3,'v1.8-backend',now(),$4,$5,$6::jsonb,$6::jsonb)`,
          [
            itemId,
            hasAllergy,
            hasAllergy ? allergy : null,
            hasAllergy ? 'HIGH' : 'NONE',
            hasAllergy ? 'PENDING' : 'NOT_REQUIRED',
            JSON.stringify(variant.allergens),
          ],
        );
      }
      const schedule = await client.query<{ id: string }>(
        `INSERT INTO payment_schedules(order_id,schedule_type,order_total,required_to_confirm,balance_remaining) VALUES($1,$2,$3,$4,$3) RETURNING id`,
        [orderId, paymentPlan, total / 100, amountDue / 100],
      );
      const initialInstallment = await client.query<{ id: string }>(
        `INSERT INTO payment_installments(payment_schedule_id,installment_type,sequence_number,amount_due) VALUES($1,$2,1,$3) RETURNING id`,
        [schedule.rows[0].id, paymentPlan === 'CATERING_50_50' ? 'DEPOSIT' : 'FULL', amountDue / 100],
      );
      if (paymentPlan === 'CATERING_50_50')
        await client.query(
          `INSERT INTO payment_installments(payment_schedule_id,installment_type,sequence_number,amount_due) VALUES($1,'BALANCE',2,$2)`,
          [schedule.rows[0].id, (total - amountDue) / 100],
        );
      await client.query(
        `INSERT INTO fulfillment_schedules(order_id,schedule_type,minimum_lead_hours,earliest_eligible_at,requested_ship_date) VALUES($1,$2,$3,now()+make_interval(hours => $3),$4::date)`,
        [orderId, dto.orderType, dto.orderType === 'CATERING' ? 96 : 48, dispatch.shipDate ?? null],
      );
      await client.query(
        `INSERT INTO order_operational_state(order_id,order_number,customer_id,guest_email,destination_postal_code,order_type,amount_due_cents,environment,is_demo) VALUES($1,$2,$3,$4,$5,$6,$7,$8,false)`,
        [
          orderId,
          orderNumber,
          customerId,
          dto.customer.email.trim().toLowerCase(),
          dto.address.postalCode,
          dto.orderType,
          amountDue,
          this.config.get<string>('APP_ENVIRONMENT') === 'preview' ? 'preview' : 'production',
        ],
      );
      await client.query(
        `INSERT INTO order_cart_snapshots(order_id,cart_payload,customer_preferences,destination_address,quote_payload,dispatch_payload) VALUES($1,$2::jsonb,$3::jsonb,$4::jsonb,$5::jsonb,$6::jsonb)`,
        [
          orderId,
          JSON.stringify(dto.lines),
          JSON.stringify(preferences),
          JSON.stringify(dto.address),
          JSON.stringify(quote),
          JSON.stringify(dispatch),
        ],
      );
      await client.query(
        `INSERT INTO guest_order_access_tokens(order_id,token_hash,expires_at) VALUES($1,$2,now()+interval '30 days')`,
        [orderId, this.tokens.hash(accessToken)],
      );
      let manualPayment: Record<string, unknown> | null = null;
      if (dto.paymentMethod === 'ZELLE' || dto.paymentMethod === 'CASH_APP') {
        const intent = await client.query<{ id: string; expires_at: Date }>(
          `INSERT INTO manual_payment_intents(idempotency_key,order_id,installment_id,intent_kind,method,status,order_type,qualifying_total_cents,amount_due_cents,currency,customer_payload,cart_payload,tax_quote_id,expires_at,reserve_inventory,reserve_capacity,kitchen_queued) VALUES($1,$2,$3,'INITIAL',$4,'PENDING_MANUAL_VERIFICATION',$5,$6,$7,'USD',$8::jsonb,$9::jsonb,$10,now()+interval '4 hours',false,false,false) RETURNING id,expires_at`,
          [
            `order:${idempotencyKey.trim()}`,
            orderId,
            initialInstallment.rows[0].id,
            dto.paymentMethod,
            dto.orderType,
            total,
            amountDue,
            JSON.stringify({ customer: dto.customer, address: dto.address }),
            JSON.stringify(dto.lines),
            taxQuote.quoteId,
          ],
        );
        const destination =
          dto.paymentMethod === 'ZELLE'
            ? `Zelle: ${this.config.get<string>('ZELLE_PHONE')} or ${this.config.get<string>('ZELLE_EMAIL')}`
            : `Cash App: ${this.config.get<string>('CASH_APP_TAG')}`;
        manualPayment = {
          intentId: intent.rows[0].id,
          installmentId: initialInstallment.rows[0].id,
          expiresAt: intent.rows[0].expires_at,
          method: dto.paymentMethod,
          status: 'PENDING_MANUAL_VERIFICATION',
          reserveInventory: false,
          reserveKitchenCapacity: false,
          instructions: [
            `Send the exact amount to ${destination}.`,
            `Include order ${orderNumber} in the memo or note.`,
            'No inventory or kitchen capacity is reserved until staff verifies cleared funds.',
          ],
        };
      }
      await client.query(
        `INSERT INTO transactional_outbox(aggregate_type,aggregate_id,event_type,payload) VALUES('ORDER',$1,'ORDER_PLACED_NOTIFICATION',$2::jsonb) ON CONFLICT(aggregate_type,aggregate_id,event_type) DO NOTHING`,
        [
          orderId,
          JSON.stringify({
            orderId,
            orderNumber,
            recipient: this.config.get<string>('ORDER_NOTIFICATION_EMAIL') ?? 'fatuskitchen1@gmail.com',
          }),
        ],
      );
      const base = {
        ok: true,
        orderId,
        orderNumber,
        paymentState: 'PENDING',
        paymentConfirmed: false,
        amountDueCents: amountDue,
        balanceRemainingCents: total,
        qualifyingTotalCents: total,
        orderType: dto.orderType,
        paymentMethod: dto.paymentMethod,
        dispatch,
        manualPayment,
      };
      await client.query(
        `UPDATE order_placement_requests SET response_payload=$2::jsonb,completed_at=now() WHERE idempotency_key=$1`,
        [idempotencyKey.trim(), JSON.stringify(base)],
      );
      return { ...base, orderAccessToken: accessToken, idempotentReplay: false };
    });
    return response;
  }
}

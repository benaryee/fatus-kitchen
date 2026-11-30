import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { validateCart, type CartLineInput } from '@fatu/domain';
import { DatabaseService } from '../config/database.service.js';
import type { GuestLookupDto } from './order-access.dto.js';
import { OrderAuthorizationService } from './order-authorization.service.js';
interface OrderRow {
  order_id: string;
  order_number: string;
  order_status: string;
  payment_status: string;
  payment_schedule_status: string;
  balance_remaining: string;
  payment_verification_state: string;
  paid_at: Date | null;
  kitchen_queued_at: Date | null;
  cart_payload: CartLineInput[];
  customer_preferences: Record<string, unknown>;
  dispatch_payload: Record<string, unknown>;
  created_at: Date;
}
@Injectable()
export class OrderAccessService {
  constructor(
    private readonly db: DatabaseService,
    private readonly authorization: OrderAuthorizationService,
  ) {}
  private readonly select = `SELECT s.order_id,s.order_number,o.status::text order_status,o.payment_status::text,ps.status::text payment_schedule_status,ps.balance_remaining::text,s.payment_verification_state,s.paid_at,s.kitchen_queued_at,c.cart_payload,c.customer_preferences,c.dispatch_payload,s.created_at FROM order_operational_state s JOIN orders o ON o.id=s.order_id JOIN payment_schedules ps ON ps.order_id=o.id JOIN order_cart_snapshots c ON c.order_id=s.order_id`;
  private publicOrder(row: OrderRow) {
    return {
      orderId: row.order_id,
      orderNumber: row.order_number,
      status: row.order_status,
      paymentStatus: row.payment_status,
      paymentScheduleStatus: row.payment_schedule_status,
      balanceRemainingCents: Math.round(Number(row.balance_remaining) * 100),
      paymentState: row.payment_verification_state,
      paymentConfirmed: row.payment_verification_state === 'VERIFIED',
      paidAt: row.paid_at,
      kitchenQueuedAt: row.kitchen_queued_at,
      dispatch: row.dispatch_payload,
      createdAt: row.created_at,
      reorderEligible: row.order_status === 'COMPLETED',
    };
  }
  async guestLookup(dto: GuestLookupDto) {
    const result = await this.db.query<OrderRow>(
      `${this.select} WHERE s.order_number=$1 AND lower(s.guest_email)=lower($2) AND s.destination_postal_code=$3`,
      [dto.orderNumber, dto.email, dto.postalCode],
    );
    if (!result.rowCount) throw new NotFoundException('Order details did not match.');
    return this.publicOrder(result.rows[0]);
  }
  async status(orderId: string, token?: string, authorization?: string) {
    await this.authorization.assert(orderId, token, authorization);
    const result = await this.db.query<OrderRow>(`${this.select} WHERE s.order_id=$1`, [orderId]);
    if (!result.rowCount) throw new NotFoundException('Order not found.');
    const installments = await this.db.query(
      `SELECT i.id,i.installment_type,i.sequence_number,(i.amount_due*100)::bigint::text amount_due_cents,i.status::text,i.due_at,i.paid_at FROM payment_installments i JOIN payment_schedules s ON s.id=i.payment_schedule_id WHERE s.order_id=$1 ORDER BY i.sequence_number`,
      [orderId],
    );
    return {
      ...this.publicOrder(result.rows[0]),
      installments: installments.rows.map((item) => ({
        ...item,
        amountDueCents: Number(item.amount_due_cents),
      })),
    };
  }
  async history(customerId: string) {
    const result = await this.db.query<OrderRow>(
      `${this.select} WHERE s.customer_id=$1 ORDER BY s.created_at DESC LIMIT 100`,
      [customerId],
    );
    const items = result.rows.map((row) => this.publicOrder(row));
    return { items, lastCompletedOrder: items.find((item) => item.reorderEligible) ?? null };
  }
  async registeredReorder(orderId: string, customerId: string) {
    const result = await this.db.query<OrderRow>(`${this.select} WHERE s.order_id=$1 AND s.customer_id=$2`, [
      orderId,
      customerId,
    ]);
    if (!result.rowCount) throw new NotFoundException('Order not found.');
    return this.rebuild(result.rows[0]);
  }
  async registeredReorderLast(customerId: string) {
    const result = await this.db.query<OrderRow>(
      `${this.select} WHERE s.customer_id=$1 AND o.status='COMPLETED' ORDER BY o.created_at DESC LIMIT 1`,
      [customerId],
    );
    if (!result.rowCount) throw new NotFoundException('No completed order is available to reorder.');
    return this.rebuild(result.rows[0]);
  }
  async guestReorder(dto: GuestLookupDto) {
    const result = await this.db.query<OrderRow>(
      `${this.select} WHERE s.order_number=$1 AND lower(s.guest_email)=lower($2) AND s.destination_postal_code=$3`,
      [dto.orderNumber, dto.email, dto.postalCode],
    );
    if (!result.rowCount) throw new NotFoundException('Order details did not match.');
    return this.rebuild(result.rows[0]);
  }
  private async rebuild(row: OrderRow) {
    if (row.order_status !== 'COMPLETED')
      throw new ConflictException('Only completed orders are eligible for fast reorder.');
    const [variants, availability] = await Promise.all([
      this.db.query<{
        slug: string;
        tier: string;
        tray_size: string;
        price: string;
        is_active: boolean;
        publication_status: string;
      }>(
        `SELECT p.slug,v.tier,v.tray_size,v.price,v.is_active,p.publication_status FROM catalog_products p JOIN catalog_product_variants v ON v.product_id=p.id WHERE (p.slug,v.tier,v.tray_size) IN (SELECT x.slug,x.tier,x.tray_size FROM jsonb_to_recordset($1::jsonb) AS x(slug text,tier text,tray_size text))`,
        [
          JSON.stringify(
            row.cart_payload.map((line) => ({
              slug: line.productSlug,
              tier: line.tier,
              tray_size: line.traySize,
            })),
          ),
        ],
      ),
      this.db.query<{ is_available: boolean }>(
        `SELECT is_available FROM catalog_live_availability WHERE product_slug='potato-greens'`,
      ),
    ]);
    const potatoGreensAvailable = availability.rows[0]?.is_available ?? false;
    const byVariant = new Map(
      variants.rows.map((item) => [`${item.slug}:${item.tier}:${item.tray_size}`, item]),
    );
    const unavailable: string[] = [];
    const lines = row.cart_payload.map((line) => {
      const current = byVariant.get(`${line.productSlug}:${line.tier}:${line.traySize}`);
      if (!current || !current.is_active || current.publication_status !== 'ACTIVE')
        unavailable.push(line.productSlug);
      return { ...line, unitPriceCents: current ? Math.round(Number(current.price) * 100) : null };
    });
    const validationErrors = [
      ...validateCart(row.cart_payload, potatoGreensAvailable),
      ...unavailable.map((productSlug) => ({
        code: 'VARIANT_UNAVAILABLE',
        field: 'lines',
        message: `${productSlug} is not currently available and must be removed or replaced.`,
      })),
    ];
    const currentMerchandiseTotalCents = lines.reduce(
      (sum, line) => sum + (line.unitPriceCents ?? 0) * line.quantity,
      0,
    );
    return {
      sourceOrderNumber: row.order_number,
      sourceOrderStatus: row.order_status,
      cart: { lines, currentMerchandiseTotalCents },
      customerPreferences: row.customer_preferences,
      validationErrors,
      liveAvailability: { potatoGreens: potatoGreensAvailable },
      requiresCheckoutRevalidation: true,
      message:
        'Your completed order was rebuilt using current active variants and prices. Allergy Information and Made to Your Satisfaction comments were preserved. Potato Greens availability, half-tray quantity, Sunday noon Central cutoff, contiguous-U.S. destination, destination tax, $50 shipping, tips, and the $160 qualifying minimum will be validated again at checkout.',
    };
  }
}

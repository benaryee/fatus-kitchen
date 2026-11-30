import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../config/database.service.js';
export interface PendingOrderProjection {
  orderId: string;
  orderNumber: string;
  customerId?: string;
  guestEmail?: string;
  destinationPostalCode: string;
  orderType: 'STANDARD' | 'CATERING';
  amountDueCents: number;
  environment?: 'development' | 'preview' | 'production';
  isDemo?: boolean;
  cartPayload: unknown[];
  customerPreferences: Record<string, unknown>;
  destinationAddress: Record<string, unknown>;
  quotePayload: Record<string, unknown>;
  dispatchPayload: Record<string, unknown>;
}
@Injectable()
export class OrderProjectionService {
  constructor(private readonly db: DatabaseService) {}
  async registerPending(input: PendingOrderProjection) {
    return this.db.transaction(async (client) => {
      await client.query(
        `INSERT INTO order_operational_state(order_id,order_number,customer_id,guest_email,destination_postal_code,order_type,amount_due_cents,environment,is_demo) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(order_id) DO NOTHING`,
        [
          input.orderId,
          input.orderNumber,
          input.customerId ?? null,
          input.guestEmail ?? null,
          input.destinationPostalCode,
          input.orderType,
          input.amountDueCents,
          input.environment ?? 'production',
          input.isDemo ?? false,
        ],
      );
      await client.query(
        `INSERT INTO order_cart_snapshots(order_id,cart_payload,customer_preferences,destination_address,quote_payload,dispatch_payload) VALUES($1,$2::jsonb,$3::jsonb,$4::jsonb,$5::jsonb,$6::jsonb) ON CONFLICT(order_id) DO NOTHING`,
        [
          input.orderId,
          JSON.stringify(input.cartPayload),
          JSON.stringify(input.customerPreferences),
          JSON.stringify(input.destinationAddress),
          JSON.stringify(input.quotePayload),
          JSON.stringify(input.dispatchPayload),
        ],
      );
      return {
        orderId: input.orderId,
        orderNumber: input.orderNumber,
        paymentState: 'PENDING',
        reserveInventory: false,
        reserveKitchenCapacity: false,
        kitchenQueued: false,
      };
    });
  }
}

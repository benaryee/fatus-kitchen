import { Module } from '@nestjs/common';
import { StaffApiKeyGuard } from '../auth/staff-api-key.guard.js';
import { CheckoutModule } from '../checkout/checkout.module.js';
import { DatabaseService } from '../config/database.service.js';
import { OrdersModule } from '../orders/orders.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { OwnerFeedbackService } from './owner-feedback.service.js';
import { PreviewController } from './preview.controller.js';
import { PreviewOrderService } from './preview-order.service.js';
@Module({
  imports: [CheckoutModule, OrdersModule, PaymentsModule],
  controllers: [PreviewController],
  providers: [DatabaseService, PreviewOrderService, OwnerFeedbackService, StaffApiKeyGuard],
})
export class PreviewModule {}

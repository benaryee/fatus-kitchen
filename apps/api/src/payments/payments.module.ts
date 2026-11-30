import { Module } from '@nestjs/common';
import { StaffApiKeyGuard } from '../auth/staff-api-key.guard.js';
import { DatabaseService } from '../config/database.service.js';
import { OrdersModule } from '../orders/orders.module.js';
import { CancellationController, StaffCancellationController } from './cancellation.controller.js';
import { CancellationService } from './cancellation.service.js';
import { ManualVerificationController } from './manual-verification.controller.js';
import { ManualVerificationService } from './manual-verification.service.js';
import { PaymentPromotionService } from './payment-promotion.service.js';
import { PaymentSessionController } from './payment-session.controller.js';
import { PaymentSessionService } from './payment-session.service.js';
import { PayPalVerificationService } from './paypal-verification.service.js';
import { WebhookController } from './webhook.controller.js';
@Module({
  imports: [OrdersModule],
  controllers: [
    WebhookController,
    ManualVerificationController,
    PaymentSessionController,
    CancellationController,
    StaffCancellationController,
  ],
  providers: [
    DatabaseService,
    PaymentPromotionService,
    PayPalVerificationService,
    ManualVerificationService,
    PaymentSessionService,
    CancellationService,
    StaffApiKeyGuard,
  ],
  exports: [PaymentPromotionService],
})
export class PaymentsModule {}

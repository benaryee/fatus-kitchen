import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module.js';
import { DatabaseService } from '../config/database.service.js';
import { CheckoutController } from './checkout.controller.js';
import { CheckoutService } from './checkout.service.js';
import { ManualPaymentService } from './manual-payment.service.js';
import { TaxQuoteService } from './tax-quote.service.js';
@Module({
  imports: [CatalogModule],
  controllers: [CheckoutController],
  providers: [CheckoutService, TaxQuoteService, ManualPaymentService, DatabaseService],
  exports: [CheckoutService],
})
export class CheckoutModule {}

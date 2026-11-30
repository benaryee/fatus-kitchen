import { Module } from '@nestjs/common';
import { CustomerAuthGuard } from '../auth/customer-auth.guard.js';
import { CheckoutModule } from '../checkout/checkout.module.js';
import { DatabaseService } from '../config/database.service.js';
import { OrderAccessController } from './order-access.controller.js';
import { OrderAccessService } from './order-access.service.js';
import { OrderAccessTokenService } from './order-access-token.service.js';
import { OrderAuthorizationService } from './order-authorization.service.js';
import { OrderPlacementController } from './order-placement.controller.js';
import { OrderPlacementService } from './order-placement.service.js';
import { OrderProjectionService } from './order-projection.service.js';
@Module({
  imports: [CheckoutModule],
  controllers: [OrderAccessController, OrderPlacementController],
  providers: [
    DatabaseService,
    OrderAccessService,
    OrderAccessTokenService,
    OrderAuthorizationService,
    OrderPlacementService,
    OrderProjectionService,
    CustomerAuthGuard,
  ],
  exports: [OrderProjectionService, OrderAccessTokenService, OrderAuthorizationService],
})
export class OrdersModule {}

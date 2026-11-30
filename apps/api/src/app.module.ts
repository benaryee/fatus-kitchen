import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { CheckoutModule } from './checkout/checkout.module.js';
import { CorrelationIdMiddleware } from './common/correlation-id.middleware.js';
import { DatabaseService } from './config/database.service.js';
import { validateEnv } from './config/env.js';
import { FulfillmentModule } from './fulfillment/fulfillment.module.js';
import { HealthController } from './health/health.controller.js';
import { KitchenModule } from './kitchen/kitchen.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { PreviewModule } from './preview/preview.module.js';
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    AuthModule,
    CatalogModule,
    CheckoutModule,
    PaymentsModule,
    KitchenModule,
    OrdersModule,
    PreviewModule,
    FulfillmentModule,
  ],
  controllers: [HealthController],
  providers: [DatabaseService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*');
  }
}

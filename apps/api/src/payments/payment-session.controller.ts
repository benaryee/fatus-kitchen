import { Body, Controller, Headers, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ManualPaymentIntentDto, PaymentSessionDto } from './payment-session.dto.js';
import { PaymentSessionService } from './payment-session.service.js';
@Controller('api/orders')
export class PaymentSessionController {
  constructor(private readonly service: PaymentSessionService) {}
  @Post(':id/payment-session') @Throttle({ default: { limit: 10, ttl: 60_000 } }) create(
    @Param('id') id: string,
    @Headers('x-order-access-token') token: string | undefined,
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-idempotency-key') key: string,
    @Body() body: PaymentSessionDto,
  ) {
    return this.service.create(id, token, authorization, key, body);
  }
  @Post(':id/manual-payment-intent') @Throttle({ default: { limit: 5, ttl: 60_000 } }) manual(
    @Param('id') id: string,
    @Headers('x-order-access-token') token: string | undefined,
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-idempotency-key') key: string,
    @Body() body: ManualPaymentIntentDto,
  ) {
    return this.service.createManual(id, token, authorization, key, body);
  }
}

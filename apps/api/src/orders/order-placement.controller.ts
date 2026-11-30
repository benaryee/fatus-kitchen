import { Body, Controller, Headers, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PlaceOrderDto } from './order-placement.dto.js';
import { OrderPlacementService } from './order-placement.service.js';
@Controller('api/orders')
export class OrderPlacementController {
  constructor(private readonly service: OrderPlacementService) {}
  @Post() @Throttle({ default: { limit: 10, ttl: 60_000 } }) place(
    @Body() body: PlaceOrderDto,
    @Headers('x-idempotency-key') key: string,
    @Headers('authorization') authorization?: string,
  ) {
    return this.service.place(body, key, authorization);
  }
}

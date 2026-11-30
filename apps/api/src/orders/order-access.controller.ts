import { Body, Controller, Get, Headers, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CustomerAuthGuard } from '../auth/customer-auth.guard.js';
import { GuestLookupDto } from './order-access.dto.js';
import { OrderAccessService } from './order-access.service.js';

@Controller('api/orders')
export class OrderAccessController {
  constructor(private readonly service: OrderAccessService) {}
  @Post('guest/lookup') @Throttle({ default: { limit: 5, ttl: 60_000 } }) guestLookup(
    @Body() body: GuestLookupDto,
  ) {
    return this.service.guestLookup(body);
  }
  @Post('guest/reorder') @Throttle({ default: { limit: 5, ttl: 60_000 } }) guestReorder(
    @Body() body: GuestLookupDto,
  ) {
    return this.service.guestReorder(body);
  }
  @Get(':id/status') @Throttle({ default: { limit: 20, ttl: 60_000 } }) status(
    @Param('id') id: string,
    @Headers('x-order-access-token') token?: string,
    @Headers('authorization') authorization?: string,
  ) {
    return this.service.status(id, token, authorization);
  }
  @Get('history') @UseGuards(CustomerAuthGuard) history(@Req() request: any) {
    return this.service.history(request.customerId);
  }
  @Post('history/reorder-last') @UseGuards(CustomerAuthGuard) reorderLast(@Req() request: any) {
    return this.service.registeredReorderLast(request.customerId);
  }
  @Post(':id/reorder') @UseGuards(CustomerAuthGuard) reorder(@Param('id') id: string, @Req() request: any) {
    return this.service.registeredReorder(id, request.customerId);
  }
}

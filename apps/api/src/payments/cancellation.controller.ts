import { Body, Controller, Get, Headers, Param, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { StaffApiKeyGuard } from '../auth/staff-api-key.guard.js';
import {
  CancellationDto,
  ManualRefundCompletionDto,
  StaffCancellationApprovalDto,
} from './cancellation.dto.js';
import { CancellationService } from './cancellation.service.js';
@Controller('api/orders')
export class CancellationController {
  constructor(private readonly service: CancellationService) {}
  @Post(':id/cancel') @Throttle({ default: { limit: 5, ttl: 60_000 } }) cancel(
    @Param('id') id: string,
    @Headers('x-order-access-token') token: string | undefined,
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-idempotency-key') key: string,
    @Body() body: CancellationDto,
  ) {
    return this.service.request(id, token, authorization, key, body.reason);
  }
}
@Controller('api/staff/cancellations')
@UseGuards(StaffApiKeyGuard)
export class StaffCancellationController {
  constructor(private readonly service: CancellationService) {}
  @Get() pending() {
    return this.service.pending();
  }
  @Post(':id/approve') approve(@Param('id') id: string, @Body() body: StaffCancellationApprovalDto) {
    return this.service.approve(id, body);
  }
  @Post('refunds/:id/complete-manual') complete(
    @Param('id') id: string,
    @Body() body: ManualRefundCompletionDto,
  ) {
    return this.service.completeManualRefund(id, body);
  }
}

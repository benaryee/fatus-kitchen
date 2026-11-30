import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { StaffApiKeyGuard } from '../auth/staff-api-key.guard.js';
import { OwnerFeedbackDto, OwnerFeedbackStatusDto } from './owner-feedback.dto.js';
import { OwnerFeedbackService } from './owner-feedback.service.js';
import { PreviewOrderDto } from './preview-order.dto.js';
import { PreviewOrderService } from './preview-order.service.js';
@Controller('api/preview')
export class PreviewController {
  constructor(
    private readonly orders: PreviewOrderService,
    private readonly feedback: OwnerFeedbackService,
  ) {}
  @Post('orders') place(@Body() body: PreviewOrderDto) {
    return this.orders.place(body);
  }
  @Post('feedback') submitFeedback(@Body() body: OwnerFeedbackDto) {
    return this.feedback.submit(body);
  }
  @Get('feedback') @UseGuards(StaffApiKeyGuard) listFeedback() {
    return this.feedback.list();
  }
  @Patch('feedback/:id') @UseGuards(StaffApiKeyGuard) updateFeedback(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: OwnerFeedbackStatusDto,
  ) {
    return this.feedback.updateStatus(id, body);
  }
}

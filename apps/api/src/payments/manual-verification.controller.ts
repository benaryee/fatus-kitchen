import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { StaffApiKeyGuard } from '../auth/staff-api-key.guard.js';
import { ManualVerificationDto } from './manual-verification.dto.js';
import { ManualVerificationService } from './manual-verification.service.js';
@Controller('api/staff/manual-payments')
@UseGuards(StaffApiKeyGuard)
export class ManualVerificationController {
  constructor(private readonly service: ManualVerificationService) {}
  @Get() pending() {
    return this.service.pending();
  }
  @Post(':id/verify') verify(@Param('id') id: string, @Body() body: ManualVerificationDto) {
    return this.service.verify(id, body);
  }
}

import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { StaffApiKeyGuard } from '../auth/staff-api-key.guard.js';
import {
  BatchAllocationDto,
  BatchReleaseDto,
  KitchenFlagsDto,
  KitchenStatusDto,
  ProductionBatchDto,
  TemperatureLogDto,
} from './kitchen.dto.js';
import { KitchenService } from './kitchen.service.js';

@Controller('api/staff/kitchen')
@UseGuards(StaffApiKeyGuard)
export class KitchenController {
  constructor(private readonly service: KitchenService) {}
  @Get('queue') list(@Query('stage') stage?: string) {
    return this.service.list(stage);
  }
  @Get('batches') batches(@Query('status') status?: string) {
    return this.service.listBatches(status);
  }
  @Get('queue/:id/traceability') traceability(@Param('id') id: string) {
    return this.service.traceability(id);
  }
  @Patch('queue/:id/status') status(@Param('id') id: string, @Body() body: KitchenStatusDto) {
    return this.service.changeStage(id, body);
  }
  @Patch('queue/:id/flags') flags(@Param('id') id: string, @Body() body: KitchenFlagsDto) {
    return this.service.flags(id, body);
  }
  @Post('batches') createBatch(@Body() body: ProductionBatchDto) {
    return this.service.createBatch(body);
  }
  @Post('batches/:id/temperature-logs') temperature(
    @Param('id') id: string,
    @Body() body: TemperatureLogDto,
  ) {
    return this.service.addTemperature(id, body);
  }
  @Post('batches/:id/allocations') allocation(@Param('id') id: string, @Body() body: BatchAllocationDto) {
    return this.service.allocate(id, body);
  }
  @Patch('batches/:id/release') release(@Param('id') id: string, @Body() body: BatchReleaseDto) {
    return this.service.releaseBatch(id, body);
  }
}

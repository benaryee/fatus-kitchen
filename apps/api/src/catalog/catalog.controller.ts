import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { StaffApiKeyGuard } from '../auth/staff-api-key.guard.js';
import { CatalogService } from './catalog.service.js';
import { PotatoGreensAvailabilityDto } from './catalog.dto.js';

@Controller('api')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}
  @Get('catalog') list() {
    return this.catalog.list();
  }
  @Patch('staff/catalog/potato-greens-availability')
  @UseGuards(StaffApiKeyGuard)
  availability(@Body() body: PotatoGreensAvailabilityDto) {
    return this.catalog.setPotatoGreensAvailability(body.available);
  }
}

import { Module } from '@nestjs/common';
import { StaffApiKeyGuard } from '../auth/staff-api-key.guard.js';
import { DatabaseService } from '../config/database.service.js';
import { CatalogController } from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';
@Module({
  controllers: [CatalogController],
  providers: [CatalogService, DatabaseService, StaffApiKeyGuard],
  exports: [CatalogService],
})
export class CatalogModule {}

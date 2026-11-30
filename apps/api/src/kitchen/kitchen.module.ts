import { Module } from '@nestjs/common';
import { StaffApiKeyGuard } from '../auth/staff-api-key.guard.js';
import { DatabaseService } from '../config/database.service.js';
import { KitchenController } from './kitchen.controller.js';
import { KitchenService } from './kitchen.service.js';
@Module({ controllers: [KitchenController], providers: [DatabaseService, KitchenService, StaffApiKeyGuard] })
export class KitchenModule {}

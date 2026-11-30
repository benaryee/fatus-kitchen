import { Module } from "@nestjs/common";
import { StaffApiKeyGuard } from "../auth/staff-api-key.guard.js";
import { DatabaseService } from "../config/database.service.js";
import {
  FulfillmentController,
  InboundFulfillmentEmailController,
  StaffFulfillmentController,
} from "./fulfillment.controller.js";
import { FulfillmentService } from "./fulfillment.service.js";

@Module({
  controllers: [FulfillmentController, StaffFulfillmentController, InboundFulfillmentEmailController],
  providers: [DatabaseService, FulfillmentService, StaffApiKeyGuard],
})
export class FulfillmentModule {}

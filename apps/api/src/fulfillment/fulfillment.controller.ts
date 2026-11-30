import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  RawBodyRequest,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Request } from "express";
import { StaffApiKeyGuard } from "../auth/staff-api-key.guard.js";
import {
  FulfillmentActionDto,
  FulfillmentMilestoneDto,
  InboundFulfillmentEmailDto,
} from "./fulfillment.dto.js";
import { FulfillmentService } from "./fulfillment.service.js";

@Controller("api/fulfillment")
export class FulfillmentController {
  constructor(private readonly service: FulfillmentService) {}

  @Get("actions/:token")
  preview(@Param("token") token: string) {
    return this.service.previewAction(token);
  }

  @Post("actions/:token")
  apply(@Param("token") token: string, @Body() body: FulfillmentActionDto) {
    return this.service.applySignedAction(token, body.trackingNumber);
  }
}
@Controller("api/staff/fulfillment")
@UseGuards(StaffApiKeyGuard)
export class StaffFulfillmentController {
  constructor(private readonly service: FulfillmentService) {}

  @Post("orders/:orderId/milestones")
  milestone(@Param("orderId") orderId: string, @Body() body: FulfillmentMilestoneDto) {
    return this.service.applyStaffAction(orderId, body);
  }
}
@Controller("api/webhooks/inbound-email")
export class InboundFulfillmentEmailController {
  constructor(private readonly service: FulfillmentService) {}

  @Post()
  inbound(
    @Req() request: RawBodyRequest<Request>,
    @Body() body: InboundFulfillmentEmailDto,
    @Headers("x-inbound-timestamp") timestamp: string,
    @Headers("x-inbound-signature") signature: string,
  ) {
    return this.service.applyInboundReply(body, request.rawBody ?? Buffer.alloc(0), timestamp, signature);
  }
}

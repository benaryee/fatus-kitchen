import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";

export class FulfillmentMilestoneDto {
  @IsIn(["RECEIVED", "READY", "SHIPPED"])
  milestone!: "RECEIVED" | "READY" | "SHIPPED";

  @IsOptional()
  @IsString()
  @MaxLength(120)
  trackingNumber?: string;

  @IsOptional()
  @IsUUID()
  staffUserId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
export class FulfillmentActionDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  trackingNumber?: string;
}

export class InboundFulfillmentEmailDto {
  @IsString()
  @MaxLength(320)
  from!: string;

  @IsString()
  @MaxLength(998)
  subject!: string;

  @IsString()
  @MaxLength(20_000)
  text!: string;

  @IsString()
  @MaxLength(998)
  messageId!: string;
}

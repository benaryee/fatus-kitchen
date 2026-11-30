import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
export class CancellationDto {
  @IsOptional() @IsString() @MaxLength(1000) reason?: string;
}
export class StaffCancellationApprovalDto {
  @IsUUID() staffUserId!: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
export class ManualRefundCompletionDto {
  @IsUUID() staffUserId!: string;
  @IsString() @MaxLength(200) manualReference!: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

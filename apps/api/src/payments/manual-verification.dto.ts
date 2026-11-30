import { IsIn, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';
export class ManualVerificationDto {
  @IsInt() @Min(0) amountReceivedCents!: number;
  @IsString() @MaxLength(200) providerTransactionId!: string;
  @IsOptional() @IsIn(['REFUND', 'CREDIT']) overpaymentDisposition?: 'REFUND' | 'CREDIT';
  @IsOptional() @IsUUID() staffUserId?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

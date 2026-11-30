import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
export class KitchenStatusDto {
  @IsIn(['CONFIRMED', 'PREPARING', 'READY', 'DISPATCHED', 'COMPLETED', 'ON_HOLD']) stage!:
    'CONFIRMED' | 'PREPARING' | 'READY' | 'DISPATCHED' | 'COMPLETED' | 'ON_HOLD';
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
  @IsOptional() @IsUUID() staffUserId?: string;
}
export class KitchenFlagsDto {
  @IsOptional() @IsBoolean() rushRequested?: boolean;
  @IsOptional() @IsBoolean() capacityWarning?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(10) priority?: number;
}
export class ProductionBatchDto {
  @IsString() @MaxLength(100) lotCode!: string;
  @IsString() @MaxLength(200) recipeName!: string;
  @Min(0.001) plannedQuantity!: number;
  @IsString() @MaxLength(30) unit!: string;
  @IsOptional() @IsUUID() preparedByUserId?: string;
}
export class BatchReleaseDto {
  @IsString() preparedAt!: string;
  @IsString() freezeStartedAt!: string;
  @IsString() freezeCompletedAt!: string;
  @IsString() useByDate!: string;
  @IsOptional() @IsString() bestIfUsedByDate?: string;
  @IsUUID() releasedByUserId!: string;
}
export class TemperatureLogDto {
  @IsIn(['RECEIVING', 'COOK', 'COOL', 'FREEZE', 'STORAGE', 'PACK_OUT']) eventType!:
    'RECEIVING' | 'COOK' | 'COOL' | 'FREEZE' | 'STORAGE' | 'PACK_OUT';
  @Min(-100) @Max(500) measuredTemperatureF!: number;
  @IsString() measuredAt!: string;
  @IsOptional() @IsString() @MaxLength(100) equipmentId?: string;
  @IsUUID() recordedByUserId!: string;
  @IsBoolean() withinLimit!: boolean;
  @IsOptional() @IsString() @MaxLength(1000) correctiveAction?: string;
}
export class BatchAllocationDto {
  @IsUUID() orderItemId!: string;
  @Min(0.001) quantityAllocated!: number;
  @IsString() @MaxLength(120) packageIdentifier!: string;
  @IsOptional() @IsUUID() packedByUserId?: string;
}

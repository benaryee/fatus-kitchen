import { IsBoolean } from 'class-validator';
export class PotatoGreensAvailabilityDto {
  @IsBoolean() available!: boolean;
}

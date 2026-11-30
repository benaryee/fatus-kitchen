import { Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CheckoutQuoteDto } from '../checkout/dto/checkout.dto.js';

export class OrderCustomerDto {
  @IsString() @IsNotEmpty() @MaxLength(80) firstName!: string;
  @IsString() @IsNotEmpty() @MaxLength(80) lastName!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(7) @MaxLength(40) phone!: string;
}

export class PlaceOrderDto extends CheckoutQuoteDto {
  @ValidateNested() @Type(() => OrderCustomerDto) customer!: OrderCustomerDto;
  @IsIn(['CARD', 'APPLE_PAY', 'GOOGLE_PAY', 'PAYPAL', 'ZELLE', 'CASH_APP']) declare paymentMethod:
    'CARD' | 'APPLE_PAY' | 'GOOGLE_PAY' | 'PAYPAL' | 'ZELLE' | 'CASH_APP';
  @IsOptional() @IsIn(['FULL_UPFRONT', 'CATERING_50_50']) paymentPlan?: 'FULL_UPFRONT' | 'CATERING_50_50';
}

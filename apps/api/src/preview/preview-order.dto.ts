import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { CheckoutQuoteDto } from '../checkout/dto/checkout.dto.js';

export class PreviewOrderDto extends CheckoutQuoteDto {
  @IsString() @IsNotEmpty() @MaxLength(80) firstName!: string;
  @IsString() @IsNotEmpty() @MaxLength(80) lastName!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @IsNotEmpty() @MaxLength(40) phone!: string;
}

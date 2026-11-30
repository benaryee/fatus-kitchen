import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
export class CartLineDto {
  @IsString() @IsNotEmpty() productSlug!: string;
  @IsIn(['MIXED_MEAT', 'SEAFOOD']) tier!: 'MIXED_MEAT' | 'SEAFOOD';
  @IsIn(['FULL', 'HALF']) traySize!: 'FULL' | 'HALF';
  @IsInt() @Min(1) @Max(20) quantity!: number;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @IsIn(['CHICKEN', 'GOAT', 'BEEF', 'MIXED_MEATS', 'FISH', 'SMOKED_FISH', 'SHRIMP', 'CRAB'], { each: true })
  selectedProteins!: Array<
    'CHICKEN' | 'GOAT' | 'BEEF' | 'MIXED_MEATS' | 'FISH' | 'SMOKED_FISH' | 'SHRIMP' | 'CRAB'
  >;
}
export class AddressDto {
  @IsString() @IsNotEmpty() @MaxLength(160) line1!: string;
  @IsOptional() @IsString() @MaxLength(100) line2?: string;
  @IsString() @IsNotEmpty() @MaxLength(100) city!: string;
  @IsString() @Length(2, 2) state!: string;
  @IsString() @Matches(/^\d{5}(?:-\d{4})?$/) postalCode!: string;
  @IsString() @IsIn(['US', 'USA', 'United States', 'UNITED STATES']) country!: string;
}
export class CustomerPreferencesDto {
  @IsString() @IsNotEmpty() @MaxLength(1000) allergyInput!: string;
  @IsOptional() @IsString() @MaxLength(2000) specialInstructions?: string;
  @IsOptional() @IsString() @MaxLength(1000) shippingNotes?: string;
  @IsOptional() @IsString() @MaxLength(1000) holidayRequest?: string;
}
export class CheckoutQuoteDto {
  @IsOptional() @IsUUID() orderId?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => CartLineDto)
  lines!: CartLineDto[];
  @ValidateNested() @Type(() => AddressDto) address!: AddressDto;
  @IsInt() @Min(0) @Max(1_000_000) discountCents = 0;
  @IsInt() @Min(0) @Max(1_000_000) tipCents = 0;
  @ValidateNested() @Type(() => CustomerPreferencesDto) customerPreferences!: CustomerPreferencesDto;
  @IsOptional() @IsIn(['STANDARD', 'CATERING']) orderType: 'STANDARD' | 'CATERING' = 'STANDARD';
  @IsOptional() @IsIn(['CARD', 'APPLE_PAY', 'GOOGLE_PAY', 'PAYPAL', 'ZELLE', 'CASH_APP']) paymentMethod?:
    'CARD' | 'APPLE_PAY' | 'GOOGLE_PAY' | 'PAYPAL' | 'ZELLE' | 'CASH_APP';
}

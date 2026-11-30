import { IsEmail, IsString, Matches, MaxLength } from 'class-validator';
export class GuestLookupDto {
  @IsString() @MaxLength(40) orderNumber!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @Matches(/^\d{5}(?:-\d{4})?$/) postalCode!: string;
}

import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  Max,
} from 'class-validator';
export class OwnerFeedbackDto {
  @IsString() @MaxLength(100) reviewerName!: string;
  @IsOptional() @IsString() @MaxLength(30) reviewRelease = 'v1.7.1';
  @IsInt() @Min(1) @Max(5) overallRating!: number;
  @IsArray()
  @ArrayMaxSize(10)
  @IsIn(
    [
      'MENU_CATALOG',
      'PRODUCT_PHOTOS',
      'CART_CHECKOUT',
      'PAYMENTS',
      'SHIPPING',
      'KITCHEN_TICKETS',
      'KITCHEN_DASHBOARD',
      'VISUAL_DESIGN',
      'MOBILE_EXPERIENCE',
      'OTHER',
    ],
    { each: true },
  )
  reviewAreas!: string[];
  @IsOptional() @IsString() @MaxLength(4000) whatWorks?: string;
  @IsOptional() @IsString() @MaxLength(4000) changesRequested?: string;
  @IsOptional() @IsString() @MaxLength(4000) additionsRequested?: string;
  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'LAUNCH_BLOCKER']) priority!: 'LOW' | 'MEDIUM' | 'HIGH' | 'LAUNCH_BLOCKER';
  @IsIn(['READY', 'READY_WITH_MINOR_CHANGES', 'REVIEW_AGAIN', 'NOT_READY']) launchRecommendation!:
    'READY' | 'READY_WITH_MINOR_CHANGES' | 'REVIEW_AGAIN' | 'NOT_READY';
  @IsOptional() @IsUrl({ require_tld: false }) @MaxLength(500) pageUrl?: string;
}
export class OwnerFeedbackStatusDto {
  @IsIn(['REVIEWED', 'PLANNED', 'COMPLETED', 'DECLINED']) workflowStatus!:
    'REVIEWED' | 'PLANNED' | 'COMPLETED' | 'DECLINED';
  @IsOptional() @IsString() @MaxLength(4000) staffNotes?: string;
}

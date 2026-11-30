export type TrayTier = 'MIXED_MEAT' | 'SEAFOOD';
export type TraySize = 'FULL' | 'HALF';
export type ProteinCode =
  'CHICKEN' | 'GOAT' | 'BEEF' | 'MIXED_MEATS' | 'FISH' | 'SMOKED_FISH' | 'SHRIMP' | 'CRAB';
export type OrderType = 'STANDARD' | 'CATERING';
export type ManualPaymentMethod = 'ZELLE' | 'CASH_APP';
export interface CartLineInput {
  productSlug: string;
  tier: TrayTier;
  traySize: TraySize;
  quantity: number;
  selectedProteins: ProteinCode[];
}
export interface DestinationAddress {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}
export interface CustomerPreferences {
  allergyInput: string;
  specialInstructions?: string;
  shippingNotes?: string;
  holidayRequest?: string;
}
export interface RuleError {
  code: string;
  message: string;
  field?: string;
}
export interface QuoteBreakdown {
  merchandiseCents: number;
  discountCents: number;
  merchandiseAfterDiscountsCents: number;
  shippingCents: number;
  taxCents: number;
  tipCents: number;
  qualifyingTotalCents: number;
  amountRemainingCents: number;
}

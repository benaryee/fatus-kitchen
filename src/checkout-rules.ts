export const GLOBAL_MINIMUM_CENTS = 16_000;
export const TUESDAY_UPS_FLAT_RATE_CENTS = 5_000;
export type TrayTier = 'MIXED_MEAT' | 'SEAFOOD';
export type TraySize = 'FULL' | 'HALF';
export type OrderType = 'STANDARD' | 'CATERING';
export type ProteinCode =
  'CHICKEN' | 'GOAT' | 'BEEF' | 'MIXED_MEATS' | 'FISH' | 'SMOKED_FISH' | 'SHRIMP' | 'CRAB';

const ALLOWED_PROTEINS: Record<TrayTier, ReadonlySet<ProteinCode>> = {
  MIXED_MEAT: new Set(['CHICKEN', 'GOAT', 'BEEF', 'MIXED_MEATS']),
  SEAFOOD: new Set(['FISH', 'SMOKED_FISH', 'SHRIMP', 'CRAB']),
};
const EXPECTED_PRICES: Record<`${TrayTier}_${TraySize}`, number> = {
  MIXED_MEAT_FULL: 23_000,
  MIXED_MEAT_HALF: 12_000,
  SEAFOOD_FULL: 28_000,
  SEAFOOD_HALF: 15_000,
};

export interface CartLine {
  productSlug: string;
  tier: TrayTier;
  traySize: TraySize;
  quantity: number;
  unitPriceCents: number;
  selectedProteins: ProteinCode[];
  potatoGreensAvailabilityApproved?: boolean;
}
export interface CheckoutAmounts {
  merchandiseAfterDiscountsCents: number;
  shippingCents: number;
  taxCents: number;
  tipCents: number;
  giftCardPurchaseCents?: number;
  giftCardRedemptionCents?: number;
  approvedShippingOverride?: boolean;
}
export interface CustomerInputs {
  allergyInput: string;
  specialInstructions?: string;
  shippingNotes?: string;
  holidayRequest?: string;
}
export interface ValidationResult {
  ok: boolean;
  qualifyingTotalCents: number;
  amountRemainingCents: number;
  errors: Array<{ code: string; message: string }>;
}

export function calculateQualifyingTotal(amounts: CheckoutAmounts): number {
  return Math.max(
    0,
    amounts.merchandiseAfterDiscountsCents +
      amounts.shippingCents +
      amounts.taxCents +
      amounts.tipCents +
      (amounts.giftCardPurchaseCents ?? 0),
  );
}

export function validateCheckout(
  lines: CartLine[],
  amounts: CheckoutAmounts,
  inputs: CustomerInputs,
): ValidationResult {
  const errors: ValidationResult['errors'] = [];
  const qualifyingTotalCents = calculateQualifyingTotal(amounts);
  const amountRemainingCents = Math.max(0, GLOBAL_MINIMUM_CENTS - qualifyingTotalCents);
  if (qualifyingTotalCents < GLOBAL_MINIMUM_CENTS)
    errors.push({
      code: 'GLOBAL_MINIMUM_NOT_MET',
      message: `Add $${(amountRemainingCents / 100).toFixed(2)} to reach the $160.00 minimum. Tax, shipping, and tip count toward the minimum.`,
    });
  if (!amounts.approvedShippingOverride && amounts.shippingCents !== TUESDAY_UPS_FLAT_RATE_CENTS)
    errors.push({
      code: 'INVALID_SHIPPING_RATE',
      message: 'Current frozen UPS shipping is $50.00 per order.',
    });
  const halfTrayUnits = lines
    .filter((line) => line.traySize === 'HALF')
    .reduce((sum, line) => sum + line.quantity, 0);
  if (halfTrayUnits === 1)
    errors.push({
      code: 'HALF_TRAY_MINIMUM_NOT_MET',
      message: 'Half-tray orders require at least two half-tray items.',
    });
  if (lines.some((line) => line.productSlug === 'potato-greens' && !line.potatoGreensAvailabilityApproved))
    errors.push({
      code: 'POTATO_GREENS_APPROVAL_REQUIRED',
      message: "Contact Fatu's Kitchen to confirm Potato Greens availability before ordering or paying.",
    });
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1)
      errors.push({ code: 'INVALID_QUANTITY', message: `Invalid quantity for ${line.productSlug}.` });
    if (line.unitPriceCents !== EXPECTED_PRICES[`${line.tier}_${line.traySize}`])
      errors.push({
        code: 'CATALOG_PRICE_MISMATCH',
        message: `Current price does not match ${line.tier} ${line.traySize}.`,
      });
    if (line.selectedProteins.length === 0)
      errors.push({
        code: 'PROTEIN_SELECTION_REQUIRED',
        message: `Select at least one protein for ${line.productSlug}.`,
      });
    for (const protein of line.selectedProteins)
      if (!ALLOWED_PROTEINS[line.tier].has(protein))
        errors.push({
          code: 'PROTEIN_TIER_MISMATCH',
          message: `${protein} is not allowed for the ${line.tier} tier.`,
        });
  }
  const allergyInput = inputs.allergyInput.trim();
  if (!allergyInput)
    errors.push({ code: 'ALLERGY_INPUT_REQUIRED', message: 'Enter allergy information or type NONE.' });
  if (allergyInput.length > 1000)
    errors.push({
      code: 'ALLERGY_INPUT_TOO_LONG',
      message: 'Allergy information must be 1,000 characters or fewer.',
    });
  if ((inputs.specialInstructions?.length ?? 0) > 2000)
    errors.push({
      code: 'SPECIAL_INSTRUCTIONS_TOO_LONG',
      message: 'Special instructions must be 2,000 characters or fewer.',
    });
  if ((inputs.shippingNotes?.length ?? 0) > 1000)
    errors.push({
      code: 'SHIPPING_NOTES_TOO_LONG',
      message: 'Shipping notes must be 1,000 characters or fewer.',
    });
  if ((inputs.holidayRequest?.length ?? 0) > 1000)
    errors.push({
      code: 'HOLIDAY_REQUEST_TOO_LONG',
      message: 'Holiday request must be 1,000 characters or fewer.',
    });
  return { ok: errors.length === 0, qualifyingTotalCents, amountRemainingCents, errors };
}

export function calculateAmountDueCents(orderType: OrderType, qualifyingOrderTotalCents: number): number {
  if (qualifyingOrderTotalCents < GLOBAL_MINIMUM_CENTS)
    throw new Error('Order total must qualify at $160.00 before calculating payment due.');
  return orderType === 'CATERING' ? Math.ceil(qualifyingOrderTotalCents / 2) : qualifyingOrderTotalCents;
}
export function expectedManualPaymentAmountCents(orderType: OrderType, orderTotalCents: number): number {
  return calculateAmountDueCents(orderType, orderTotalCents);
}

import type {
  CartLineInput,
  DestinationAddress,
  ProteinCode,
  QuoteBreakdown,
  RuleError,
  TraySize,
  TrayTier,
} from './types.ts';
export const GLOBAL_MINIMUM_CENTS = 16_000;
export const TUESDAY_UPS_FLAT_RATE_CENTS = 5_000;
export const MANUAL_PAYMENT_EXPIRATION_MINUTES = 240;
export const LOCKED_PRICES_CENTS: Record<`${TrayTier}_${TraySize}`, number> = {
  MIXED_MEAT_FULL: 23_000,
  MIXED_MEAT_HALF: 12_000,
  SEAFOOD_FULL: 28_000,
  SEAFOOD_HALF: 15_000,
};
export const PROTEINS_BY_TIER: Record<TrayTier, readonly ProteinCode[]> = {
  MIXED_MEAT: ['CHICKEN', 'GOAT', 'BEEF', 'MIXED_MEATS'],
  SEAFOOD: ['FISH', 'SMOKED_FISH', 'SHRIMP', 'CRAB'],
};
const CONTIGUOUS_STATES = new Set([
  'AL',
  'AZ',
  'AR',
  'CA',
  'CO',
  'CT',
  'DE',
  'FL',
  'GA',
  'ID',
  'IL',
  'IN',
  'IA',
  'KS',
  'KY',
  'LA',
  'ME',
  'MD',
  'MA',
  'MI',
  'MN',
  'MS',
  'MO',
  'MT',
  'NE',
  'NV',
  'NH',
  'NJ',
  'NM',
  'NY',
  'NC',
  'ND',
  'OH',
  'OK',
  'OR',
  'PA',
  'RI',
  'SC',
  'SD',
  'TN',
  'TX',
  'UT',
  'VT',
  'VA',
  'WA',
  'WV',
  'WI',
  'WY',
  'DC',
]);
const MILITARY_CITIES = new Set(['APO', 'FPO', 'DPO']);
const PO_BOX_PATTERN = /\b(?:P(?:OST)?\.?\s*O(?:FFICE)?\.?\s*BOX|P\.?\s*O\.?\s*B(?:OX)?|BOX\s+\d+)\b/i;
export function priceFor(tier: TrayTier, traySize: TraySize): number {
  return LOCKED_PRICES_CENTS[`${tier}_${traySize}`];
}
export function validateDestination(address: DestinationAddress): RuleError[] {
  const errors: RuleError[] = [];
  const country = address.country.trim().toUpperCase();
  const state = address.state.trim().toUpperCase();
  const city = address.city.trim().toUpperCase();
  const street = [address.line1, address.line2].filter(Boolean).join(' ');
  if (!['US', 'USA', 'UNITED STATES'].includes(country))
    errors.push({
      code: 'US_ONLY',
      field: 'country',
      message: 'Fatu’s Kitchen currently ships only within the contiguous United States.',
    });
  if (!CONTIGUOUS_STATES.has(state))
    errors.push({
      code: 'DESTINATION_EXCLUDED',
      field: 'state',
      message: 'Shipping is unavailable to Alaska, Hawaii, U.S. territories, or military destinations.',
    });
  if (MILITARY_CITIES.has(city) || ['AA', 'AE', 'AP'].includes(state))
    errors.push({
      code: 'MILITARY_ADDRESS_EXCLUDED',
      field: 'city',
      message: 'APO, FPO, and DPO addresses are not supported.',
    });
  if (PO_BOX_PATTERN.test(street))
    errors.push({
      code: 'PO_BOX_EXCLUDED',
      field: 'line1',
      message: 'UPS frozen shipments require a physical street address; PO boxes are not supported.',
    });
  if (!/^\d{5}(?:-\d{4})?$/.test(address.postalCode.trim()))
    errors.push({
      code: 'INVALID_POSTAL_CODE',
      field: 'postalCode',
      message: 'Enter a valid 5-digit or ZIP+4 postal code.',
    });
  return errors;
}
export function validateCart(lines: CartLineInput[], potatoGreensAvailable: boolean): RuleError[] {
  const errors: RuleError[] = [];
  if (lines.length === 0)
    errors.push({ code: 'EMPTY_CART', message: 'Add at least one tray before checkout.' });
  const halfUnits = lines
    .filter((line) => line.traySize === 'HALF')
    .reduce((sum, line) => sum + line.quantity, 0);
  if (halfUnits > 0 && halfUnits < 2)
    errors.push({
      code: 'HALF_TRAY_MINIMUM_NOT_MET',
      message: 'Half-tray orders require at least two half-tray items. Two of the same dish are allowed.',
    });
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20)
      errors.push({
        code: 'INVALID_QUANTITY',
        field: 'quantity',
        message: `Quantity for ${line.productSlug} must be between 1 and 20.`,
      });
    if (line.selectedProteins.length === 0)
      errors.push({
        code: 'PROTEIN_SELECTION_REQUIRED',
        message: `Choose a protein for ${line.productSlug}.`,
      });
    for (const protein of line.selectedProteins)
      if (!PROTEINS_BY_TIER[line.tier].includes(protein))
        errors.push({
          code: 'PROTEIN_TIER_MISMATCH',
          message: `${protein} is not available for the ${line.tier} tier.`,
        });
    if (line.productSlug === 'potato-greens' && !potatoGreensAvailable)
      errors.push({
        code: 'POTATO_GREENS_UNAVAILABLE',
        message: 'Contact Fatu’s Kitchen to confirm Potato Greens availability before ordering or paying.',
      });
  }
  return errors;
}
export function merchandiseTotalCents(lines: CartLineInput[]): number {
  return lines.reduce((sum, line) => sum + priceFor(line.tier, line.traySize) * line.quantity, 0);
}
export function calculateQuote(
  lines: CartLineInput[],
  discountCents: number,
  taxCents: number,
  tipCents: number,
): QuoteBreakdown {
  const merchandiseCents = merchandiseTotalCents(lines);
  const safeDiscount = Math.max(0, Math.min(discountCents, merchandiseCents));
  const merchandiseAfterDiscountsCents = merchandiseCents - safeDiscount;
  const shippingCents = TUESDAY_UPS_FLAT_RATE_CENTS;
  const qualifyingTotalCents =
    merchandiseAfterDiscountsCents + shippingCents + Math.max(0, taxCents) + Math.max(0, tipCents);
  return {
    merchandiseCents,
    discountCents: safeDiscount,
    merchandiseAfterDiscountsCents,
    shippingCents,
    taxCents: Math.max(0, taxCents),
    tipCents: Math.max(0, tipCents),
    qualifyingTotalCents,
    amountRemainingCents: Math.max(0, GLOBAL_MINIMUM_CENTS - qualifyingTotalCents),
  };
}
export function minimumRuleError(quote: QuoteBreakdown): RuleError[] {
  return quote.qualifyingTotalCents >= GLOBAL_MINIMUM_CENTS
    ? []
    : [
        {
          code: 'GLOBAL_MINIMUM_NOT_MET',
          message: `Add $${(quote.amountRemainingCents / 100).toFixed(2)} to reach the $160.00 minimum. Merchandise after discounts, destination tax, $50 shipping, and tip count toward the minimum.`,
        },
      ];
}

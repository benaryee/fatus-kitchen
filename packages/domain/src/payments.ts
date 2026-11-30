import type { OrderType } from './types.ts';

export type PaymentVerificationState = 'PENDING' | 'UNDERPAID' | 'VERIFIED' | 'FAILED' | 'REFUNDED';
export type ManualReconciliationDecision =
  'UNDERPAID_HOLD' | 'VERIFIED_EXACT' | 'VERIFIED_OVERPAYMENT_REFUND' | 'VERIFIED_OVERPAYMENT_CREDIT';

export type CheckoutPaymentPlan = 'FULL_UPFRONT' | 'CATERING_50_50';

export function requiredPaymentCents(
  orderType: OrderType,
  qualifyingTotalCents: number,
  paymentPlan?: CheckoutPaymentPlan,
): number {
  if (!Number.isInteger(qualifyingTotalCents) || qualifyingTotalCents < 16_000)
    throw new Error('A qualifying order total of at least $160.00 is required.');
  return orderType === 'CATERING' && paymentPlan !== 'FULL_UPFRONT'
    ? Math.ceil(qualifyingTotalCents / 2)
    : qualifyingTotalCents;
}

export function reconcileManualAmount(
  amountDueCents: number,
  receivedCents: number,
  overpaymentDisposition?: 'REFUND' | 'CREDIT',
): ManualReconciliationDecision {
  if (
    !Number.isInteger(amountDueCents) ||
    amountDueCents <= 0 ||
    !Number.isInteger(receivedCents) ||
    receivedCents < 0
  )
    throw new Error('Payment amounts must be non-negative integer cents.');
  if (receivedCents < amountDueCents) return 'UNDERPAID_HOLD';
  if (receivedCents === amountDueCents) return 'VERIFIED_EXACT';
  if (overpaymentDisposition === 'REFUND') return 'VERIFIED_OVERPAYMENT_REFUND';
  if (overpaymentDisposition === 'CREDIT') return 'VERIFIED_OVERPAYMENT_CREDIT';
  throw new Error('Overpayment requires an explicit REFUND or CREDIT disposition before promotion.');
}

export function mayReserveAndQueue(state: PaymentVerificationState): boolean {
  return state === 'VERIFIED';
}

export function decimalUsdToCents(value: string): number {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) throw new Error('Invalid USD amount.');
  const [whole, fraction = ''] = value.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) throw new Error('USD amount exceeds safe range.');
  return cents;
}

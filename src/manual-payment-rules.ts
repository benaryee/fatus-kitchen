export type ManualPaymentMatch = 'EXACT' | 'UNDERPAYMENT' | 'OVERPAYMENT';
export function classifyManualPayment(requiredCents: number, receivedCents: number): ManualPaymentMatch {
  if (receivedCents === requiredCents) return 'EXACT';
  return receivedCents < requiredCents ? 'UNDERPAYMENT' : 'OVERPAYMENT';
}
export function paymentMismatchDisposition(requiredCents: number, receivedCents: number) {
  const classification = classifyManualPayment(requiredCents, receivedCents);
  if (classification === 'UNDERPAYMENT')
    return {
      classification,
      status: 'UNDERPAID_PENDING_RESOLUTION',
      confirmOrder: false,
      reserveCapacity: false,
      balanceCents: requiredCents - receivedCents,
    };
  if (classification === 'OVERPAYMENT')
    return {
      classification,
      status: 'PAYMENT_CONFIRMED_OVERPAYMENT_REVIEW',
      confirmOrder: true,
      reserveCapacity: true,
      excessCents: receivedCents - requiredCents,
    };
  return { classification, status: 'CONFIRMED', confirmOrder: true, reserveCapacity: true, balanceCents: 0 };
}
export function manualPaymentExpiresAt(createdAt: Date): Date {
  return new Date(createdAt.getTime() + 240 * 60_000);
}
export function claimedPaymentReviewExpiresAt(claimedAt: Date): Date {
  return new Date(claimedAt.getTime() + 1440 * 60_000);
}

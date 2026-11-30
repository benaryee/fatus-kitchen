export interface KitchenTicketInput {
  paymentStatus: 'CONFIRMED' | 'PAYMENT_CONFIRMED_OVERPAYMENT_REVIEW';
  orderNumber: string;
  customerName: string;
  shipDate: string;
  items: Array<{
    dishName: string;
    tier: string;
    traySize: string;
    quantity: number;
    selectedProteins: string[];
    allergens: string[];
  }>;
  allergyInput: string;
  specialInstructions?: string;
  shippingNotes?: string;
  holidayRequest?: string;
  productionBatchLots?: string[];
}
export interface KitchenTicketPayload extends KitchenTicketInput {
  allergyBanner: string;
  customerInstructionsBlock: string;
  customerCommentReviewRequired: boolean;
}
export function buildKitchenTicket(input: KitchenTicketInput): KitchenTicketPayload {
  const kitchenComment = input.specialInstructions?.trim();
  const instructions =
    [
      kitchenComment &&
        `MADE TO YOUR SATISFACTION — CUSTOMER KITCHEN COMMENTS\nKITCHEN REVIEW REQUIRED\n${kitchenComment}`,
      input.shippingNotes?.trim() && `SHIPPING: ${input.shippingNotes.trim()}`,
      input.holidayRequest?.trim() && `HOLIDAY REQUEST (NOT GUARANTEED): ${input.holidayRequest.trim()}`,
    ]
      .filter(Boolean)
      .join('\n\n') ||
    'MADE TO YOUR SATISFACTION — CUSTOMER KITCHEN COMMENTS\nNo optional kitchen comments provided.';
  return {
    ...input,
    allergyBanner: `!!! ALLERGY ALERT — REQUIRED FIELD !!! ${input.allergyInput.trim() || 'NONE DECLARED'}`,
    customerInstructionsBlock: instructions,
    customerCommentReviewRequired: Boolean(kitchenComment),
  };
}

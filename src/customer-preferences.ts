import type { CustomerInputs } from './checkout-rules.ts';

export interface OrderCustomerInputsRecord {
  orderId: string;
  allergyInput: string;
  specialInstructions: string | null;
  shippingNotes: string | null;
  holidayRequest: string | null;
  kitchenReviewStatus: 'PENDING_REVIEW' | 'NOT_REQUIRED';
}

export interface KitchenQueueCustomerPreferences {
  allergyInput: string;
  specialInstructions: string | null;
  shippingNotes: string | null;
  holidayRequest: string | null;
  allergyPriority: 'CRITICAL';
  commentReviewRequired: boolean;
}

function optionalText(value?: string): string | null {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

export function buildOrderCustomerInputsRecord(
  orderId: string,
  inputs: CustomerInputs,
): OrderCustomerInputsRecord {
  const specialInstructions = optionalText(inputs.specialInstructions);
  return {
    orderId,
    allergyInput: inputs.allergyInput.trim(),
    specialInstructions,
    shippingNotes: optionalText(inputs.shippingNotes),
    holidayRequest: optionalText(inputs.holidayRequest),
    kitchenReviewStatus: specialInstructions ? 'PENDING_REVIEW' : 'NOT_REQUIRED',
  };
}

export function buildKitchenQueueCustomerPreferences(
  inputs: CustomerInputs,
): KitchenQueueCustomerPreferences {
  const record = buildOrderCustomerInputsRecord('QUEUE_PAYLOAD', inputs);
  return {
    allergyInput: record.allergyInput,
    specialInstructions: record.specialInstructions,
    shippingNotes: record.shippingNotes,
    holidayRequest: record.holidayRequest,
    allergyPriority: 'CRITICAL',
    commentReviewRequired: record.kitchenReviewStatus === 'PENDING_REVIEW',
  };
}

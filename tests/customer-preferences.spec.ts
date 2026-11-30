import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildKitchenQueueCustomerPreferences,
  buildOrderCustomerInputsRecord,
} from '../src/customer-preferences.ts';
import { buildKitchenTicket } from '../src/kitchen-ticket.ts';

test('stores customer preparation comments separately from required allergies', () => {
  const record = buildOrderCustomerInputsRecord('order-1', {
    allergyInput: ' Shellfish ',
    specialInstructions: ' Medium heat; light seasoning. ',
    shippingNotes: ' Keep upright ',
  });
  assert.equal(record.allergyInput, 'Shellfish');
  assert.equal(record.specialInstructions, 'Medium heat; light seasoning.');
  assert.equal(record.kitchenReviewStatus, 'PENDING_REVIEW');
});

test('passes comments and allergies to the kitchen queue without merging them', () => {
  const payload = buildKitchenQueueCustomerPreferences({
    allergyInput: 'Peanut',
    specialInstructions: 'Liberian Hot; sauce separate',
  });
  assert.equal(payload.allergyInput, 'Peanut');
  assert.equal(payload.specialInstructions, 'Liberian Hot; sauce separate');
  assert.equal(payload.allergyPriority, 'CRITICAL');
  assert.equal(payload.commentReviewRequired, true);
});

test('formats Made to Your Satisfaction comments after the allergy alert', () => {
  const ticket = buildKitchenTicket({
    paymentStatus: 'CONFIRMED',
    orderNumber: 'FK-100',
    customerName: 'Test',
    shipDate: '2026-12-01',
    items: [],
    allergyInput: 'Shellfish',
    specialInstructions: 'Medium heat; light seasoning',
  });
  assert.match(ticket.allergyBanner, /ALLERGY ALERT/);
  assert.match(ticket.customerInstructionsBlock, /MADE TO YOUR SATISFACTION/);
  assert.match(ticket.customerInstructionsBlock, /KITCHEN REVIEW REQUIRED/);
  assert.equal(ticket.customerCommentReviewRequired, true);
});

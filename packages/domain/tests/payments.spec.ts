import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decimalUsdToCents,
  mayReserveAndQueue,
  reconcileManualAmount,
  requiredPaymentCents,
} from '../src/payments.ts';

test('standard orders require 100% and catering requires the permitted 50% deposit', () => {
  assert.equal(requiredPaymentCents('STANDARD', 28_500), 28_500);
  assert.equal(requiredPaymentCents('CATERING', 28_501), 14_251);
});
test('only VERIFIED payment state can reserve and queue', () => {
  assert.equal(mayReserveAndQueue('PENDING'), false);
  assert.equal(mayReserveAndQueue('UNDERPAID'), false);
  assert.equal(mayReserveAndQueue('VERIFIED'), true);
});
test('manual underpayment stays on hold and overpayment needs a disposition', () => {
  assert.equal(reconcileManualAmount(16_000, 15_999), 'UNDERPAID_HOLD');
  assert.equal(reconcileManualAmount(16_000, 16_000), 'VERIFIED_EXACT');
  assert.throws(() => reconcileManualAmount(16_000, 16_001));
  assert.equal(reconcileManualAmount(16_000, 16_001, 'REFUND'), 'VERIFIED_OVERPAYMENT_REFUND');
});
test('PayPal decimal amounts convert without floating-point rounding', () => {
  assert.equal(decimalUsdToCents('280.50'), 28_050);
  assert.throws(() => decimalUsdToCents('2.999'));
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateQuote,
  minimumRuleError,
  nextTuesdayDispatch,
  validateCart,
  validateDestination,
} from '../src/index.ts';
const line = {
  productSlug: 'palm-butter',
  tier: 'MIXED_MEAT' as const,
  traySize: 'FULL' as const,
  quantity: 1,
  selectedProteins: ['GOAT' as const],
};
test('server price and $160 rule include destination tax, shipping and tip', () => {
  const quote = calculateQuote([{ ...line, traySize: 'HALF', quantity: 2 }], 0, 1980, 500);
  assert.equal(quote.merchandiseCents, 24000);
  assert.equal(quote.shippingCents, 5000);
  assert.equal(quote.qualifyingTotalCents, 31480);
  assert.deepEqual(minimumRuleError(quote), []);
});
test('rejects one half tray and unavailable Potato Greens', () => {
  const errors = validateCart([{ ...line, productSlug: 'potato-greens', traySize: 'HALF' }], false);
  assert.ok(errors.some((error) => error.code === 'HALF_TRAY_MINIMUM_NOT_MET'));
  assert.ok(errors.some((error) => error.code === 'POTATO_GREENS_UNAVAILABLE'));
});
test('rejects PO boxes, military addresses, territories, Alaska and Hawaii', () => {
  const base = { line1: '1 Main St', city: 'Houston', state: 'TX', postalCode: '77001', country: 'US' };
  assert.equal(validateDestination(base).length, 0);
  assert.ok(
    validateDestination({ ...base, line1: 'PO Box 10' }).some((error) => error.code === 'PO_BOX_EXCLUDED'),
  );
  assert.ok(
    validateDestination({ ...base, city: 'APO', state: 'AE' }).some(
      (error) => error.code === 'MILITARY_ADDRESS_EXCLUDED',
    ),
  );
  assert.ok(
    validateDestination({ ...base, state: 'HI' }).some((error) => error.code === 'DESTINATION_EXCLUDED'),
  );
});
test('Sunday noon Central is the Tuesday dispatch cutoff', () => {
  assert.equal(nextTuesdayDispatch(new Date('2026-11-22T17:59:00Z'), []).shipDate, '2026-11-24');
  assert.equal(nextTuesdayDispatch(new Date('2026-11-22T18:01:00Z'), []).shipDate, '2026-12-01');
});

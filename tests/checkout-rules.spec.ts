import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateAmountDueCents,
  calculateQualifyingTotal,
  validateCheckout,
} from '../src/checkout-rules.ts';
import { selectTuesdayShipDate } from '../src/shipping-rules.ts';
import { paymentMismatchDisposition } from '../src/manual-payment-rules.ts';
import { buildKitchenTicket } from '../src/kitchen-ticket.ts';
const inputs = { allergyInput: 'NONE', specialInstructions: 'Call before shipping' };
const mixedFull = {
  productSlug: 'palm-butter',
  tier: 'MIXED_MEAT' as const,
  traySize: 'FULL' as const,
  quantity: 1,
  unitPriceCents: 23000,
  selectedProteins: ['GOAT' as const],
};
describe('Fatu Kitchen v1.3 rules', () => {
  it('blocks totals below $160 and counts $50 shipping', () => {
    assert.equal(
      calculateQualifyingTotal({
        merchandiseAfterDiscountsCents: 11000,
        shippingCents: 5000,
        taxCents: 0,
        tipCents: 0,
      }),
      16000,
    );
    assert.equal(
      validateCheckout(
        [],
        { merchandiseAfterDiscountsCents: 10000, shippingCents: 5000, taxCents: 0, tipCents: 0 },
        inputs,
      ).ok,
      false,
    );
  });
  it('enforces tier prices and protein compatibility', () => {
    assert.equal(
      validateCheckout(
        [mixedFull],
        { merchandiseAfterDiscountsCents: 23000, shippingCents: 5000, taxCents: 0, tipCents: 0 },
        inputs,
      ).ok,
      true,
    );
    const result = validateCheckout(
      [{ ...mixedFull, selectedProteins: ['CRAB'] }],
      { merchandiseAfterDiscountsCents: 23000, shippingCents: 5000, taxCents: 0, tipCents: 0 },
      inputs,
    );
    assert.ok(result.errors.some((e) => e.code === 'PROTEIN_TIER_MISMATCH'));
  });
  it('blocks one half tray and permits two same-dish units', () => {
    const one = { ...mixedFull, traySize: 'HALF' as const, unitPriceCents: 12000 };
    assert.ok(
      validateCheckout(
        [one],
        { merchandiseAfterDiscountsCents: 12000, shippingCents: 5000, taxCents: 0, tipCents: 0 },
        inputs,
      ).errors.some((e) => e.code === 'HALF_TRAY_MINIMUM_NOT_MET'),
    );
    assert.equal(
      validateCheckout(
        [{ ...one, quantity: 2 }],
        { merchandiseAfterDiscountsCents: 24000, shippingCents: 5000, taxCents: 0, tipCents: 0 },
        inputs,
      ).ok,
      true,
    );
  });
  it('blocks Potato Greens without approval and requires allergy input', () => {
    const potato = { ...mixedFull, productSlug: 'potato-greens' };
    assert.ok(
      validateCheckout(
        [potato],
        { merchandiseAfterDiscountsCents: 23000, shippingCents: 5000, taxCents: 0, tipCents: 0 },
        inputs,
      ).errors.some((e) => e.code === 'POTATO_GREENS_APPROVAL_REQUIRED'),
    );
    assert.ok(
      validateCheckout(
        [mixedFull],
        { merchandiseAfterDiscountsCents: 23000, shippingCents: 5000, taxCents: 0, tipCents: 0 },
        { allergyInput: ' ' },
      ).errors.some((e) => e.code === 'ALLERGY_INPUT_REQUIRED'),
    );
  });
  it('calculates standard and catering amounts', () => {
    assert.equal(calculateAmountDueCents('STANDARD', 20000), 20000);
    assert.equal(calculateAmountDueCents('CATERING', 20001), 10001);
  });
  it('selects Tuesday using Sunday noon Central cutoff and skips blackouts', () => {
    assert.equal(
      selectTuesdayShipDate({
        orderDateLocal: '2026-11-22',
        orderTimeLocal: '11:59',
        holidayBlackoutDates: [],
      }).shipDate,
      '2026-11-24',
    );
    assert.equal(
      selectTuesdayShipDate({
        orderDateLocal: '2026-11-22',
        orderTimeLocal: '12:01',
        holidayBlackoutDates: [],
      }).shipDate,
      '2026-12-01',
    );
    assert.equal(
      selectTuesdayShipDate({
        orderDateLocal: '2026-11-22',
        orderTimeLocal: '11:00',
        holidayBlackoutDates: ['2026-11-24'],
      }).shipDate,
      '2026-12-01',
    );
  });
  it('classifies manual payment mismatches', () => {
    assert.equal(paymentMismatchDisposition(20000, 19000).status, 'UNDERPAID_PENDING_RESOLUTION');
    assert.equal(paymentMismatchDisposition(20000, 21000).status, 'PAYMENT_CONFIRMED_OVERPAYMENT_REVIEW');
  });
  it('prints allergy and customer instructions on kitchen tickets', () => {
    const ticket = buildKitchenTicket({
      paymentStatus: 'CONFIRMED',
      orderNumber: 'FK-1',
      customerName: 'Test',
      shipDate: '2026-12-01',
      items: [],
      allergyInput: 'Shellfish',
      specialInstructions: 'No pepper',
      shippingNotes: 'Leave upright',
    });
    assert.match(ticket.allergyBanner, /ALLERGY ALERT/);
    assert.match(ticket.customerInstructionsBlock, /No pepper/);
    assert.match(ticket.customerInstructionsBlock, /Leave upright/);
  });
});

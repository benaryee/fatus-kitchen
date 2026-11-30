'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  merchandiseTotalCents,
  TUESDAY_UPS_FLAT_RATE_CENTS,
  validateCart,
  validateDestination,
} from '@fatu/domain';
import { useCart } from './CartProvider';
import { MinimumProgress } from './MinimumProgress';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';
const STATES = [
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
];
const money = (cents: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);

function messages(data: any): Array<{ message: string }> {
  if (Array.isArray(data?.message?.errors)) return data.message.errors;
  if (Array.isArray(data?.message)) return data.message.map((message: string) => ({ message }));
  if (Array.isArray(data?.errors)) return data.errors;
  return [{ message: typeof data?.message === 'string' ? data.message : 'Checkout could not be completed.' }];
}

export function CheckoutForm() {
  const cardGatewaysEnabled = process.env.NEXT_PUBLIC_CARD_GATEWAYS_ENABLED === 'true';
  const previewDemoEnabled = process.env.NEXT_PUBLIC_PREVIEW_DEMO_PAYMENT_ENABLED === 'true';
  const { lines, removeLine, clear } = useCart();
  const [tip, setTip] = useState('0');
  const [orderType, setOrderType] = useState<'STANDARD' | 'CATERING'>('STANDARD');
  const [paymentPlan, setPaymentPlan] = useState<'FULL_UPFRONT' | 'CATERING_50_50'>('FULL_UPFRONT');
  const [paymentMethod, setPaymentMethod] = useState<'ZELLE' | 'CASH_APP' | 'CARD'>('ZELLE');
  const [result, setResult] = useState<any>(null);
  const [reorderNotice, setReorderNotice] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const merchandise = useMemo(() => merchandiseTotalCents(lines), [lines]);
  const tipCents = Math.max(0, Math.round(Number(tip || 0) * 100));
  const qualifyingEstimate = merchandise + TUESDAY_UPS_FLAT_RATE_CENTS + tipCents;
  const halfTrayCount = lines
    .filter((line) => line.traySize === 'HALF')
    .reduce((sum, line) => sum + line.quantity, 0);

  useEffect(() => {
    const saved = sessionStorage.getItem('fatu-reorder-notice');
    if (saved) {
      try {
        setReorderNotice(JSON.parse(saved));
      } finally {
        sessionStorage.removeItem('fatu-reorder-notice');
      }
    }
  }, []);
  useEffect(() => {
    if (orderType === 'STANDARD') setPaymentPlan('FULL_UPFRONT');
    else setPaymentPlan('CATERING_50_50');
  }, [orderType]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setResult(null);
    const form = new FormData(event.currentTarget);
    const address = {
      line1: String(form.get('line1')),
      line2: String(form.get('line2') || '') || undefined,
      city: String(form.get('city')),
      state: String(form.get('state')),
      postalCode: String(form.get('postalCode')),
      country: 'US',
    };
    const clientErrors = [
      ...validateCart(lines, process.env.NEXT_PUBLIC_POTATO_GREENS_AVAILABLE === 'true'),
      ...validateDestination(address),
    ];
    if (!String(form.get('allergyInput') || '').trim())
      clientErrors.push({
        code: 'ALLERGY_INPUT_REQUIRED',
        field: 'allergyInput',
        message: 'Enter allergy information or type NONE.',
      });
    if (clientErrors.length) {
      setResult({ errors: clientErrors });
      setBusy(false);
      return;
    }
    const payload = {
      customer: {
        firstName: form.get('firstName'),
        lastName: form.get('lastName'),
        email: form.get('email'),
        phone: form.get('phone'),
      },
      firstName: form.get('firstName'),
      lastName: form.get('lastName'),
      email: form.get('email'),
      phone: form.get('phone'),
      lines: lines.map(({ id, name, imageUrl, ...line }) => line),
      address,
      discountCents: 0,
      tipCents,
      customerPreferences: {
        allergyInput: form.get('allergyInput'),
        specialInstructions: form.get('specialInstructions') || undefined,
        shippingNotes: form.get('shippingNotes') || undefined,
        holidayRequest: form.get('holidayRequest') || undefined,
      },
      orderType,
      paymentPlan,
      paymentMethod,
    };
    const preview = process.env.NEXT_PUBLIC_APP_ENVIRONMENT === 'preview' && previewDemoEnabled;
    const endpoint = preview ? '/api/preview/orders' : '/api/orders';
    const idempotencyKey = crypto.randomUUID();
    const customerToken = localStorage.getItem('fatu-customer-token');
    try {
      const response = await fetch(`${API}${endpoint}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-idempotency-key': idempotencyKey,
          ...(customerToken ? { authorization: `Bearer ${customerToken}` } : {}),
        },
        body: JSON.stringify(preview ? { ...payload, customer: undefined, paymentPlan: undefined } : payload),
      });
      const data = await response.json();
      if (!response.ok) {
        setResult({ errors: messages(data) });
        return;
      }
      setResult(data);
      if (data.orderId && data.orderAccessToken) {
        localStorage.setItem(
          'fatu-current-order',
          JSON.stringify({
            orderId: data.orderId,
            orderNumber: data.orderNumber,
            token: data.orderAccessToken,
            email: payload.customer.email,
            postalCode: address.postalCode,
          }),
        );
      }
      clear();
    } catch {
      setResult({
        errors: [{ message: 'Unable to reach checkout. Your cart is preserved; please try again.' }],
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="checkout" onSubmit={submit}>
      {reorderNotice && (
        <div className={reorderNotice.validationErrors?.length ? 'errorBox' : 'successBox'}>
          <strong>Reordered from {reorderNotice.sourceOrderNumber}</strong>
          <p>{reorderNotice.message}</p>
          {reorderNotice.validationErrors?.map((error: any, index: number) => (
            <p key={index}>{error.message}</p>
          ))}
        </div>
      )}
      <MinimumProgress
        qualifyingCents={
          result?.qualifyingTotalCents ?? result?.quote?.qualifyingTotalCents ?? qualifyingEstimate
        }
      />
      <section>
        <h2>Contact</h2>
        <div className="formGrid">
          <label>
            First name
            <input name="firstName" autoComplete="given-name" required />
          </label>
          <label>
            Last name
            <input name="lastName" autoComplete="family-name" required />
          </label>
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Phone
            <input name="phone" type="tel" autoComplete="tel" required />
          </label>
        </div>
      </section>
      <section>
        <h2>Your order</h2>
        {lines.length === 0 ? (
          <p>Your cart is empty.</p>
        ) : (
          lines.map((line) => (
            <div className="cartLine" key={line.id}>
              <span>
                {line.name} · {line.tier.replace('_', ' ')} · {line.traySize} × {line.quantity}
              </span>
              <button type="button" onClick={() => removeLine(line.id)}>
                Remove
              </button>
            </div>
          ))
        )}
        <p className={halfTrayCount === 1 ? 'errorBox' : 'ruleNote'}>
          Half-tray units in cart: {halfTrayCount}. If any half tray is ordered, at least two half-tray units
          are required.
        </p>
      </section>
      <section>
        <h2>Order type & payment amount</h2>
        <div className="segmented">
          <button
            type="button"
            aria-pressed={orderType === 'STANDARD'}
            onClick={() => setOrderType('STANDARD')}
          >
            Standard order
          </button>
          <button
            type="button"
            aria-pressed={orderType === 'CATERING'}
            onClick={() => setOrderType('CATERING')}
          >
            Catering
          </button>
        </div>
        {orderType === 'CATERING' && (
          <fieldset>
            <legend>When placing this catering order</legend>
            <label className="choiceRow">
              <input
                type="radio"
                checked={paymentPlan === 'CATERING_50_50'}
                onChange={() => setPaymentPlan('CATERING_50_50')}
              />{' '}
              Pay the 50% deposit now; balance remains due later
            </label>
            <label className="choiceRow">
              <input
                type="radio"
                checked={paymentPlan === 'FULL_UPFRONT'}
                onChange={() => setPaymentPlan('FULL_UPFRONT')}
              />{' '}
              Pay the full amount now
            </label>
            <p className="finePrint">
              The total qualifying order must be at least $160. A 50% catering deposit may itself be below
              $160.
            </p>
          </fieldset>
        )}
      </section>
      <section>
        <h2>Shipping address</h2>
        <p>
          Frozen orders ship Tuesdays through UPS. Orders for the upcoming Tuesday close Sunday at 12:00 PM
          Central (America/Chicago).
        </p>
        <div className="formGrid">
          <label>
            Street address
            <input name="line1" autoComplete="shipping address-line1" required />
          </label>
          <label>
            Apartment or suite
            <input name="line2" autoComplete="shipping address-line2" />
          </label>
          <label>
            City
            <input name="city" autoComplete="shipping address-level2" required />
          </label>
          <label>
            State
            <select name="state" autoComplete="shipping address-level1" required>
              <option value="">Select</option>
              {STATES.map((state) => (
                <option key={state}>{state}</option>
              ))}
            </select>
          </label>
          <label>
            ZIP code
            <input
              name="postalCode"
              inputMode="numeric"
              autoComplete="shipping postal-code"
              pattern="\d{5}(-\d{4})?"
              required
            />
          </label>
        </div>
        <p className="finePrint">
          Contiguous U.S. street addresses only. No Alaska, Hawaii, territories, APO/FPO/DPO, or PO boxes.
        </p>
      </section>
      <section>
        <h2>Food safety & kitchen preferences</h2>
        <label>
          <strong>Allergy Information — Required</strong>
          <textarea
            name="allergyInput"
            maxLength={1000}
            required
            placeholder="List all allergies and sensitivities, or enter NONE."
          />
          <small>This prints first as a prominent kitchen allergy alert.</small>
        </label>
        <label>
          <strong>Made to Your Satisfaction — Kitchen Comments</strong>
          <textarea
            name="specialInstructions"
            maxLength={2000}
            placeholder="Example: Medium heat; light seasoning; keep sauce separate if possible."
          />
          <small>
            The kitchen reviews heat, seasoning, texture, sauce, and preparation preferences. Do not place
            allergy information only here.
          </small>
        </label>
        <label>
          Shipping notes
          <textarea name="shippingNotes" maxLength={1000} />
        </label>
        <label>
          Holiday request
          <textarea name="holidayRequest" maxLength={1000} />
        </label>
      </section>
      <section>
        <h2>Payment method</h2>
        <label>
          Optional tip ($)
          <input
            value={tip}
            onChange={(event) => setTip(event.target.value)}
            inputMode="decimal"
            pattern="\d*(\.\d{0,2})?"
          />
        </label>
        <div className="paymentChoices">
          <button
            type="button"
            className={paymentMethod === 'ZELLE' ? 'paymentChoice active' : 'paymentChoice'}
            onClick={() => setPaymentMethod('ZELLE')}
          >
            <strong>Zelle</strong>
            <span>+1 (346) 625-7988</span>
            <span>fatuskitchen1@gmail.com</span>
          </button>
          <button
            type="button"
            className={paymentMethod === 'CASH_APP' ? 'paymentChoice active' : 'paymentChoice'}
            onClick={() => setPaymentMethod('CASH_APP')}
          >
            <strong>Cash App</strong>
            <span>$fatuskitchen</span>
          </button>
          {cardGatewaysEnabled && (
            <button
              type="button"
              className={paymentMethod === 'CARD' ? 'paymentChoice active' : 'paymentChoice'}
              onClick={() => setPaymentMethod('CARD')}
            >
              <strong>Card / wallet</strong>
              <span>Secure gateway</span>
            </button>
          )}
        </div>
        <div className="manualInstructions">
          <strong>Before you send payment</strong>
          <ol>
            <li>Place the order to receive its order number and exact amount due.</li>
            <li>Send the exact amount to the selected verified business account.</li>
            <li>Put the order number in the Zelle/Cash App memo.</li>
            <li>Staff must verify cleared funds before inventory, capacity, or kitchen prep is reserved.</li>
          </ol>
        </div>
      </section>
      {result?.errors && (
        <div className="errorBox" role="alert">
          {result.errors.map((error: any, index: number) => (
            <p key={index}>{error.message}</p>
          ))}
        </div>
      )}
      {result?.orderNumber && !result?.demo && (
        <div className="successBox" role="status">
          <strong>Order {result.orderNumber} created — payment verification pending</strong>
          <p>
            Exact amount due now: <strong>{money(result.amountDueCents)}</strong>
          </p>
          {result.orderType === 'CATERING' && (
            <p>
              {paymentPlan === 'CATERING_50_50'
                ? `This is the 50% deposit. Remaining balance after verification: ${money(result.qualifyingTotalCents - result.amountDueCents)}.`
                : 'Full catering payment selected.'}
            </p>
          )}
          {result.manualPayment?.instructions?.map((instruction: string) => (
            <p key={instruction}>{instruction}</p>
          ))}
          <p className="ruleNote">
            Expires:{' '}
            {result.manualPayment?.expiresAt
              ? new Date(result.manualPayment.expiresAt).toLocaleString()
              : 'Review payment instructions'}
            . Do not send a different amount.
          </p>
          <a className="secondaryLink" href="/orders">
            Track payment or request cancellation
          </a>
        </div>
      )}
      {result?.demo && (
        <div className="successBox">
          <strong>Payment Confirmed — Preview Test</strong>
          <p>Order {result.orderNumber} entered the isolated demo kitchen queue. No money was charged.</p>
        </div>
      )}
      <button className="primary" disabled={busy || lines.length === 0 || halfTrayCount === 1}>
        {busy
          ? 'Processing…'
          : previewDemoEnabled
            ? 'Place isolated preview order — no charge'
            : 'Place order & show payment instructions'}
      </button>
    </form>
  );
}

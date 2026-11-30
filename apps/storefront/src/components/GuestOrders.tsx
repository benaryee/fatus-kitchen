'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { mapReorderLines, saveReorderNotice } from '@/lib/reorder-cart';
import { useCart } from './CartProvider';
const api = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';
export function GuestOrders() {
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const { replaceLines } = useCart();
  const router = useRouter();
  async function call(form: HTMLFormElement, reorder = false) {
    setBusy(true);
    const dataForm = new FormData(form);
    const payload = {
      orderNumber: dataForm.get('orderNumber'),
      email: dataForm.get('email'),
      postalCode: dataForm.get('postalCode'),
    };
    const response = await fetch(`${api}/api/orders/guest/${reorder ? 'reorder' : 'lookup'}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    setBusy(false);
    setResult(data);
    if (response.ok && reorder && data.cart?.lines) {
      replaceLines(mapReorderLines(data.cart.lines));
      saveReorderNotice(data);
      router.push('/checkout');
    }
  }
  return (
    <form
      className="checkout"
      onSubmit={(event) => {
        event.preventDefault();
        void call(event.currentTarget);
      }}
    >
      <section>
        <h2>Find a guest order</h2>
        <p>Enter the exact email, ZIP code, and order number used at checkout.</p>
        <label>
          Order number
          <input name="orderNumber" required />
        </label>
        <label>
          Email
          <input name="email" type="email" required />
        </label>
        <label>
          Shipping ZIP code
          <input name="postalCode" pattern="\d{5}(-\d{4})?" required />
        </label>
        <button className="secondary" disabled={busy}>
          {busy ? 'Checking…' : 'View previous order'}
        </button>
      </section>
      {result?.orderNumber && (
        <div className="successBox">
          <strong>{result.orderNumber}</strong>
          <p>Status: {result.status}</p>
          <p>Payment: {result.paymentConfirmed ? 'Confirmed' : 'Pending'}</p>
          <p>Kitchen queue: {result.kitchenQueuedAt ? 'Queued' : 'Not queued'}</p>
          {result.reorderEligible ? (
            <button
              className="primary reorderAction"
              type="button"
              disabled={busy}
              onClick={(event) => {
                const form = event.currentTarget.form;
                if (form?.reportValidity()) void call(form, true);
              }}
            >
              Reorder Last Order
            </button>
          ) : (
            <p className="ruleNote">Fast reorder becomes available after this order is completed.</p>
          )}
        </div>
      )}
      {result?.message && !result?.orderNumber && (
        <div className="errorBox">
          {Array.isArray(result.message) ? result.message.join(' ') : result.message}
        </div>
      )}
      {result?.statusCode && (
        <div className="errorBox">
          {result.statusCode === 409
            ? 'Only completed orders can be reordered.'
            : 'Order details did not match.'}
        </div>
      )}
    </form>
  );
}

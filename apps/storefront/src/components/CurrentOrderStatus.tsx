'use client';
import { useEffect, useState } from 'react';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';
const money = (cents: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
type StoredOrder = { orderId: string; orderNumber: string; token: string; email: string; postalCode: string };

export function CurrentOrderStatus() {
  const [stored, setStored] = useState<StoredOrder | null>(null);
  const [order, setOrder] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const raw = localStorage.getItem('fatu-current-order');
    if (raw) {
      try {
        setStored(JSON.parse(raw));
      } catch {
        localStorage.removeItem('fatu-current-order');
      }
    }
  }, []);
  async function load(target = stored) {
    if (!target) return;
    setBusy(true);
    const response = await fetch(`${API}/api/orders/${target.orderId}/status`, {
      headers: { 'x-order-access-token': target.token },
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(data.message ?? 'Unable to load order.');
      return;
    }
    setOrder(data);
    setError('');
  }
  useEffect(() => {
    if (stored) void load(stored);
  }, [stored]);
  async function balance(method: 'ZELLE' | 'CASH_APP') {
    if (!stored) return;
    setBusy(true);
    const response = await fetch(`${API}/api/orders/${stored.orderId}/manual-payment-intent`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-order-access-token': stored.token,
        'x-idempotency-key': crypto.randomUUID(),
      },
      body: JSON.stringify({ method }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(data.message ?? 'Unable to open the balance payment.');
      return;
    }
    setOrder((current: any) => ({ ...current, newManualPayment: data }));
  }
  async function cancel() {
    if (!stored) return;
    const reason = window.prompt('Reason for cancellation request (optional):') ?? '';
    setBusy(true);
    const response = await fetch(`${API}/api/orders/${stored.orderId}/cancel`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-order-access-token': stored.token,
        'x-idempotency-key': crypto.randomUUID(),
      },
      body: JSON.stringify({ reason }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(data.message ?? 'Cancellation could not be requested.');
      return;
    }
    setOrder((current: any) => ({ ...current, cancellation: data }));
  }
  if (!stored) return null;
  const unpaid = order?.installments?.find(
    (item: any) => item.status === 'UNPAID' || item.status === 'PROCESSING',
  );
  return (
    <section className="currentOrder">
      <div className="sectionHeading">
        <h2>Secure order status</h2>
        <button className="secondary" onClick={() => load()} disabled={busy}>
          Refresh
        </button>
      </div>
      <p>
        <strong>{stored.orderNumber}</strong> is stored securely on this device.
      </p>
      {error && <div className="errorBox">{error}</div>}
      {order && (
        <>
          <div className="statusGrid">
            <span>
              Order <strong>{order.status}</strong>
            </span>
            <span>
              Payment <strong>{order.paymentStatus}</strong>
            </span>
            <span>
              Balance <strong>{money(order.balanceRemainingCents)}</strong>
            </span>
            <span>
              Kitchen <strong>{order.kitchenQueuedAt ? 'Queued' : 'Not queued'}</strong>
            </span>
          </div>
          <div className="installments">
            {order.installments?.map((item: any) => (
              <div key={item.id}>
                <span>
                  {item.installment_type} #{item.sequence_number}
                </span>
                <strong>
                  {money(item.amountDueCents)} · {item.status}
                </strong>
              </div>
            ))}
          </div>
          {unpaid && order.paymentState === 'VERIFIED' && (
            <div>
              <p className="ruleNote">A catering balance is eligible for a new manual payment intent.</p>
              <div className="buttonRow">
                <button className="secondary" onClick={() => balance('ZELLE')}>
                  Pay balance by Zelle
                </button>
                <button className="secondary" onClick={() => balance('CASH_APP')}>
                  Pay balance by Cash App
                </button>
              </div>
            </div>
          )}
          {order.newManualPayment && (
            <div className="manualInstructions">
              <strong>
                {order.newManualPayment.installmentType} payment:{' '}
                {money(order.newManualPayment.amountDueCents)}
              </strong>
              {order.newManualPayment.instructions.map((line: string) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          )}
          <button
            className="dangerButton"
            onClick={cancel}
            disabled={busy || ['CANCELLED', 'COMPLETED', 'SHIPPED'].includes(order.status)}
          >
            Request cancellation / refund
          </button>
          {order.cancellation && (
            <div className="successBox">
              <strong>Cancellation status: {order.cancellation.status}</strong>
              <p>
                {order.cancellation.policy === 'STAFF_ASSISTED_FULL_REFUND'
                  ? 'Staff review is required because the request was made after 30 minutes and within 24 hours.'
                  : 'The automatic 30-minute policy was applied.'}
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}

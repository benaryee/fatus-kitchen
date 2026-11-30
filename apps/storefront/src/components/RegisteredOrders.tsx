'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { mapReorderLines, saveReorderNotice } from '@/lib/reorder-cart';
import { useCart } from './CartProvider';
const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';

export function RegisteredOrders() {
  const [history, setHistory] = useState<any>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const { replaceLines } = useCart();
  const router = useRouter();
  async function load() {
    const token = localStorage.getItem('fatu-customer-token');
    if (!token) return;
    try {
      const response = await fetch(`${API}/api/orders/history`, {
        headers: { authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error();
      setHistory(await response.json());
    } catch {
      setError('Your saved customer session has expired. Sign in again to view account history.');
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function reorder(orderId?: string) {
    const token = localStorage.getItem('fatu-customer-token');
    if (!token) return;
    setBusy(`reorder:${orderId ?? 'last'}`);
    setError('');
    const response = await fetch(
      orderId ? `${API}/api/orders/${orderId}/reorder` : `${API}/api/orders/history/reorder-last`,
      { method: 'POST', headers: { authorization: `Bearer ${token}` } },
    );
    const data = await response.json();
    setBusy('');
    if (!response.ok) {
      setError(data?.message ?? 'The completed order could not be rebuilt.');
      return;
    }
    replaceLines(mapReorderLines(data.cart.lines));
    saveReorderNotice(data);
    router.push('/checkout');
  }
  async function cancel(orderId: string) {
    const token = localStorage.getItem('fatu-customer-token');
    if (!token) return;
    const reason = window.prompt('Reason for cancellation request (optional):') ?? '';
    setBusy(`cancel:${orderId}`);
    const response = await fetch(`${API}/api/orders/${orderId}/cancel`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': crypto.randomUUID(),
      },
      body: JSON.stringify({ reason }),
    });
    const data = await response.json();
    setBusy('');
    if (!response.ok) setError(data?.message ?? 'Cancellation request failed.');
    else {
      setError(`Cancellation request accepted: ${data.status}.`);
      await load();
    }
  }
  if (!history && !error) return null;
  return (
    <section className="accountHistory">
      <h2>Customer account history</h2>
      {error && (
        <div className={error.startsWith('Cancellation request accepted') ? 'successBox' : 'errorBox'}>
          {error}
        </div>
      )}
      {history && (
        <>
          {history.lastCompletedOrder ? (
            <button className="primary reorderAction" onClick={() => reorder()} disabled={Boolean(busy)}>
              {busy === 'reorder:last' ? 'Rebuilding cart…' : 'Reorder Last Order'}
            </button>
          ) : (
            <p>No completed order is eligible for fast reorder yet.</p>
          )}
          <div className="historyList">
            {history.items.map((order: any) => (
              <div className="historyRow" key={order.orderId}>
                <span>
                  <strong>{order.orderNumber}</strong>
                  <small>
                    {new Date(order.createdAt).toLocaleDateString()} · {order.status} · {order.paymentStatus}
                  </small>
                </span>
                <span className="rowActions">
                  {order.reorderEligible && (
                    <button
                      className="linkButton"
                      onClick={() => reorder(order.orderId)}
                      disabled={Boolean(busy)}
                    >
                      Reorder
                    </button>
                  )}
                  {!['CANCELLED', 'COMPLETED', 'SHIPPED'].includes(order.status) && (
                    <button
                      className="linkButton dangerText"
                      onClick={() => cancel(order.orderId)}
                      disabled={Boolean(busy)}
                    >
                      Cancel
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

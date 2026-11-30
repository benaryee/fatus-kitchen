'use client';
import { useEffect, useState } from 'react';
const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';

export function FulfillmentAction({ token }: { token: string }) {
  const [data, setData] = useState<any>(null);
  const [tracking, setTracking] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!token) {
      setError('This fulfillment link is missing its secure token.');
      return;
    }
    void fetch(`${API}/api/fulfillment/actions/${encodeURIComponent(token)}`)
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.message ?? 'This fulfillment link is invalid.');
        setData(body);
      })
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : 'This fulfillment link is unavailable.'),
      );
  }, [token]);
  async function confirm() {
    try {
      setError('');
      const response = await fetch(`${API}/api/fulfillment/actions/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ trackingNumber: tracking.trim() || undefined }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message ?? 'The update could not be saved.');
      setDone(true);
      setData(body);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The update could not be saved.');
    }
  }
  return (
    <main className="actionPage">
      <section className="actionCard">
        <p className="eyebrow">Fatu&apos;s Kitchen owner action</p>
        <h1>{done ? 'Order status updated' : 'Confirm fulfillment milestone'}</h1>
        {error && (
          <div className="errorBox" role="alert">
            {error}
          </div>
        )}
        {data && !done && (
          <>
            <p>
              <strong>{data.orderNumber}</strong>
            </p>
            <p>
              You are confirming: <strong>{data.milestone}</strong>.
            </p>
            {data.trackingOptional && (
              <label>
                UPS tracking number (optional)
                <input
                  value={tracking}
                  onChange={(event) => setTracking(event.target.value)}
                  maxLength={120}
                />
              </label>
            )}
            <p className="finePrint">
              The customer will receive an automatic status email. Cleared payment and shipping traceability
              rules remain enforced.
            </p>
            <button className="primary" onClick={confirm}>
              Confirm and email customer
            </button>
          </>
        )}
        {done && (
          <>
            <p>
              {data.orderNumber} is now marked <strong>{data.status}</strong>.
            </p>
            {data.trackingNumber && <p>Tracking: {data.trackingNumber}</p>}
            <a className="primary" href="/kitchen">
              Return to operations dashboard
            </a>
          </>
        )}
      </section>
    </main>
  );
}

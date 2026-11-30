'use client';
import { useEffect, useState } from 'react';
const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';
const money = (value: string | number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value) / 100);

export function KitchenDashboard() {
  const [key, setKey] = useState('');
  const [staffUserId, setStaffUserId] = useState('');
  const [items, setItems] = useState<any[]>([]);
  const [manual, setManual] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [cancellations, setCancellations] = useState<any[]>([]);
  const [feedback, setFeedback] = useState<any[]>([]);
  const [traceability, setTraceability] = useState<Record<string, any>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const headers = (json = false) => ({
    'x-staff-api-key': key,
    ...(json ? { 'content-type': 'application/json' } : {}),
  });
  async function api(path: string, init?: RequestInit) {
    const response = await fetch(`${API}${path}`, init);
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(
        Array.isArray(data.message)
          ? data.message.join(' ')
          : (data.message ?? `Request failed (${response.status}).`),
      );
    return data;
  }
  async function load(currentKey = key) {
    try {
      const preview = process.env.NEXT_PUBLIC_APP_ENVIRONMENT === 'preview';
      const [queueData, manualData, batchData, cancellationData, feedbackData] = await Promise.all([
        api('/api/staff/kitchen/queue', { headers: { 'x-staff-api-key': currentKey } }),
        api('/api/staff/manual-payments', { headers: { 'x-staff-api-key': currentKey } }),
        api('/api/staff/kitchen/batches', { headers: { 'x-staff-api-key': currentKey } }),
        api('/api/staff/cancellations', { headers: { 'x-staff-api-key': currentKey } }),
        preview
          ? api('/api/preview/feedback', { headers: { 'x-staff-api-key': currentKey } })
          : Promise.resolve({ items: [] }),
      ]);
      setItems(queueData.items);
      setManual(manualData.items);
      setBatches(batchData.items);
      setCancellations(cancellationData.items);
      setFeedback(feedbackData.items);
      setError('');
      sessionStorage.setItem('fatu-staff-key', currentKey);
      sessionStorage.setItem('fatu-staff-user-id', staffUserId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Dashboard unavailable.');
    }
  }
  useEffect(() => {
    const saved = sessionStorage.getItem('fatu-staff-key');
    const user = sessionStorage.getItem('fatu-staff-user-id');
    if (user) setStaffUserId(user);
    if (saved) {
      setKey(saved);
      void load(saved);
    }
  }, []);
  async function mutate(path: string, method: string, body?: unknown, extraHeaders?: Record<string, string>) {
    try {
      setError('');
      await api(path, {
        method,
        headers: { ...headers(body !== undefined), ...extraHeaders },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      setNotice('Saved.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Update failed.');
    }
  }
  async function stage(id: string, next: string) {
    if (!next) return;
    await mutate(`/api/staff/kitchen/queue/${id}/status`, 'PATCH', {
      stage: next,
      staffUserId: staffUserId || undefined,
    });
  }
  async function milestone(orderId: string, milestone: 'RECEIVED' | 'READY' | 'SHIPPED') {
    const trackingNumber =
      milestone === 'SHIPPED'
        ? window.prompt('Optional UPS tracking number')?.trim() || undefined
        : undefined;
    await mutate(`/api/staff/fulfillment/orders/${orderId}/milestones`, 'POST', {
      milestone,
      trackingNumber,
      staffUserId: staffUserId || undefined,
      note: 'Updated from the email-first operations dashboard.',
    });
  }
  async function showTraceability(id: string) {
    try {
      const data = await api(`/api/staff/kitchen/queue/${id}/traceability`, { headers: headers() });
      setTraceability((current) => ({ ...current, [id]: data }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Traceability unavailable.');
    }
  }
  async function verify(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await mutate(`/api/staff/manual-payments/${id}/verify`, 'POST', {
      amountReceivedCents: Math.round(Number(form.get('amount')) * 100),
      providerTransactionId: form.get('transactionId'),
      overpaymentDisposition: form.get('overpaymentDisposition') || undefined,
      staffUserId: staffUserId || undefined,
      note: form.get('note') || undefined,
    });
  }
  async function createBatch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await mutate('/api/staff/kitchen/batches', 'POST', {
      lotCode: form.get('lotCode'),
      recipeName: form.get('recipeName'),
      plannedQuantity: Number(form.get('plannedQuantity')),
      unit: form.get('unit'),
      preparedByUserId: staffUserId || undefined,
    });
    event.currentTarget.reset();
  }
  async function temperature(event: React.FormEvent<HTMLFormElement>, batchId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const withinLimit = form.get('withinLimit') === 'on';
    await mutate(`/api/staff/kitchen/batches/${batchId}/temperature-logs`, 'POST', {
      eventType: form.get('eventType'),
      measuredTemperatureF: Number(form.get('temperature')),
      measuredAt: new Date(String(form.get('measuredAt'))).toISOString(),
      equipmentId: form.get('equipmentId') || undefined,
      recordedByUserId: staffUserId,
      withinLimit,
      correctiveAction: form.get('correctiveAction') || undefined,
    });
  }
  async function release(event: React.FormEvent<HTMLFormElement>, batchId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await mutate(`/api/staff/kitchen/batches/${batchId}/release`, 'PATCH', {
      preparedAt: new Date(String(form.get('preparedAt'))).toISOString(),
      freezeStartedAt: new Date(String(form.get('freezeStartedAt'))).toISOString(),
      freezeCompletedAt: new Date(String(form.get('freezeCompletedAt'))).toISOString(),
      useByDate: form.get('useByDate'),
      bestIfUsedByDate: form.get('bestIfUsedByDate') || undefined,
      releasedByUserId: staffUserId,
    });
  }
  async function allocate(event: React.FormEvent<HTMLFormElement>, batchId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await mutate(`/api/staff/kitchen/batches/${batchId}/allocations`, 'POST', {
      orderItemId: form.get('orderItemId'),
      quantityAllocated: Number(form.get('quantityAllocated')),
      packageIdentifier: form.get('packageIdentifier'),
      packedByUserId: staffUserId || undefined,
    });
  }
  async function approveCancellation(id: string) {
    await mutate(`/api/staff/cancellations/${id}/approve`, 'POST', {
      staffUserId,
      note: 'Approved in kitchen operations dashboard.',
    });
  }
  async function completeRefund(event: React.FormEvent<HTMLFormElement>, refundId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await mutate(`/api/staff/cancellations/refunds/${refundId}/complete-manual`, 'POST', {
      staffUserId,
      manualReference: form.get('manualReference'),
      note: form.get('note') || undefined,
    });
  }
  async function updateFeedback(id: string, workflowStatus: string) {
    await mutate(`/api/preview/feedback/${id}`, 'PATCH', { workflowStatus });
  }

  return (
    <div className="dashboard">
      <div className="sandboxBanner" role="status">
        <strong>Email-first fulfillment is active.</strong> New orders and customer milestones are delivered
        by email and mirrored in this dashboard. No printer setup is required.
      </div>
      <section className="staffLogin">
        <label>
          Staff access key
          <input type="password" value={key} onChange={(event) => setKey(event.target.value)} />
        </label>
        <label>
          Staff user UUID
          <input
            value={staffUserId}
            onChange={(event) => setStaffUserId(event.target.value)}
            placeholder="Required for release/refund audit"
          />
        </label>
        <button className="primary" onClick={() => load()}>
          Open operations
        </button>
      </section>
      {error && (
        <div className="errorBox" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="successBox" role="status">
          {notice}
        </div>
      )}
      {feedback.length > 0 && (
        <section>
          <h2>Owner preview feedback</h2>
          <div className="queueGrid">
            {feedback.map((review) => (
              <article
                className={review.priority === 'LAUNCH_BLOCKER' ? 'queueCard allergyCard' : 'queueCard'}
                key={review.id}
              >
                <strong>
                  {review.reviewer_name} · {review.overall_rating}/5
                </strong>
                <span className="statusPill">{review.priority}</span>
                <p>
                  <strong>Keep:</strong> {review.what_works || '—'}
                </p>
                <p>
                  <strong>Change:</strong> {review.changes_requested || '—'}
                </p>
                <p>
                  <strong>Add:</strong> {review.additions_requested || '—'}
                </p>
                <label>
                  Disposition
                  <select
                    value={review.workflow_status}
                    onChange={(event) => updateFeedback(review.id, event.target.value)}
                  >
                    <option value="NEW" disabled>
                      New
                    </option>
                    <option value="REVIEWED">Reviewed</option>
                    <option value="PLANNED">Planned</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="DECLINED">Declined</option>
                  </select>
                </label>
              </article>
            ))}
          </div>
        </section>
      )}
      <section>
        <h2>Zelle & Cash App reconciliation</h2>
        <p className="finePrint">
          Only cleared funds may be verified. No inventory, capacity, or kitchen slot is reserved while
          pending. Underpaid and expired intents remain unreserved.
        </p>
        <div className="queueGrid">
          {manual.map((payment) => (
            <form
              className={
                payment.status === 'UNDERPAID_PENDING_RESOLUTION' ? 'queueCard allergyCard' : 'queueCard'
              }
              key={payment.id}
              onSubmit={(event) => verify(event, payment.id)}
            >
              <strong>
                {payment.order_number ?? 'Unlinked'} · {payment.method}
              </strong>
              <span className="statusPill">{payment.status}</span>
              <p>
                {payment.installment_type ?? payment.intent_kind} #{payment.sequence_number ?? '—'} ·{' '}
                {money(payment.amount_due_cents)} due
              </p>
              {payment.received_amount_cents != null && (
                <p>Previously reported: {money(payment.received_amount_cents)}</p>
              )}
              <small>Expires {new Date(payment.expires_at).toLocaleString()}</small>
              {payment.actionable ? (
                <>
                  <label>
                    Cleared amount ($)
                    <input name="amount" inputMode="decimal" required />
                  </label>
                  <label>
                    Provider transaction ID
                    <input name="transactionId" required />
                  </label>
                  <label>
                    Overpayment handling
                    <select name="overpaymentDisposition">
                      <option value="">Exact / underpayment</option>
                      <option value="REFUND">Refund excess</option>
                      <option value="CREDIT">Customer credit</option>
                    </select>
                  </label>
                  <label>
                    Verification note
                    <textarea name="note" />
                  </label>
                  <button className="primary">Verify cleared funds</button>
                </>
              ) : (
                <p className="ruleNote">
                  Read-only: this intent is expired or already escalated for overpayment review.
                </p>
              )}
            </form>
          ))}
        </div>
      </section>
      <section>
        <h2>Cancellations & manual refunds</h2>
        <div className="queueGrid">
          {cancellations.map((request) => (
            <article className="queueCard" key={request.id}>
              <strong>{request.order_number}</strong>
              <span className="statusPill">{request.status}</span>
              <p>{request.policy_disposition}</p>
              {request.status === 'STAFF_REVIEW_REQUIRED' && (
                <button
                  className="secondary"
                  onClick={() => approveCancellation(request.id)}
                  disabled={!staffUserId}
                >
                  Approve full refund
                </button>
              )}
              {request.refunds?.map((refund: any) =>
                refund.status === 'MANUAL_ACTION_REQUIRED' ? (
                  <form key={refund.refundId} onSubmit={(event) => completeRefund(event, refund.refundId)}>
                    <p>
                      {refund.provider} refund · {refund.amount}
                    </p>
                    <label>
                      Return transaction/reference
                      <input name="manualReference" required />
                    </label>
                    <label>
                      Note
                      <textarea name="note" />
                    </label>
                    <button className="secondary" disabled={!staffUserId}>
                      Record refund sent
                    </button>
                  </form>
                ) : (
                  <p key={refund.refundId}>
                    {refund.provider}: {refund.status}
                  </p>
                ),
              )}
            </article>
          ))}
        </div>
      </section>
      <section>
        <h2>Paid production queue</h2>
        <div className="queueGrid">
          {items.map((item) => (
            <article className={item.allergy_alert ? 'queueCard allergyCard' : 'queueCard'} key={item.id}>
              <div>
                <strong>{item.order_number}</strong>
                <span className="statusPill">{item.stage}</span>
              </div>
              {item.allergy_alert && (
                <div className="allergenAlert">ALLERGY ALERT: {item.customer_preferences?.allergyInput}</div>
              )}
              {item.customer_preferences?.specialInstructions && (
                <div className="commentBox">
                  <strong>Made to Your Satisfaction</strong>
                  <p>{item.customer_preferences.specialInstructions}</p>
                </div>
              )}
              <p>
                Ship: {item.dispatch_payload?.shipDate ?? 'Review schedule'}
                {item.dispatch_payload?.trackingNumber
                  ? ` · Tracking ${item.dispatch_payload.trackingNumber}`
                  : ''}
              </p>
              <div className="milestoneActions" aria-label="Email customer status update">
                <button className="secondary" onClick={() => milestone(item.order_id, 'RECEIVED')}>
                  1. Received / Confirmed
                </button>
                <button className="secondary" onClick={() => milestone(item.order_id, 'READY')}>
                  2. Completed / Ready
                </button>
                <button className="secondary" onClick={() => milestone(item.order_id, 'SHIPPED')}>
                  3. Shipped
                </button>
              </div>
              <details>
                <summary>Detailed kitchen stage</summary>
                <label>
                  Move stage
                  <select value="" onChange={(event) => stage(item.id, event.target.value)}>
                    <option value="">Choose</option>
                    <option>PREPARING</option>
                    <option>READY</option>
                    <option>DISPATCHED</option>
                    <option>COMPLETED</option>
                    <option>ON_HOLD</option>
                  </select>
                </label>
              </details>
              <button className="secondary" onClick={() => showTraceability(item.id)}>
                Traceability
              </button>
              {traceability[item.id]?.items?.map((orderItem: any) => (
                <div className="traceItem" key={orderItem.id}>
                  <strong>
                    {orderItem.product_name_snapshot} × {orderItem.quantity}
                  </strong>
                  <small>Item UUID: {orderItem.id}</small>
                  <p>
                    {orderItem.allocations.length
                      ? orderItem.allocations
                          .map((a: any) => `${a.lotCode} · ${a.batchStatus} · use by ${a.useByDate}`)
                          .join('; ')
                      : 'No released batch allocation yet.'}
                  </p>
                </div>
              ))}
            </article>
          ))}
        </div>
      </section>
      <section>
        <h2>Batch & cold-chain traceability</h2>
        <form className="operationsForm" onSubmit={createBatch}>
          <h3>Create production batch</h3>
          <label>
            Lot code
            <input name="lotCode" required />
          </label>
          <label>
            Recipe / dish
            <input name="recipeName" required />
          </label>
          <label>
            Planned quantity
            <input name="plannedQuantity" type="number" min="0.001" step="0.001" required />
          </label>
          <label>
            Unit
            <input name="unit" defaultValue="tray" required />
          </label>
          <button className="secondary">Create batch</button>
        </form>
        <div className="queueGrid">
          {batches.map((batch) => (
            <article className="queueCard" key={batch.id}>
              <strong>{batch.traceability_lot_code}</strong>
              <span className="statusPill">{batch.status}</span>
              <p>
                {batch.recipe_name_snapshot} · {batch.planned_quantity} {batch.unit}
              </p>
              <p>
                {batch.allocation_count} allocations · {batch.temperature_logs?.length ?? 0} temperature logs
              </p>
              <details>
                <summary>Record temperature</summary>
                <form onSubmit={(event) => temperature(event, batch.id)}>
                  <label>
                    Event
                    <select name="eventType">
                      <option>RECEIVING</option>
                      <option>COOK</option>
                      <option>COOL</option>
                      <option>FREEZE</option>
                      <option>STORAGE</option>
                      <option>PACK_OUT</option>
                    </select>
                  </label>
                  <label>
                    Temperature °F
                    <input name="temperature" type="number" step="0.1" required />
                  </label>
                  <label>
                    Measured at
                    <input name="measuredAt" type="datetime-local" required />
                  </label>
                  <label>
                    Equipment
                    <input name="equipmentId" />
                  </label>
                  <label className="choiceRow">
                    <input name="withinLimit" type="checkbox" /> Within limit
                  </label>
                  <label>
                    Corrective action
                    <textarea name="correctiveAction" />
                  </label>
                  <button className="secondary" disabled={!staffUserId}>
                    Save temperature
                  </button>
                </form>
              </details>
              {batch.status !== 'RELEASED' && (
                <details>
                  <summary>Release frozen batch</summary>
                  <form onSubmit={(event) => release(event, batch.id)}>
                    <label>
                      Prepared at
                      <input name="preparedAt" type="datetime-local" required />
                    </label>
                    <label>
                      Freeze started
                      <input name="freezeStartedAt" type="datetime-local" required />
                    </label>
                    <label>
                      Freeze completed
                      <input name="freezeCompletedAt" type="datetime-local" required />
                    </label>
                    <label>
                      Best if used by
                      <input name="bestIfUsedByDate" type="date" />
                    </label>
                    <label>
                      Use by
                      <input name="useByDate" type="date" required />
                    </label>
                    <button className="secondary" disabled={!staffUserId}>
                      Release batch
                    </button>
                  </form>
                </details>
              )}
              {batch.status === 'RELEASED' && (
                <details>
                  <summary>Allocate to order item</summary>
                  <form onSubmit={(event) => allocate(event, batch.id)}>
                    <label>
                      Order item UUID
                      <input name="orderItemId" required />
                    </label>
                    <label>
                      Quantity
                      <input name="quantityAllocated" type="number" min="0.001" step="0.001" required />
                    </label>
                    <label>
                      Package identifier
                      <input name="packageIdentifier" required />
                    </label>
                    <button className="secondary">Allocate</button>
                  </form>
                </details>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

'use client';
import { useState } from 'react';
const api = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';
const areas = [
  ['MENU_CATALOG', 'Menu and catalog'],
  ['PRODUCT_PHOTOS', 'Product photos'],
  ['CART_CHECKOUT', 'Cart and checkout'],
  ['PAYMENTS', 'Payment choices'],
  ['SHIPPING', 'Shipping and cutoff'],
  ['KITCHEN_TICKETS', 'Kitchen tickets'],
  ['KITCHEN_DASHBOARD', 'Kitchen dashboard'],
  ['VISUAL_DESIGN', 'Visual design'],
  ['MOBILE_EXPERIENCE', 'Phone experience'],
  ['OTHER', 'Other'],
];
export function OwnerFeedbackForm() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setResult(null);
    const form = new FormData(event.currentTarget);
    const body = {
      reviewerName: form.get('reviewerName'),
      reviewRelease: 'v1.7.1',
      overallRating: Number(form.get('overallRating')),
      reviewAreas: form.getAll('reviewAreas'),
      whatWorks: form.get('whatWorks') || undefined,
      changesRequested: form.get('changesRequested') || undefined,
      additionsRequested: form.get('additionsRequested') || undefined,
      priority: form.get('priority'),
      launchRecommendation: form.get('launchRecommendation'),
      pageUrl: window.location.href,
    };
    const response = await fetch(`${api}/api/preview/feedback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    setResult(
      response.ok
        ? data
        : {
            error: Array.isArray(data.message)
              ? data.message.join(' ')
              : (data.message ?? 'Feedback could not be saved.'),
          },
    );
    setBusy(false);
    if (response.ok) event.currentTarget.reset();
  }
  if (process.env.NEXT_PUBLIC_APP_ENVIRONMENT !== 'preview')
    return <div className="errorBox">Owner feedback is available only on the protected preview website.</div>;
  return (
    <form className="checkout ownerFeedback" onSubmit={submit}>
      <section>
        <h2>Owner Review & Feedback</h2>
        <p>
          Review the menu, cart, test checkout, kitchen dashboard, and printed ticket previews. Then use this
          form to tell the development team exactly what should stay, change, or be added before launch.
        </p>
        <label>
          Your name
          <input name="reviewerName" defaultValue="Chef Fatu" maxLength={100} required />
        </label>
        <label>
          Overall rating
          <select name="overallRating" defaultValue="5" required>
            <option value="5">5 — Excellent</option>
            <option value="4">4 — Good, minor changes</option>
            <option value="3">3 — Needs adjustments</option>
            <option value="2">2 — Major changes needed</option>
            <option value="1">1 — Not acceptable yet</option>
          </select>
        </label>
        <fieldset>
          <legend>Areas reviewed</legend>
          <div className="reviewChecks">
            {areas.map(([value, label]) => (
              <label key={value}>
                <input type="checkbox" name="reviewAreas" value={value} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <label>
          What looks good?
          <textarea
            name="whatWorks"
            maxLength={4000}
            placeholder="Tell us what should remain exactly as shown."
          />
        </label>
        <label>
          What should be changed?
          <textarea
            name="changesRequested"
            maxLength={4000}
            placeholder="Describe wording, colors, photos, prices, workflow, or layout changes."
          />
        </label>
        <label>
          What else should be added?
          <textarea
            name="additionsRequested"
            maxLength={4000}
            placeholder="List any missing dish, feature, instruction, report, or kitchen need."
          />
        </label>
        <label>
          Priority
          <select name="priority" defaultValue="MEDIUM">
            <option value="LOW">Low — future improvement</option>
            <option value="MEDIUM">Medium — adjust before or shortly after launch</option>
            <option value="HIGH">High — complete before launch</option>
            <option value="LAUNCH_BLOCKER">Launch blocker — do not publish until corrected</option>
          </select>
        </label>
        <label>
          Launch recommendation
          <select name="launchRecommendation" defaultValue="READY_WITH_MINOR_CHANGES">
            <option value="READY">Ready to launch</option>
            <option value="READY_WITH_MINOR_CHANGES">Ready after minor changes</option>
            <option value="REVIEW_AGAIN">I want another review</option>
            <option value="NOT_READY">Not ready to launch</option>
          </select>
        </label>
        <button className="primary" disabled={busy}>
          {busy ? 'Submitting…' : 'Submit Owner Feedback'}
        </button>
      </section>
      {result?.ok && (
        <div className="successBox">
          <strong>Feedback received</strong>
          <p>{result.message}</p>
          <small>Reference: {result.feedbackId}</small>
        </div>
      )}
      {result?.error && <div className="errorBox">{result.error}</div>}
    </form>
  );
}

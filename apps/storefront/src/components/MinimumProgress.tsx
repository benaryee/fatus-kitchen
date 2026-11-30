import { GLOBAL_MINIMUM_CENTS } from '@fatu/domain';
export function MinimumProgress({ qualifyingCents }: { qualifyingCents: number }) {
  const percent = Math.min(100, Math.round((qualifyingCents / GLOBAL_MINIMUM_CENTS) * 100));
  const remaining = Math.max(0, GLOBAL_MINIMUM_CENTS - qualifyingCents);
  return (
    <section className="minimum" aria-live="polite">
      <div>
        <strong>$160 order minimum</strong>
        <span>{remaining ? `$${(remaining / 100).toFixed(2)} remaining` : 'Minimum reached'}</span>
      </div>
      <progress max="100" value={percent} />
      <p>
        Merchandise after discounts, destination tax, $50 UPS shipping, and optional tip count toward the
        minimum.
      </p>
    </section>
  );
}

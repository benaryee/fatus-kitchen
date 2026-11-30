'use client';
import { useEffect, useState } from 'react';
const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';

export function VerifyEmail({ token }: { token: string }) {
  const [state, setState] = useState<'VERIFYING' | 'VERIFIED' | 'FAILED'>('VERIFYING');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!token) {
      setState('FAILED');
      setError('This verification link is missing its token.');
      return;
    }
    void fetch(`${API}/api/auth/verify-email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.message ?? 'This verification link is invalid or expired.');
        setState('VERIFIED');
      })
      .catch((reason) => {
        setState('FAILED');
        setError(reason instanceof Error ? reason.message : 'This verification link is unavailable.');
      });
  }, [token]);
  return (
    <main className="actionPage">
      <section className="actionCard">
        <p className="eyebrow">Fatu&apos;s Kitchen account</p>
        <h1>
          {state === 'VERIFIED'
            ? 'Email verified'
            : state === 'FAILED'
              ? 'Verification failed'
              : 'Verifying your email…'}
        </h1>
        {state === 'FAILED' && (
          <div className="errorBox" role="alert">
            {error} You can request a new link from the sign-in form.
          </div>
        )}
        {state === 'VERIFIED' && <p>Your account is active. Sign in to see your order history.</p>}
        {state !== 'VERIFYING' && (
          <a className="primary" href="/orders">
            Go to sign in
          </a>
        )}
      </section>
    </main>
  );
}

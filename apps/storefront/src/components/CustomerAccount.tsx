'use client';
import { useState } from 'react';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';
export function CustomerAccount() {
  const [mode, setMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    const form = new FormData(event.currentTarget);
    const payload =
      mode === 'LOGIN'
        ? { email: form.get('email'), password: form.get('password') }
        : {
            email: form.get('email'),
            password: form.get('password'),
            firstName: form.get('firstName'),
            lastName: form.get('lastName'),
            phone: form.get('phone'),
          };
    const response = await fetch(`${API}/api/auth/${mode === 'LOGIN' ? 'login' : 'register'}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      const text = typeof data.message === 'string' ? data.message : 'Account request failed.';
      setMessage(text);
      if (mode === 'LOGIN' && /verify your email/i.test(text)) setUnverifiedEmail(String(form.get('email')));
      return;
    }
    if (data.accessToken) {
      localStorage.setItem('fatu-customer-token', data.accessToken);
      setMessage('Signed in. Reloading your order history…');
      window.location.reload();
    } else {
      setUnverifiedEmail(String(form.get('email')));
      setMessage(
        data.delivery === 'DEVELOPMENT_ONLY'
          ? `Sandbox account created. Verify it with the development token returned by the API, then sign in.`
          : 'Account created. Check your email to verify it, then sign in.',
      );
    }
  }
  async function resendVerification() {
    setBusy(true);
    const response = await fetch(`${API}/api/auth/resend-verification`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: unverifiedEmail }),
    }).catch(() => null);
    setBusy(false);
    setMessage(
      response?.ok
        ? 'If that account is still pending, a new verification email is on its way.'
        : 'Could not resend the verification email. Please try again in a minute.',
    );
  }
  function signOut() {
    localStorage.removeItem('fatu-customer-token');
    window.location.reload();
  }
  return (
    <section className="accountPanel">
      <div className="sectionHeading">
        <h2>Customer account</h2>
        <button className="linkButton" onClick={signOut}>
          Sign out
        </button>
      </div>
      <div className="segmented">
        <button type="button" aria-pressed={mode === 'LOGIN'} onClick={() => setMode('LOGIN')}>
          Sign in
        </button>
        <button type="button" aria-pressed={mode === 'REGISTER'} onClick={() => setMode('REGISTER')}>
          Create account
        </button>
      </div>
      <form onSubmit={submit}>
        {mode === 'REGISTER' && (
          <div className="formGrid">
            <label>
              First name
              <input name="firstName" required />
            </label>
            <label>
              Last name
              <input name="lastName" required />
            </label>
            <label>
              Phone
              <input name="phone" required />
            </label>
          </div>
        )}
        <label>
          Email
          <input name="email" type="email" required />
        </label>
        <label>
          Password
          <input name="password" type="password" minLength={12} required />
        </label>
        <button className="secondary" disabled={busy}>
          {busy ? 'Working…' : mode === 'LOGIN' ? 'Sign in' : 'Create account'}
        </button>
      </form>
      {message && (
        <p className="ruleNote" role="status">
          {message}
        </p>
      )}
      {unverifiedEmail && (
        <button type="button" className="linkButton" disabled={busy} onClick={resendVerification}>
          Resend verification email
        </button>
      )}
    </section>
  );
}

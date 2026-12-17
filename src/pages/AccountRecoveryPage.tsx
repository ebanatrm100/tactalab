import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { PortalAuthLayout } from '../features/auth/PortalAuthLayout';
import { confirmAccountRecovery, requestAccountRecovery } from '../lib/authClient';

const inputClass =
  'w-full min-h-11 rounded-xl border px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]';

const recoveryAside = (
  <p className="text-sm" style={{ color: '#E8F6FA' }}>
    Request a recovery token, then choose a new password. Recovery requests always receive the same
    response.
  </p>
);

export function AccountRecoveryPage() {
  const location = useLocation();
  const initialToken = new URLSearchParams(location.search).get('token') ?? '';
  const [email, setEmail] = useState('');
  const [requestMessage, setRequestMessage] = useState('');
  const [devToken, setDevToken] = useState('');
  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const onRequest = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setRequestMessage('');
    setDevToken('');
    if (!email.trim()) {
      setError('Enter your email or account identifier.');
      return;
    }
    setBusy(true);
    try {
      const result = await requestAccountRecovery({ email: email.trim() });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setRequestMessage(result.message);
      if (result.recoveryToken) {
        setDevToken(result.recoveryToken);
        setToken(result.recoveryToken);
      }
    } catch {
      setError('Could not request account recovery. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const onConfirm = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!token.trim()) {
      setError('Enter your recovery token.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const result = await confirmAccountRecovery({ token: token.trim(), password });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setConfirmed(true);
      setPassword('');
      setConfirmPassword('');
    } catch {
      setError('Password reset failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (confirmed) {
    return (
      <PortalAuthLayout
        badge="ACCOUNT RECOVERY"
        title="Password reset complete"
        subtitle="Your password has been updated."
        layout="split"
        asideContent={recoveryAside}
      >
        <div
          role="status"
          className="rounded-xl border px-4 py-4 text-sm"
          style={{ borderColor: '#C8D8DA', background: '#DCE8EA', color: '#173344' }}
        >
          <p className="font-bold" style={{ color: '#142E40' }}>
            Your password was reset and all older sessions were signed out.
          </p>
          <p className="mt-1">Sign in again with your new password.</p>
        </div>
        <Link
          to="/"
          className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl px-4 font-bold no-underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
          style={{ background: '#0D8278', color: '#FFFFFF' }}
        >
          Go to sign in
        </Link>
      </PortalAuthLayout>
    );
  }

  return (
    <PortalAuthLayout
      badge="ACCOUNT RECOVERY"
      title="Recover your account"
      subtitle="Request a recovery token, then choose a new password. Recovery requests always receive the same response."
      error={error}
      layout="split"
      asideContent={recoveryAside}
    >
      <div
        className="mb-6 rounded-xl border px-4 py-3 text-sm"
        style={{ borderColor: '#C8D8DA', background: '#DCE8EA', color: '#173344' }}
      >
        <p className="font-bold" style={{ color: '#142E40' }}>
          Offline recovery tokens
        </p>
        <p className="mt-1">
          TACTALAB works offline first, so recovery tokens are not emailed automatically. Your School
          Director or Platform Admin issues a one-time recovery token and shares it with you directly.
          In local development mode, the token may be shown on screen after you request recovery.
        </p>
      </div>
      <div className="space-y-8">
        <section aria-labelledby="recovery-request-title">
          <h2 id="recovery-request-title" className="text-lg font-black" style={{ color: '#142E40' }}>
            Step 1: Request recovery
          </h2>
          <form className="mt-3 space-y-4" onSubmit={onRequest} noValidate>
            <div>
              <label className="mb-1 block text-sm font-bold" htmlFor="recovery-email" style={{ color: '#173344' }}>
                Email or account identifier
              </label>
              <input
                id="recovery-email"
                className={inputClass}
                style={{ borderColor: '#C8D8DA', background: '#FFFFFF', color: '#173344' }}
                type="text"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                aria-describedby={error ? 'portal-auth-error' : undefined}
              />
            </div>
            <button
              type="submit"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
              style={{ background: '#0D8278', color: '#FFFFFF' }}
              disabled={busy}
            >
              {busy ? 'Sending request…' : 'Send recovery request'}
            </button>
          </form>
          {requestMessage ? (
            <p
              role="status"
              className="mt-3 rounded-xl border px-4 py-3 text-sm"
              style={{ borderColor: '#C8D8DA', background: '#DCE8EA', color: '#173344' }}
            >
              {requestMessage}
            </p>
          ) : null}
          {devToken ? (
            <div
              className="mt-3 rounded-xl border px-4 py-3 text-sm"
              style={{ borderColor: '#C8D8DA', background: '#FFFFFF', color: '#173344' }}
            >
              <p className="font-bold" style={{ color: '#142E40' }}>
                Local development recovery token
              </p>
              <p className="mt-1">
                Testing only. This token is only returned for local development requests and is
                never shown on a public network.
              </p>
              <code className="mt-2 block break-all rounded-lg px-2 py-1" style={{ background: '#DCE8EA' }}>
                {devToken}
              </code>
            </div>
          ) : null}
        </section>

        <section aria-labelledby="recovery-confirm-title" className="border-t pt-6" style={{ borderColor: '#C8D8DA' }}>
          <h2 id="recovery-confirm-title" className="text-lg font-black" style={{ color: '#142E40' }}>
            Step 2: Choose a new password
          </h2>
          <form className="mt-3 space-y-4" onSubmit={onConfirm} noValidate>
            <div>
              <label className="mb-1 block text-sm font-bold" htmlFor="recovery-token" style={{ color: '#173344' }}>
                Recovery token
              </label>
              <input
                id="recovery-token"
                className={inputClass}
                style={{ borderColor: '#C8D8DA', background: '#FFFFFF', color: '#173344' }}
                type="text"
                autoComplete="off"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                required
                aria-describedby={error ? 'portal-auth-error' : undefined}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-bold" htmlFor="recovery-password" style={{ color: '#173344' }}>
                New password (minimum 8 characters)
              </label>
              <input
                id="recovery-password"
                className={inputClass}
                style={{ borderColor: '#C8D8DA', background: '#FFFFFF', color: '#173344' }}
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={8}
                required
                aria-describedby={error ? 'portal-auth-error' : undefined}
              />
            </div>
            <div>
              <label
                className="mb-1 block text-sm font-bold"
                htmlFor="recovery-confirm-password"
                style={{ color: '#173344' }}
              >
                Confirm new password
              </label>
              <input
                id="recovery-confirm-password"
                className={inputClass}
                style={{ borderColor: '#C8D8DA', background: '#FFFFFF', color: '#173344' }}
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                minLength={8}
                required
                aria-describedby={error ? 'portal-auth-error' : undefined}
              />
            </div>
            <p className="text-sm" style={{ color: '#425B69' }}>
              Recovery tokens expire after 30 minutes. Resetting your password signs out all active
              sessions.
            </p>
            <button
              type="submit"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
              style={{ background: '#0D8278', color: '#FFFFFF' }}
              disabled={busy}
            >
              {busy ? 'Resetting password…' : 'Reset password'}
            </button>
          </form>
        </section>

        <div className="text-sm">
          <Link
            to="/"
            className="font-bold underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
            style={{ color: '#0D8278' }}
          >
            ← Back to Portal Selection
          </Link>
        </div>
      </div>
    </PortalAuthLayout>
  );
}

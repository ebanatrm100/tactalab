import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { PortalAuthLayout } from '../features/auth/PortalAuthLayout';
import { activateAccount } from '../lib/authClient';

const inputClass =
  'w-full min-h-11 rounded-xl border px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]';

export function AccountActivationPage() {
  const location = useLocation();
  const initialToken = new URLSearchParams(location.search).get('token') ?? '';
  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [activated, setActivated] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!token.trim()) {
      setError('Enter your activation token.');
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
      const result = await activateAccount({ token: token.trim(), password });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setActivated(true);
      setPassword('');
      setConfirmPassword('');
    } catch {
      setError('Activation failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (activated) {
    return (
      <PortalAuthLayout
        badge="ACCOUNT ACTIVATION"
        title="Account activated"
        subtitle="Your account is ready to use."
      >
        <div
          role="status"
          className="rounded-xl border px-4 py-4 text-sm"
          style={{ borderColor: '#C8D8DA', background: '#E8F0F2', color: '#173344' }}
        >
          <p className="font-bold" style={{ color: '#142E40' }}>
            Your account has been activated successfully.
          </p>
          <p className="mt-1">You can now sign in with your email and new password.</p>
        </div>
        <Link
          to="/"
          className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl px-4 font-bold no-underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
          style={{ background: '#0D8278', color: '#FFFFFF' }}
        >
          Back to portal selection
        </Link>
      </PortalAuthLayout>
    );
  }

  return (
    <PortalAuthLayout
      badge="ACCOUNT ACTIVATION"
      title="Activate your account"
      subtitle="Enter the activation token you received and choose a new password of at least 8 characters."
      error={error}
    >
      <div
        className="mb-4 rounded-xl border px-4 py-3 text-sm"
        style={{ borderColor: '#C8D8DA', background: '#E8F0F2', color: '#173344' }}
      >
        <p className="font-bold" style={{ color: '#142E40' }}>
          TACTALAB works offline without automated emails.
        </p>
        <p className="mt-1">
          Your School Director or Platform Admin receives a one-time Activation Token when creating
          your account and shares it with you directly.
        </p>
        <p className="mt-2">
          If you are one of the five TACTA developers setting your password for the first time, go
          directly to the{' '}
          <Link to="/portal/tacta" className="font-bold underline" style={{ color: '#0D8278' }}>
            TACTA Portal
          </Link>
          —no activation token is required.
        </p>
      </div>
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <div>
          <label className="mb-1 block text-sm font-bold" htmlFor="activate-token" style={{ color: '#173344' }}>
            Activation Token
          </label>
          <input
            id="activate-token"
            className={inputClass}
            style={{ borderColor: '#C8D8DA', background: '#FFFFFF', color: '#173344' }}
            type="text"
            autoComplete="off"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'portal-auth-error' : undefined}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-bold" htmlFor="activate-password" style={{ color: '#173344' }}>
            New Password (minimum 8 characters)
          </label>
          <input
            id="activate-password"
            className={inputClass}
            style={{ borderColor: '#C8D8DA', background: '#FFFFFF', color: '#173344' }}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={8}
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'portal-auth-error' : undefined}
          />
        </div>
        <div>
          <label
            className="mb-1 block text-sm font-bold"
            htmlFor="activate-confirm-password"
            style={{ color: '#173344' }}
          >
            Confirm Password
          </label>
          <input
            id="activate-confirm-password"
            className={inputClass}
            style={{ borderColor: '#C8D8DA', background: '#FFFFFF', color: '#173344' }}
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            minLength={8}
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'portal-auth-error' : undefined}
          />
        </div>
        <button
          type="submit"
          className="inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
          style={{ background: '#0D8278', color: '#FFFFFF' }}
          disabled={busy}
        >
          {busy ? 'Activating account…' : 'Activate Account'}
        </button>
      </form>
      <div className="mt-4 text-sm">
        <Link
          to="/"
          className="font-bold underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
          style={{ color: '#0D8278' }}
        >
          ← Back to Portal Selection
        </Link>
      </div>
    </PortalAuthLayout>
  );
}

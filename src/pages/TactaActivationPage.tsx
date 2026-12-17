import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PortalAuthLayout } from '../features/auth/PortalAuthLayout';
import { activateAccount } from '../lib/authClient';

const inputClass =
  'w-full min-h-11 rounded-xl border px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0D8278]';

export function TactaActivationPage() {
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [activated, setActivated] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');

    if (!identifier.trim()) {
      setError('Enter your developer email or registered identifier.');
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
      if (token.trim()) {
        const result = await activateAccount({ token: token.trim(), password });
        if (!result.ok) {
          setError(result.message || 'Invalid or expired activation token.');
          return;
        }
      } else {
        const response = await fetch('/api/tacta/developers/setup-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: identifier.trim(), password }),
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          setError(
            (typeof data?.message === 'string' && data.message) ||
              'Invalid or expired activation request.',
          );
          return;
        }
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

  const asideContent = (
    <>
      <span
        className="mt-3 inline-flex items-center rounded-full px-3 py-1 text-xs font-black tracking-[0.14em]"
        style={{ background: '#62D5BC', color: '#142E40' }}
      >
        DEVELOPER ACTIVATION
      </span>
      <p className="mt-4 text-sm sm:text-base" style={{ color: '#E8F6FA' }}>
        First-time TACTA developers verify their identity and set an individual password. Already
        active accounts cannot be re-activated.
      </p>
      <p
        className="mt-6 rounded-xl border px-4 py-3 text-sm"
        style={{ borderColor: '#2A5A6E', background: '#0F3F52', color: '#E8F6FA' }}
      >
        Authorized TACTALAB developers only. Activation tokens are single-use and expire after 24
        hours.
      </p>
    </>
  );

  if (activated) {
    return (
      <PortalAuthLayout
        badge="TACTA DEVELOPER ACTIVATION"
        title="Account activated"
        subtitle="Your developer account is ready to use."
        layout="split"
        maxWidth="6xl"
        asideContent={asideContent}
      >
        <div
          role="status"
          className="rounded-xl border px-4 py-4 text-sm"
          style={{ borderColor: '#C8D8DA', background: '#DCE8EA', color: '#173344' }}
        >
          <p className="font-bold" style={{ color: '#142E40' }}>
            Your developer account has been activated successfully.
          </p>
          <p className="mt-1">You can now sign in with your email and new password.</p>
        </div>
        <button
          type="button"
          className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0D8278]"
          style={{ background: '#0D8278', color: '#FFFFFF' }}
          onClick={() => navigate('/portal/tacta', { replace: true })}
        >
          Back to TACTA Sign In
        </button>
      </PortalAuthLayout>
    );
  }

  return (
    <PortalAuthLayout
      badge="TACTA DEVELOPER ACTIVATION"
      title="Activate your developer account"
      subtitle="Verify your identity and choose a new password of at least 8 characters."
      error={error}
      layout="split"
      asideContent={asideContent}
    >
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <div>
          <label
            className="mb-1 block text-sm font-bold"
            htmlFor="tacta-activate-identifier"
            style={{ color: '#173344' }}
          >
            Developer Email / Identifier
          </label>
          <input
            id="tacta-activate-identifier"
            className={inputClass}
            style={{ borderColor: '#C8D8DA', color: '#173344', background: '#FFFFFF' }}
            type="text"
            autoComplete="username"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            placeholder="Enter your registered email or identifier"
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'portal-auth-error' : undefined}
          />
        </div>

        <div>
          <label
            className="mb-1 block text-sm font-bold"
            htmlFor="tacta-activate-token"
            style={{ color: '#173344' }}
          >
            Activation Token (if provided)
          </label>
          <input
            id="tacta-activate-token"
            className={inputClass}
            style={{ borderColor: '#C8D8DA', color: '#173344', background: '#FFFFFF' }}
            type="text"
            autoComplete="off"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            placeholder="Paste your one-time activation token"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'portal-auth-error' : undefined}
          />
        </div>

        <div>
          <label
            className="mb-1 block text-sm font-bold"
            htmlFor="tacta-activate-password"
            style={{ color: '#173344' }}
          >
            New Password
          </label>
          <input
            id="tacta-activate-password"
            className={inputClass}
            style={{ borderColor: '#C8D8DA', color: '#173344', background: '#FFFFFF' }}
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
            htmlFor="tacta-activate-confirm"
            style={{ color: '#173344' }}
          >
            Confirm Password
          </label>
          <input
            id="tacta-activate-confirm"
            className={inputClass}
            style={{ borderColor: '#C8D8DA', color: '#173344', background: '#FFFFFF' }}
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
          className="inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0D8278]"
          style={{ background: '#0D8278', color: '#FFFFFF' }}
          disabled={busy}
        >
          {busy ? 'Activating…' : 'Activate developer account'}
        </button>
      </form>

      <div className="mt-4 text-sm">
        <Link
          to="/portal/tacta"
          className="font-bold underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0D8278]"
          style={{ color: '#0D8278' }}
        >
          ← Back to TACTA Sign In
        </Link>
      </div>
    </PortalAuthLayout>
  );
}

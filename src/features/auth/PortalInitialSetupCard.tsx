import { useEffect, useState, type FormEvent } from 'react';
import {
  fetchPortalSetupStatus,
  submitPortalInitialSetup,
  type PortalSetupKey,
} from '../../lib/authClient';

interface PortalInitialSetupCardProps {
  portalKey: PortalSetupKey;
  portalLabel: string;
}

const inputClass =
  'w-full min-h-11 rounded-xl border px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]';

export function PortalInitialSetupCard({ portalKey, portalLabel }: PortalInitialSetupCardProps) {
  const [status, setStatus] = useState<'checking' | 'needs' | 'hidden' | 'done'>('checking');
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setStatus('checking');
    fetchPortalSetupStatus()
      .then((result) => {
        if (!active) return;
        setStatus(result.status[portalKey] ? 'needs' : 'hidden');
      })
      .catch(() => {
        if (active) setStatus('hidden');
      });
    return () => {
      active = false;
    };
  }, [portalKey]);

  if (status === 'checking' || status === 'hidden') return null;

  if (status === 'done') {
    return (
      <div
        role="alert"
        className="mb-6 rounded-xl border px-4 py-3 text-sm font-semibold"
        style={{ borderColor: '#C8D8DA', background: '#E8F0F2', color: '#142E40' }}
      >
        Initial password set for the {portalLabel} portal. Sign in below with your new account and
        password.
      </div>
    );
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!name.trim() || !email.trim()) {
      setError('Enter your full name and email or account ID.');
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
      const result = await submitPortalInitialSetup({
        portalKey,
        name: name.trim(),
        email: email.trim(),
        password,
      });
      if (!result.ok) {
        if (result.status === 409) {
          setStatus('hidden');
          return;
        }
        setError(result.message);
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setOpen(false);
      setStatus('done');
    } catch {
      setError('Could not set the initial password. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby={`portal-setup-title-${portalKey}`}
      className="mb-6 rounded-xl border p-4 sm:p-5"
      style={{ borderColor: '#C8D8DA', background: '#E8F0F2', color: '#173344' }}
    >
      <p className="text-xs font-black tracking-[0.14em]" style={{ color: '#0D8278' }}>
        ONE-TIME SETUP
      </p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <h2
          id={`portal-setup-title-${portalKey}`}
          className="text-lg font-black"
          style={{ color: '#142E40' }}
        >
          Set Initial Password
        </h2>
        <button
          type="button"
          className="btn btn-secondary !min-h-10 !px-3 text-sm"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={`portal-setup-form-${portalKey}`}
        >
          {open ? 'Hide form' : 'Set Initial Password'}
        </button>
      </div>
      <p className="mt-1 text-sm" style={{ color: '#425B69' }}>
        The {portalLabel} portal does not have an initial password yet. Set it once here. This form
        disappears permanently after setup.
      </p>

      {open ? (
        <form
          id={`portal-setup-form-${portalKey}`}
          className="mt-4 space-y-3"
          onSubmit={onSubmit}
          noValidate
        >
          {error ? (
            <p
              role="alert"
              className="rounded-xl border px-3 py-2 text-sm font-semibold"
              style={{ borderColor: '#C8D8DA', background: '#FFFFFF', color: '#142E40' }}
            >
              {error}
            </p>
          ) : null}
          <div>
            <label
              className="mb-1 block text-sm font-bold"
              htmlFor={`portal-setup-name-${portalKey}`}
              style={{ color: '#173344' }}
            >
              Full Name
            </label>
            <input
              id={`portal-setup-name-${portalKey}`}
              className={inputClass}
              style={{ borderColor: '#C8D8DA', background: '#FFFFFF', color: '#173344' }}
              type="text"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </div>
          <div>
            <label
              className="mb-1 block text-sm font-bold"
              htmlFor={`portal-setup-email-${portalKey}`}
              style={{ color: '#173344' }}
            >
              Email or Account ID
            </label>
            <input
              id={`portal-setup-email-${portalKey}`}
              className={inputClass}
              style={{ borderColor: '#C8D8DA', background: '#FFFFFF', color: '#173344' }}
              type="text"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          <div>
            <label
              className="mb-1 block text-sm font-bold"
              htmlFor={`portal-setup-password-${portalKey}`}
              style={{ color: '#173344' }}
            >
              Password (minimum 8 characters)
            </label>
            <input
              id={`portal-setup-password-${portalKey}`}
              className={inputClass}
              style={{ borderColor: '#C8D8DA', background: '#FFFFFF', color: '#173344' }}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
            />
          </div>
          <div>
            <label
              className="mb-1 block text-sm font-bold"
              htmlFor={`portal-setup-confirm-${portalKey}`}
              style={{ color: '#173344' }}
            >
              Confirm Password
            </label>
            <input
              id={`portal-setup-confirm-${portalKey}`}
              className={inputClass}
              style={{ borderColor: '#C8D8DA', background: '#FFFFFF', color: '#173344' }}
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              minLength={8}
              required
            />
          </div>
          <button
            type="submit"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
            style={{ background: '#0D8278', color: '#FFFFFF' }}
            disabled={busy}
          >
            {busy ? 'Saving password…' : 'Save initial password'}
          </button>
        </form>
      ) : null}
    </section>
  );
}

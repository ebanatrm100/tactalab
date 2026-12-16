import { useEffect, useState, type FormEvent } from 'react';
import { PortalCredentialForm } from './PortalCredentialForm';
import { InitialBootstrapCard } from './InitialBootstrapCard';

interface PendingDeveloper {
  id: string;
  name: string;
  email: string;
}

export function TactaPortalEntry() {
  const [pending, setPending] = useState<PendingDeveloper[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refreshPending = () => {
    fetch('/api/tacta/developers/pending')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setPending(Array.isArray(data.developers) ? data.developers : []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    let active = true;
    fetch('/api/tacta/developers/pending')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setPending(Array.isArray(data.developers) ? data.developers : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const showSetup = pending.length > 0;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!selectedId) {
      setError('Select your developer account.');
      return;
    }
    if (!email.trim()) {
      setError('Enter your email address.');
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
      const response = await fetch('/api/tacta/developers/setup-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ developerId: selectedId, password, email: email.trim() }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.message || data.error || 'Could not set password.');
        return;
      }
      setPending((prev) => prev.filter((dev) => dev.id !== selectedId));
      setSelectedId('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      refreshPending();
    } catch {
      setError('Could not set password. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {showSetup ? (
        <section
          aria-labelledby="tacta-dev-setup-title"
          className="mb-6 rounded-xl border p-4 sm:p-5"
          style={{ borderColor: '#D9E3E6', background: '#F3F7F7', color: '#203746' }}
        >
          <p className="text-xs font-black tracking-[0.14em]" style={{ color: '#0D8278' }}>
            FIRST-TIME DEVELOPER PASSWORD SETUP
          </p>
          <h2 id="tacta-dev-setup-title" className="mt-1 text-lg font-black" style={{ color: '#142E40' }}>
            Set your individual developer password
          </h2>
          <p className="mt-1 text-sm" style={{ color: '#536773' }}>
            Select your name and set your own personal password. Your name disappears from this list after setup; the section stays until all five developers are active.
          </p>
          {error ? (
            <p role="alert" className="mt-3 rounded-xl border px-3 py-2 text-sm font-semibold" style={{ borderColor: '#D9E3E6', background: '#FFFFFF', color: '#142E40' }}>
              {error}
            </p>
          ) : null}
          <form className="mt-4 space-y-3" onSubmit={onSubmit} noValidate>
            <div>
              <label className="mb-1 block text-sm font-bold" htmlFor="tacta-dev-select" style={{ color: '#203746' }}>
                Developer account
              </label>
              <select
                id="tacta-dev-select"
                className="min-h-11 w-full rounded-xl border px-3 py-2 text-base"
                style={{ borderColor: '#D9E3E6', background: '#FFFFFF', color: '#203746' }}
                value={selectedId}
                onChange={(event) => setSelectedId(event.target.value)}
                required
              >
                <option value="">Select your name</option>
                {pending.map((dev) => (
                  <option key={dev.id} value={dev.id}>
                    {dev.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-bold" htmlFor="tacta-dev-email" style={{ color: '#203746' }}>
                Your email address
              </label>
              <input
                id="tacta-dev-email"
                className="min-h-11 w-full rounded-xl border px-3 py-2 text-base"
                style={{ borderColor: '#D9E3E6', background: '#FFFFFF', color: '#203746' }}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-bold" htmlFor="tacta-dev-password" style={{ color: '#203746' }}>
                Password (minimum 8 characters)
              </label>
              <input
                id="tacta-dev-password"
                className="min-h-11 w-full rounded-xl border px-3 py-2 text-base"
                style={{ borderColor: '#D9E3E6', background: '#FFFFFF', color: '#203746' }}
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={8}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-bold" htmlFor="tacta-dev-confirm" style={{ color: '#203746' }}>
                Confirm password
              </label>
              <input
                id="tacta-dev-confirm"
                className="min-h-11 w-full rounded-xl border px-3 py-2 text-base"
                style={{ borderColor: '#D9E3E6', background: '#FFFFFF', color: '#203746' }}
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
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 font-bold"
              style={{ background: '#0D8278', color: '#FFFFFF' }}
              disabled={busy}
            >
              {busy ? 'Saving password…' : 'Set my password'}
            </button>
          </form>
        </section>
      ) : null}
      <PortalCredentialForm
        portalId="tacta"
        identifierLabel="Full Name or Email Address"
        identifierType="text"
        identifierAutoComplete="username"
        identifierPlaceholder="Enter your full name or email address"
        passwordLabel="Password"
        passwordPlaceholder="Enter your password"
        submitLabel="Sign in to TACTA"
        beforeFields={
          <>
            <InitialBootstrapCard role="developer" />
          </>
        }
        notice={
          <p className="rounded-xl border px-4 py-3" style={{ borderColor: '#D9E3E6', background: '#F3F7F7', color: '#203746' }}>
            Authorized TACTALAB developers only. Never share your developer credentials.
          </p>
        }
      />
    </>
  );
}
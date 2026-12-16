import { useEffect, useState, type FormEvent } from 'react';
import { fetchBootstrapStatus, submitBootstrap } from '../../lib/authClient';

export { PortalInitialSetupCard } from './PortalInitialSetupCard';

interface InitialBootstrapCardProps {
  role: 'director' | 'developer';
}

const inputClass =
  'w-full min-h-11 rounded-xl border px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]';

export function InitialBootstrapCard({ role }: InitialBootstrapCardProps) {
  const [status, setStatus] = useState<'checking' | 'needed' | 'hidden' | 'done'>('checking');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetchBootstrapStatus()
      .then((result) => {
        if (active) setStatus(result.needsBootstrap ? 'needed' : 'hidden');
      })
      .catch(() => {
        if (active) setStatus('hidden');
      });
    return () => {
      active = false;
    };
  }, []);

  if (status === 'checking' || status === 'hidden') return null;

  if (status === 'done') {
    return (
      <div
        role="status"
        className="mb-6 rounded-xl border px-4 py-3 text-sm font-semibold"
        style={{ borderColor: '#D9E3E6', background: '#F3F7F7', color: '#142E40' }}
      >
        Initial account created. Sign in below with your new email and password.
      </div>
    );
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!name.trim() || !email.trim()) {
      setError('Enter your name and email.');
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
      const result = await submitBootstrap({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
        ...(role === 'director' && schoolId.trim() ? { schoolId: schoolId.trim() } : {}),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setStatus('done');
    } catch {
      setError('Could not create the first account. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="bootstrap-title"
      className="mb-6 rounded-xl border p-4 sm:p-5"
      style={{ borderColor: '#D9E3E6', background: '#F3F7F7', color: '#203746' }}
    >
      <p className="text-xs font-black tracking-[0.14em]" style={{ color: '#0D8278' }}>
        FIRST-TIME SERVER SETUP
      </p>
      <h2 id="bootstrap-title" className="mt-1 text-lg font-black" style={{ color: '#142E40' }}>
        Create the first {role === 'director' ? 'director' : 'developer'} account
      </h2>
      <p className="mt-1 text-sm" style={{ color: '#536773' }}>
        No server accounts exist yet. Create the first account from your own credentials. This form
        disappears after setup.
      </p>

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border px-3 py-2 text-sm font-semibold"
          style={{ borderColor: '#D9E3E6', background: '#FFFFFF', color: '#142E40' }}
        >
          {error}
        </p>
      ) : null}

      <form className="mt-4 space-y-3" onSubmit={onSubmit} noValidate>
        <div>
          <label className="mb-1 block text-sm font-bold" htmlFor="bootstrap-name" style={{ color: '#203746' }}>
            Name
          </label>
          <input
            id="bootstrap-name"
            className={inputClass}
            style={{ borderColor: '#D9E3E6', background: '#FFFFFF', color: '#203746' }}
            type="text"
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-bold" htmlFor="bootstrap-email" style={{ color: '#203746' }}>
            Email
          </label>
          <input
            id="bootstrap-email"
            className={inputClass}
            style={{ borderColor: '#D9E3E6', background: '#FFFFFF', color: '#203746' }}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>
        {role === 'director' ? (
          <div>
            <label className="mb-1 block text-sm font-bold" htmlFor="bootstrap-school" style={{ color: '#203746' }}>
              School code or identifier (optional)
            </label>
            <input
              id="bootstrap-school"
              className={inputClass}
              style={{ borderColor: '#D9E3E6', background: '#FFFFFF', color: '#203746' }}
              type="text"
              value={schoolId}
              onChange={(event) => setSchoolId(event.target.value)}
              placeholder="Use the same code when you sign in on the School portal"
            />
          </div>
        ) : null}
        <div>
          <label className="mb-1 block text-sm font-bold" htmlFor="bootstrap-password" style={{ color: '#203746' }}>
            Password (minimum 8 characters)
          </label>
          <input
            id="bootstrap-password"
            className={inputClass}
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
          <label
            className="mb-1 block text-sm font-bold"
            htmlFor="bootstrap-confirm-password"
            style={{ color: '#203746' }}
          >
            Confirm password
          </label>
          <input
            id="bootstrap-confirm-password"
            className={inputClass}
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
          className="inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
          style={{ background: '#0D8278', color: '#FFFFFF' }}
          disabled={busy}
        >
          {busy ? 'Creating account…' : 'Create first account'}
        </button>
      </form>
    </section>
  );
}

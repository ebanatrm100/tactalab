import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useApp, useT } from '../state/AppContext';
import { getPortalRoute } from '../lib/portals';
import { PortalAuthLayout } from '../features/auth/PortalAuthLayout';
import { PORTAL_META, PORTAL_ORDER, validatePortalId } from '../features/auth/portalAuth';
import { SchoolPortalEntry } from '../features/auth/SchoolPortalEntry';
import { StudentPortalEntry } from '../features/auth/StudentPortalEntry';
import { OrganizationPortalEntry } from '../features/auth/OrganizationPortalEntry';
import { TactaPortalEntry } from '../features/auth/TactaPortalEntry';
import { ParentPortalEntry } from '../features/auth/ParentPortalEntry';

export function Login() {
  const { sessionUser, ready } = useApp();
  const params = useParams<{ portalId?: string }>();
  const location = useLocation();
  const searchPortal = new URLSearchParams(location.search).get('portal');
  const rawPortal = params.portalId ?? searchPortal;
  const portalId = validatePortalId(rawPortal);

  if (sessionUser) {
    return <Navigate to="/dashboard" replace />;
  }

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center px-4" style={{ background: '#F3F7F7', color: '#142E40' }}>
        <p role="status" className="text-lg font-bold">
          Loading your offline classroom…
        </p>
      </div>
    );
  }

  if (portalId === 'school') return <SchoolPortalEntry />;
  if (portalId === 'student') return <StudentPortalEntry />;
  if (portalId === 'organization') return <OrganizationPortalEntry />;
  if (portalId === 'tacta') return <TactaPortalEntry />;
  if (portalId === 'parent') return <ParentPortalEntry />;

  return <DefaultLoginChooser invalidPortal={rawPortal ?? undefined} />;
}

function DefaultLoginChooser({ invalidPortal }: { invalidPortal?: string }) {
  const { login, bootError } = useApp();
  const t = useT();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const displayError =
    error ||
    (invalidPortal
      ? `The portal "${invalidPortal}" was not found. Choose one of the five portals below.`
      : bootError ?? '');

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      const result = await login(email.trim(), password);
      if (result) {
        setError(result === 'wrongCredentials' ? t('wrongCredentials') : result);
        return;
      }
      navigate('/dashboard', { replace: true });
    } catch {
      setError('Sign in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PortalAuthLayout
      badge="TACTALAB"
      title="Choose your portal"
      subtitle="Select the portal that matches your account, or use standard sign-in below."
      error={displayError}
    >
      <div className="space-y-8">
        <div>
          <h2 className="text-lg font-black" style={{ color: '#142E40' }}>
            Five portals
          </h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {PORTAL_ORDER.map((id) => {
              const meta = PORTAL_META[id];
              return (
                <li key={id}>
                  <Link
                    to={getPortalRoute(id)}
                    className="flex h-full flex-col rounded-xl border p-4 no-underline transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
                    style={{ borderColor: '#D9E3E6', background: '#FFFFFF', color: '#203746' }}
                    aria-label={`Enter ${meta.badge} portal`}
                  >
                    <span className="text-sm font-black tracking-wide" style={{ color: '#0D8278' }}>
                      {meta.badge}
                    </span>
                    <span className="mt-1 text-sm" style={{ color: '#536773' }}>
                      {meta.subtitle}
                    </span>
                    <span className="mt-3 text-sm font-bold" style={{ color: '#0D8278' }}>
                      Enter portal →
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="border-t pt-6" style={{ borderColor: '#D9E3E6' }}>
          <h2 className="text-lg font-black" style={{ color: '#142E40' }}>
            Standard sign-in
          </h2>
          <p className="mt-1 text-sm" style={{ color: '#536773' }}>
            Use the email and password given to you by your school or organization.
          </p>
          <form className="mt-4 space-y-4" onSubmit={onSubmit} noValidate>
            <div>
              <label className="mb-1 block text-sm font-bold" htmlFor="login-email" style={{ color: '#203746' }}>
                {t('email')}
              </label>
              <input
                id="login-email"
                className="min-h-11 w-full rounded-xl border px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
                style={{ borderColor: '#D9E3E6', background: '#FFFFFF', color: '#203746' }}
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                aria-describedby={displayError ? 'portal-auth-error' : undefined}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-bold" htmlFor="login-password" style={{ color: '#203746' }}>
                {t('password')}
              </label>
              <div className="flex gap-2">
                <input
                  id="login-password"
                  className="min-h-11 w-full rounded-xl border px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
                  style={{ borderColor: '#D9E3E6', background: '#FFFFFF', color: '#203746' }}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  aria-describedby={displayError ? 'portal-auth-error' : undefined}
                />
                <button
                  type="button"
                  className="btn btn-secondary shrink-0 !min-h-11 !px-3"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  <span aria-hidden="true">{showPassword ? '🙈' : '👁'}</span>
                </button>
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
              style={{ background: '#0D8278', color: '#FFFFFF' }}
              disabled={busy}
            >
              {busy ? t('loading') : t('signIn')}
            </button>
          </form>
          <p className="mt-3 text-sm" style={{ color: '#536773' }}>
            Passwords are hashed with PBKDF2-SHA256 on this device. No passwords are shown on this
            screen.
          </p>
        </div>
      </div>
    </PortalAuthLayout>
  );
}

import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { seedStudents, seedUsers } from '../data/seed';

const MODES_BY_STUDENT = new Map(seedStudents.map((student) => [student.id, student.a11y.modes ?? [student.mode]]));
import { MODE_META } from '../data/modes';
import type { Mode } from '../types';
import { useApp, useT } from '../state/AppContext';

const MODE_BY_STUDENT = new Map(seedStudents.map((student) => [student.id, student.mode]));

const DEMO_ACCOUNTS = seedUsers.map((user) => {
  const mode: Mode | undefined = user.studentId ? MODE_BY_STUDENT.get(user.studentId) : undefined;
  const modes = user.studentId ? MODES_BY_STUDENT.get(user.studentId) : undefined;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    password: user.password,
    role: user.role,
    avatar: user.avatar,
    mode,
    modes,
  };
});

const PORTAL_BANNER: Record<string, string> = {
  school: 'School portal selected: teachers and directors.',
  student: 'Student portal selected: learner workspace.',
  organization: 'Education organizations portal selected: institutions and partners.',
  tacta: 'TACTA portal selected: authorized TACTALAB developers.',
  parent: 'Parents and caregivers portal selected: family workspace.',
};

export function Login() {
  const { login, a11y, setLocale, bootError } = useApp();
  const t = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const doLogin = async (loginEmail: string, loginPassword: string) => {
    setBusy(true);
    setError('');
    try {
      const result = await login(loginEmail, loginPassword);
      if (result) {
        setError(result === 'wrongCredentials' ? t('wrongCredentials') : result);
      } else {
        const portal = new URLSearchParams(window.location.search).get('portal');
        if (portal) navigate('/dashboard', { replace: true });
        else navigate('/', { replace: true });
      }
    } catch {
      setError('Sign in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void doLogin(email, password);
  };

  const portal = new URLSearchParams(location.search).get('portal');

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-4 py-4">
        <Link
          to="/"
          className="flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
          aria-label={`${t('appName')} — back to portal selection`}
        >
          <span
            aria-hidden="true"
            className="grid h-11 w-11 place-items-center rounded-xl font-black"
            style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}
          >
            TL
          </span>
          <span className="leading-tight">
            <span className="text-lg font-black tracking-wide">TACTALAB</span>
          </span>
        </Link>
        <div className="ml-auto flex gap-1" role="group" aria-label={t('language')}>
          <button type="button" className="chip" aria-pressed={a11y.locale === 'en'} onClick={() => setLocale('en')}>
            EN
          </button>
          <button type="button" className="chip" aria-pressed={a11y.locale === 'rw'} onClick={() => setLocale('rw')}>
            RW
          </button>
        </div>
      </header>

      {portal ? (
        <div className="mx-auto w-full max-w-6xl px-4">
          <div role="status" className="mt-3 rounded-xl border border-[#D9E3E6] bg-[#F3F7F7] p-4 text-sm text-[#203746]">
            <p className="font-semibold">
              {PORTAL_BANNER[portal] ?? 'Portal selected.'}
            </p>
            <p className="text-[#536773]">
              {t('loginPortalNote')} Full per-portal sign-in comes in a later phase.
            </p>
          </div>
        </div>
      ) : null}

      <main className="mx-auto grid w-full max-w-6xl gap-6 px-4 pb-12 lg:grid-cols-[1.05fr_1fr]">
        <section className="card flex flex-col justify-between gap-6 !p-6">
          <div>
            <p className="badge mb-3">🇷🇼 Inclusive education · Rwanda</p>
            <h1 className="text-3xl font-black leading-tight sm:text-4xl">{t('diversity')}</h1>
            <p className="mt-3 text-base" style={{ color: 'var(--muted)' }}>
              Upload one standard lesson and TACTALAB generates four accessible learning paths — visual,
              hearing, motor and cognitive — on a phone or laptop, with or without internet.
            </p>
          </div>
          <ul className="space-y-3">
            {[
              ['🦯', t('targetVisual')],
              ['🤟🏾', t('targetHearing')],
              ['🦾', t('targetMotor')],
              ['🧩', t('targetCognitive')],
            ].map(([icon, text]) => (
              <li key={text} className="flex items-start gap-3">
                <span aria-hidden="true" className="text-xl">
                  {icon}
                </span>
                <span className="font-medium">{text}</span>
              </li>
            ))}
          </ul>
          <p className="surface-muted p-3 text-sm">
            🔒 {t('privacyNote')} <br />
            <span className="hint">{t('savedOffline')}</span>
          </p>
        </section>

        <section className="space-y-4">
          <div className="card">
            <h2 className="section-title">{t('signIn')}</h2>
            {bootError ? (
              <p className="surface-muted mt-3 p-3 text-sm" role="alert">
                {bootError}
              </p>
            ) : null}
            <form className="mt-4 space-y-4" onSubmit={onSubmit} noValidate>
              <div>
                <label className="label" htmlFor="login-email">
                  {t('email')}
                </label>
                <input
                  id="login-email"
                  className="input"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  aria-describedby={error ? 'login-error' : undefined}
                />
              </div>
              <div>
                <label className="label" htmlFor="login-password">
                  {t('password')}
                </label>
                <div className="flex gap-2">
                  <input
                    id="login-password"
                    className="input"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    aria-describedby={error ? 'login-error' : undefined}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary shrink-0"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? '🙈' : '👁'}
                    <span className="sr-only">{showPassword ? 'Hide password' : 'Show password'}</span>
                  </button>
                </div>
              </div>
              {error ? (
                <p id="login-error" role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>
                  {error}
                </p>
              ) : null}
              <button type="submit" className="btn btn-primary w-full" disabled={busy}>
                {busy ? t('loading') : t('signIn')}
              </button>
            </form>
            <p className="hint mt-3">
              Passwords are hashed with PBKDF2-SHA256 on this device. Demo accounts are listed below for
              testing.
            </p>
          </div>

          <div className="card">
            <h2 className="section-title">{t('demoAccounts')}</h2>
            <p className="hint mb-3">{t('language')}: English &amp; Kinyarwanda · all data local</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((account) => (
                <li key={account.id}>
                  <button
                    type="button"
                    className="mode-tile w-full"
                    onClick={() => void doLogin(account.email, account.password)}
                    disabled={busy}
                  >
                    <span className="flex items-center gap-2 font-bold">
                      <span aria-hidden="true">{account.avatar}</span>
                      {account.role === 'teacher'
                        ? t('roleTeacher')
                        : account.role === 'parent'
                          ? t('roleParent')
                          : account.role === 'sneco'
                            ? t('roleSNECO')
                            : t('roleStudent')}
                      {account.modes && account.modes.length > 1 ? (
                        <span className="badge">🦯🦾 Multiple Disabilities: Low Vision + Motor</span>
                      ) : account.mode ? (
                        <span className="badge">
                          {MODE_META[account.mode].icon} {t(MODE_META[account.mode].shortKey)}
                        </span>
                      ) : null}
                    </span>
                    <span className="hint">{account.name}</span>
                    <span className="hint">
                      {account.email} · {account.password}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>
    </div>
  );
}

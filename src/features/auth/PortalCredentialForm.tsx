import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp, useT } from '../../state/AppContext';
import type { PortalId } from '../../lib/portals';
import { getDefaultWorkspacePath } from '../../lib/portals';
import { PortalAuthLayout } from './PortalAuthLayout';
import { canRoleEnterPortal, portalMismatchMessage } from './portalAuth';

interface PortalCredentialFormProps {
  portalId: PortalId;
  identifierLabel: string;
  identifierType?: 'email' | 'text';
  identifierAutoComplete?: string;
  identifierPlaceholder?: string;
  passwordLabel?: string;
  passwordPlaceholder?: string;
  passwordAutoComplete?: string;
  codeLabel?: string;
  codePlaceholder?: string;
  requireCode?: boolean;
  beforeFields?: ReactNode;
  afterFields?: ReactNode;
  notice?: ReactNode;
  submitLabel?: string;
  /** Optional layout variant forwarded to PortalAuthLayout. Defaults to 'centered'. */
  layout?: 'centered' | 'split';
  /** Optional brand/context panel content forwarded to PortalAuthLayout for split layouts. */
  asideContent?: ReactNode;
  /** Optional max width forwarded to PortalAuthLayout. */
  maxWidth?: '5xl' | '6xl';
}

const inputClass =
  'w-full min-h-11 rounded-xl border px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0D8278]';

export function PortalCredentialForm({
  portalId,
  identifierLabel,
  identifierType = 'email',
  identifierAutoComplete = 'username',
  identifierPlaceholder,
  passwordLabel = 'Password',
  passwordPlaceholder,
  passwordAutoComplete = 'current-password',
  codeLabel,
  codePlaceholder,
  requireCode = Boolean(codeLabel),
  beforeFields,
  afterFields,
  notice,
  submitLabel = 'Sign in',
  layout = 'centered',
  asideContent,
  maxWidth = '5xl',
}: PortalCredentialFormProps) {
  const { login, logout } = useApp();
  const t = useT();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');

    if (requireCode && !code.trim()) {
      setError('Enter your school or organization code.');
      return;
    }
    if (!identifier.trim() || !password) {
      setError('Enter your account details and password.');
      return;
    }

    setBusy(true);
    try {
      const result = await login(identifier.trim(), password, {
        portal: portalId,
        schoolCode: code.trim() || undefined,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (!canRoleEnterPortal(portalId, result.user.role)) {
        logout();
        setError(portalMismatchMessage(portalId));
        return;
      }
      navigate(getDefaultWorkspacePath(result.user.role), { replace: true });
    } catch {
      setError('Sign in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PortalAuthLayout portalId={portalId} error={error} layout={layout} asideContent={asideContent} maxWidth={maxWidth}>
      {beforeFields}

      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        {codeLabel ? (
          <div>
            <label
              className="mb-1 block text-sm font-bold"
              htmlFor="portal-code"
              style={{ color: '#173344' }}
            >
              {codeLabel}
            </label>
            <input
              id="portal-code"
              className={inputClass}
              style={{ borderColor: '#C8D8DA', color: '#173344', background: '#FFFFFF' }}
              type="text"
              autoComplete="organization"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder={codePlaceholder}
              required={requireCode}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'portal-auth-error' : undefined}
            />
          </div>
        ) : null}

        <div>
          <label
            className="mb-1 block text-sm font-bold"
            htmlFor="portal-identifier"
            style={{ color: '#173344' }}
          >
            {identifierLabel}
          </label>
          <input
            id="portal-identifier"
            className={inputClass}
            style={{ borderColor: '#C8D8DA', color: '#173344', background: '#FFFFFF' }}
            type={identifierType}
            autoComplete={identifierAutoComplete}
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            placeholder={identifierPlaceholder}
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'portal-auth-error' : undefined}
          />
        </div>

        <div>
          <label
            className="mb-1 block text-sm font-bold"
            htmlFor="portal-password"
            style={{ color: '#173344' }}
          >
            {passwordLabel}
          </label>
          <div className="flex gap-2">
            <input
              id="portal-password"
              className={inputClass}
              style={{ borderColor: '#C8D8DA', color: '#173344', background: '#FFFFFF' }}
              type={showPassword ? 'text' : 'password'}
              autoComplete={passwordAutoComplete}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={passwordPlaceholder}
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'portal-auth-error' : undefined}
            />
            <button
              type="button"
              className="btn btn-secondary shrink-0 !min-h-11 !min-w-11 !px-3"
              onClick={() => setShowPassword((value) => !value)}
              aria-pressed={showPassword}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              <span aria-hidden="true">{showPassword ? '🙈' : '👁'}</span>
            </button>
          </div>
        </div>

        {notice ? <div className="text-sm" style={{ color: '#425B69' }}>{notice}</div> : null}

        <button
          type="submit"
          className="inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0D8278]"
          style={{ background: '#0D8278', color: '#FFFFFF' }}
          disabled={busy}
        >
          {busy ? t('loading') : submitLabel}
        </button>
      </form>

      {afterFields ? <div className="mt-6">{afterFields}</div> : null}

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <Link
          to="/activate"
          className="font-bold underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0D8278]"
          style={{ color: '#0D8278' }}
        >
          Activate Account
        </Link>
        <Link
          to="/recovery"
          className="font-bold underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0D8278]"
          style={{ color: '#0D8278' }}
        >
          Recover Account
        </Link>
      </div>
    </PortalAuthLayout>
  );
}

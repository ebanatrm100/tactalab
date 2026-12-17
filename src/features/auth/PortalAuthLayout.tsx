import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../../components/home/BrandLogo';
import { InstitutionalFooter } from '../../components/home/InstitutionalFooter';
import type { PortalId } from '../../lib/portals';
import { PORTAL_ACCENTS, PORTAL_META } from './portalAuth';
import { useT } from '../../state/AppContext';

interface PortalAuthLayoutProps {
  portalId?: PortalId;
  badge?: string;
  title?: string;
  subtitle?: string;
  error?: string;
  status?: string;
  children: ReactNode;
  /** Layout variant. 'centered' keeps the existing single-column shell for all portals. */
  layout?: 'centered' | 'split';
  /** Optional brand/context panel content rendered beside the card when layout='split'. */
  asideContent?: ReactNode;
  /** Optional max width for the auth shell. */
  maxWidth?: '5xl' | '6xl';
}

export function PortalAuthLayout({
  portalId,
  badge,
  title,
  subtitle,
  error,
  status,
  children,
  layout = 'centered',
  asideContent,
  maxWidth = '5xl',
}: PortalAuthLayoutProps) {
  const t = useT();
  const meta = portalId ? PORTAL_META[portalId] : null;
  const accentSet = portalId ? PORTAL_ACCENTS[portalId] : null;
  const accent = accentSet?.accent ?? '#0D8278';
  const iconInk = accentSet?.iconInk ?? '#0D8278';
  const badgeBackground = accentSet?.iconTint ?? '#E6F5F3';
  const badgeColor = accentSet?.iconInk ?? accent;
  const backLinkColor = portalId === 'parent' ? '#8C5319' : accent;
  const displayBadge = badge ?? meta?.badge ?? 'TACTALAB';
  const displayTitle = title ?? meta?.title ?? 'TACTALAB';
  const displaySubtitle = subtitle ?? meta?.subtitle ?? '';
  const isSplit = layout === 'split';
  const widthClass = maxWidth === '6xl' ? 'max-w-6xl' : 'max-w-5xl';

  return (
    <div className="tactalab-canvas flex min-h-screen flex-col" style={{ background: '#E8F0F2', color: '#173344' }}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:font-bold focus:text-[#142E40]"
      >
        Skip to main content
      </a>
      <header style={{ background: '#142E40', color: '#FFFFFF' }} className="border-b border-[#C8D8DA]">
        <div className={`mx-auto flex w-full ${widthClass} flex-wrap items-center gap-3 px-4 py-4`}>
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-lg no-underline text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
            aria-label="TACTALAB — back to portal selection"
          >
            <BrandLogo variant="dark-surface" className="h-10 w-10" textClassName="text-xl" showSubtitle={false} />
            <span className="sr-only">TACTALAB</span>
          </Link>
          <span
            className="ml-auto inline-flex min-h-9 items-center rounded-full px-3 text-xs font-black tracking-[0.14em]"
            style={{ background: badgeBackground, color: badgeColor }}
          >
            {displayBadge}
          </span>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className={`mx-auto w-full ${widthClass} px-4 py-8 sm:px-6`}>
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-bold no-underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
          style={{ color: backLinkColor }}
        >
          ← Back to Portal Selection
        </Link>

        {isSplit ? (
          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            <aside
              aria-label="TACTALAB brand and context"
              className="rounded-2xl p-6 text-white shadow-xl"
              style={{ background: '#142E40', border: '1px solid #C8D8DA' }}
            >
              <BrandLogo variant="dark-surface" className="h-10 w-10" textClassName="text-xl" showSubtitle={false} />
              <p className="mt-4 text-xs font-black tracking-[0.14em]" style={{ color: '#62D5BC' }}>
                {displayBadge}
              </p>
              <p className="mt-2 text-sm sm:text-base" style={{ color: '#E8F6FA' }}>
                {displaySubtitle || 'Secure access to your TACTALAB workspace.'}
              </p>
              {asideContent ? <div className="mt-6">{asideContent}</div> : null}
            </aside>

            <section
              className="rounded-2xl border bg-white p-6 shadow-xl sm:p-8"
              style={{ background: '#FFFFFF', borderColor: '#C8D8DA', borderTop: `4px solid ${accent}` }}
            >
              <h1 className="text-2xl font-black sm:text-3xl" style={{ color: '#142E40' }}>
                {displayTitle}
              </h1>
              {displaySubtitle ? (
                <p className="mt-2 text-sm sm:text-base" style={{ color: '#425B69' }}>
                  {displaySubtitle}
                </p>
              ) : null}
              {renderAuthBody(error, status, children)}
            </section>
          </div>
        ) : (
          <section
            className="mt-4 rounded-2xl border bg-white p-6 shadow-xl sm:p-8"
            style={{ background: '#FFFFFF', borderColor: '#C8D8DA', borderTop: `4px solid ${accent}` }}
          >
            <h1 className="text-2xl font-black sm:text-3xl" style={{ color: '#142E40' }}>
              {displayTitle}
            </h1>
            {displaySubtitle ? (
              <p className="mt-2 text-sm sm:text-base" style={{ color: '#425B69' }}>
                {displaySubtitle}
              </p>
            ) : null}
            {renderAuthBody(error, status, children)}
          </section>
        )}
      </main>
      <InstitutionalFooter t={t} />
    </div>
  );
}

function renderAuthBody(error: string | undefined, status: string | undefined, children: ReactNode) {
  return (
    <>
      <div
        id="portal-auth-error"
        role="alert"
        aria-live="assertive"
        className={
          error
            ? 'mt-4 rounded-xl border px-4 py-3 text-sm font-semibold'
            : 'sr-only'
        }
        style={error ? { borderColor: '#C8D8DA', background: '#E8F0F2', color: '#142E40' } : undefined}
      >
        {error}
      </div>

      <div
        role="status"
        aria-live="polite"
        className={status ? 'mt-4 rounded-xl border px-4 py-3 text-sm' : 'sr-only'}
        style={status ? { borderColor: '#C8D8DA', background: '#E8F0F2', color: '#173344' } : undefined}
      >
        {status}
      </div>

      <div className="mt-6">{children}</div>
    </>
  );
}

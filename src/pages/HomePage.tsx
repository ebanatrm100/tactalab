import { useEffect, useState } from 'react';
import { AppHeader } from '../components/home/AppHeader';
import { InstitutionalFooter } from '../components/home/InstitutionalFooter';
import { PortalGrid } from '../components/home/PortalGrid';
import { HeroSection } from '../components/home/HeroSection';
import { A11yPanel } from '../components/A11yPanel';
import { LANG_LABEL, LANDING_LANGUAGES } from '../lib/landingLanguages';
import { useApp, useT } from '../state/AppContext';

export function HomePage() {
  const { a11y, setLocale, sessionUser } = useApp();
  const t = useT();
  const [a11yOpen, setA11yOpen] = useState(false);
  const [lang, setLang] = useState<string>(a11y.locale);

  useEffect(() => {
    setLang(a11y.locale);
  }, [a11y.locale]);

  useEffect(() => {
    if (a11yOpen) return;
    const root = document.documentElement;
    root.dataset.mode = 'portal';
    root.setAttribute('data-portal', 'public');
    return () => {
      delete root.dataset.portal;
      delete root.dataset.mode;
    };
  }, [a11yOpen]);

  const changeLanguage = (value: string) => {
    const option = LANDING_LANGUAGES.find((item) => item.value === value);
    if (option) setLocale(option.value);
  };

  return (
    <div className="home-portal flex min-h-screen flex-col bg-app-bg text-text-main">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-3 focus:font-bold focus:text-navy"
      >
        Skip to main content
      </a>

      <AppHeader
        lang={lang}
        onLanguage={changeLanguage}
        onOpenAccessibility={() => setA11yOpen(true)}
        t={t}
      />

      <main id="main-content" tabIndex={-1} className="flex-1">
        <HeroSection t={t} />

        <section id="portals" className="tactalab-canvas bg-app-bg-secondary px-4 py-12 sm:px-6">
          <div className="mx-auto w-full max-w-6xl">
            <div className="max-w-2xl">
              <p className="text-sm font-black uppercase tracking-[0.18em] text-teal">
                {t('portals')}
              </p>
              <h2 className="mt-2 text-3xl font-black text-navy">
                {t('choosePortalTitle')}
              </h2>
              <p className="mt-2 text-secondary">{t('choosePortalHint')}</p>
            </div>

            <div className="mt-8">
              <PortalGrid />
            </div>

            {sessionUser ? (
              <a
                href="/dashboard"
                className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-teal px-5 font-bold text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-gold"
              >
                Continue to Workspace
              </a>
            ) : null}
          </div>
        </section>

        <section className="bg-surface px-4 py-10 sm:px-6">
          <div className="mx-auto w-full max-w-6xl rounded-2xl border border-border bg-bg-soft p-6 sm:p-8">
            <h2 className="text-2xl font-black text-navy">{t('accessibilityStatementTitle')}</h2>
            <ul className="mt-3 grid gap-2 text-sm text-text-secondary sm:grid-cols-2">
              <li>{t('a11yOneLesson')}</li>
              <li>{t('a11yOffline')}</li>
              <li>{t('a11yWcag')}</li>
              <li>{t('a11yKeyboard')}</li>
            </ul>
          </div>
        </section>
      </main>

      <InstitutionalFooter t={t} />

      <A11yPanel open={a11yOpen} onClose={() => setA11yOpen(false)} />

      <p className="sr-only">
        Languages: {LANDING_LANGUAGES.map((option) => LANG_LABEL[option.value]).join(', ')}
      </p>
    </div>
  );
}

export default HomePage;
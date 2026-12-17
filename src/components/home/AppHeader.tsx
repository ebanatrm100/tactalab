import { useState } from 'react';
import { BrandLogo } from './BrandLogo';
import { LANG_LABEL, LANDING_LANGUAGES } from '../../lib/landingLanguages';

interface AppHeaderProps {
  lang: string;
  onLanguage: (value: string) => void;
  onOpenAccessibility: () => void;
  t: (key: string) => string;
}

export function AppHeader({ lang, onLanguage, onOpenAccessibility, t }: AppHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-[#D9E3E6] bg-[#142E40]/95 text-white backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <a
          href="/"
          className="flex items-center gap-2.5 rounded-lg no-underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
          aria-label={`${t('appName')} — back to portal selection`}
        >
          <BrandLogo variant="dark-surface" className="h-10 w-10" textClassName="text-xl" />
        </a>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label htmlFor="landing-language" className="sr-only">
            {t('language')}
          </label>
          <select
            id="landing-language"
            className="min-h-11 rounded-xl border border-[#D9E3E6] bg-surface px-3 text-base font-semibold text-[#203746]"
            value={lang}
            onChange={(event) => onLanguage(event.target.value)}
          >
            {LANDING_LANGUAGES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label} — {LANG_LABEL[option.value]}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#D9E3E6] bg-surface px-4 font-bold text-[#142E40] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
            onClick={onOpenAccessibility}
            aria-label={`${t('accessibility')} — ${t('openSettings')}`} aria-haspopup="dialog"
          >
            <span aria-hidden="true">♿</span>
            <span>{t('accessibility')}</span>
          </button>

          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#D9E3E6] bg-surface px-3 text-[#142E40] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B] md:hidden"
            aria-expanded={menuOpen}
            aria-controls="landing-nav"
            aria-label={menuOpen ? t('close') : 'Show navigation'}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span aria-hidden="true">{menuOpen ? '✕' : '☰'}</span>
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav id="landing-nav" aria-label="Main" className="border-t border-[#D9E3E6] bg-surface px-4 py-3 md:hidden">
          <a href="#portals" className="block rounded-lg px-2 py-3 font-semibold text-[#142E40]">
            {t('portals')}
          </a>
          <a href="#accessibility" className="block rounded-lg px-2 py-3 font-semibold text-[#142E40]">
            {t('accessibilityStatement')}
          </a>
        </nav>
      ) : null}
    </header>
  );
}
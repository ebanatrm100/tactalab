import type { Locale } from '../types';

export interface LanguageOption {
  value: Locale;
  label: string;
  native: string;
}

/** All languages understood by the Locale type (kept for compatibility). */
export const ALL_LANGUAGES: LanguageOption[] = [
  { value: 'en', label: 'EN', native: 'English' },
  { value: 'rw', label: 'RW', native: 'Ikinyarwanda' },
  { value: 'fr', label: 'FR', native: 'Français' },
  { value: 'sw', label: 'SW', native: 'Kiswahili' },
  { value: 'ha', label: 'HA', native: 'Hausa' },
  { value: 'ar', label: 'AR', native: 'العربية' },
];

/** Languages with complete, verified UI translations. */
export const VERIFIED_LANGUAGES: LanguageOption[] = [
  { value: 'en', label: 'EN', native: 'English' },
  { value: 'rw', label: 'RW', native: 'Ikinyarwanda' },
];

/** Primary header switcher exposes only verified, complete languages. */
export const LANDING_LANGUAGES: LanguageOption[] = VERIFIED_LANGUAGES;

/** Backwards-compatible aliases. */
export const PRIMARY_LANGUAGES = VERIFIED_LANGUAGES;
export const VERIFIED_LOCALES = VERIFIED_LANGUAGES.map((option) => option.value);

/** Experimental or incomplete locales kept out of the primary switcher. */
export const EXPERIMENTAL_LANGUAGES: LanguageOption[] = ALL_LANGUAGES.filter(
  (option) => !VERIFIED_LOCALES.includes(option.value),
);

export const LANG_LABEL: Record<Locale, string> = {
  en: 'English',
  rw: 'Kinyarwanda',
  fr: 'Français',
  sw: 'Kiswahili',
  ha: 'Hausa',
  ar: 'العربية',
};

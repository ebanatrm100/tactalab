import type { Locale } from '../types';

export interface LanguageOption {
  value: Locale;
  label: string;
  native: string;
}

/** The six languages the app supports, in a stable order. */
export const LANDING_LANGUAGES: LanguageOption[] = [
  { value: 'en', label: 'EN', native: 'English' },
  { value: 'rw', label: 'RW', native: 'Ikinyarwanda' },
  { value: 'fr', label: 'FR', native: 'Français' },
  { value: 'sw', label: 'SW', native: 'Kiswahili' },
  { value: 'ha', label: 'HA', native: 'Hausa' },
  { value: 'ar', label: 'AR', native: 'العربية' },
];

export const LANG_LABEL: Record<Locale, string> = {
  en: 'English',
  rw: 'Kinyarwanda',
  fr: 'Français',
  sw: 'Kiswahili',
  ha: 'Hausa',
  ar: 'العربية',
};
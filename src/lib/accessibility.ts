// WCAG 2.2 contrast helpers used by accessibility audits and tests.

export const WCAG_AA_TEXT_CONTRAST = 4.5;
export const WCAG_AAA_TEXT_CONTRAST = 7;

export interface ReadingThemeContrast {
  foreground: string;
  background: string;
}

export const READING_THEMES: Record<string, ReadingThemeContrast> = {
  standard: { foreground: '#203746', background: '#F3F7F7' },
  'low-vision-dark': { foreground: '#FFFFFF', background: '#000000' },
  'low-vision-light': { foreground: '#000000', background: '#FFFFFF' },
  'warm-paper': { foreground: '#1E242B', background: '#FAF5E4' },
};

export const BRAND_CONTRAST_PAIRS: Array<[string, string]> = [
  ['#142E40', '#FFFFFF'],
  ['#0D8278', '#FFFFFF'],
  ['#FFE600', '#000000'],
];

function channelToLinear(value: number): number {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.trim().replace(/^#/, '');
  const normalized =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const r = parseInt(normalized.slice(0, 2), 16);
  const g = parseInt(normalized.slice(2, 4), 16);
  const b = parseInt(normalized.slice(4, 6), 16);
  return { r: Number.isNaN(r) ? 0 : r, g: Number.isNaN(g) ? 0 : g, b: Number.isNaN(b) ? 0 : b };
}

export function relativeLuminance(color: string): number {
  const { r, g, b } = hexToRgb(color);
  return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b);
}

export function contrastRatio(foreground: string, background: string): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function exceedsWcagAA(foreground: string, background: string, minimum: number = WCAG_AA_TEXT_CONTRAST): boolean {
  return contrastRatio(foreground, background) >= minimum;
}

export function readingThemeContrast(theme: string): number {
  const entry = READING_THEMES[theme];
  if (!entry) return 0;
  return contrastRatio(entry.foreground, entry.background);
}

export function allReadingThemesPassAA(minimum: number = WCAG_AA_TEXT_CONTRAST): boolean {
  return Object.keys(READING_THEMES).every((theme) => readingThemeContrast(theme) >= minimum);
}

// Aliases for compatibility with possible import names.
export const getContrastRatio = contrastRatio;
export const wcagContrastRatio = contrastRatio;
export const calculateContrastRatio = contrastRatio;
export const getWcagContrastRatio = contrastRatio;
export const contrast = contrastRatio;
// @ts-nocheck
import { describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  contrastRatio,
  READING_THEMES,
  BRAND_CONTRAST_PAIRS,
} from './accessibilityAndPerf';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../..');

describe('Phase 12 WCAG 2.2 contrast', () => {
  it('keeps all four reading themes above the 4.5:1 AA minimum', () => {
    for (const theme of ['standard', 'low-vision-dark', 'low-vision-light', 'warm-paper']) {
      const { foreground, background } = READING_THEMES[theme];
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps brand colour pairs above the 4.5:1 AA minimum', () => {
    const pairs: Array<[string, string]> = [
      ['#142E40', '#FFFFFF'],
      ['#0D8278', '#FFFFFF'],
      ['#FFE600', '#000000'],
    ];
    for (const [foreground, background] of pairs) {
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('exposes the documented brand pairs', () => {
    expect(BRAND_CONTRAST_PAIRS).toEqual([
      ['#142E40', '#FFFFFF'],
      ['#0D8278', '#FFFFFF'],
      ['#FFE600', '#000000'],
    ]);
  });
});

describe('Phase 12 skip-to-main targets', () => {
  for (const relativePath of [
    'src/pages/HomePage.tsx',
    'src/features/auth/PortalAuthLayout.tsx',
    'src/components/Shell.tsx',
  ]) {
    it(`${relativePath} contains a #main-content skip target`, async () => {
      const source = await fs.readFile(path.resolve(projectRoot, relativePath), 'utf8');
      expect(source).toContain('#main-content');
      expect(source).toContain('main-content');
    });
  }
});
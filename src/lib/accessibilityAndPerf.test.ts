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

  it('keeps portal accent text/icon colours above AA on white', () => {
    for (const color of ['#142E40', '#0D8278', '#1D4E89', '#0F5C6E', '#8C5319']) {
      expect(contrastRatio(color, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps white on navy and navy on white above 13:1', () => {
    expect(contrastRatio('#FFFFFF', '#142E40')).toBeGreaterThan(13);
    expect(contrastRatio('#142E40', '#FFFFFF')).toBeGreaterThan(13);
  });

  it('keeps luminous sky-blue brand text above AAA on navy and AA on white', () => {
    expect(contrastRatio('#7CE8FF', '#142E40')).toBeGreaterThan(9);
    expect(contrastRatio('#0B6E99', '#FFFFFF')).toBeGreaterThan(5);
  });

  it('keeps portal accent colours above AA on their soft tint backgrounds', () => {
    const pairs: Array<[string, string]> = [
      ['#142E40', '#EBF1F5'],
      ['#1D4E89', '#EAF1FA'],
      ['#0F5C6E', '#E7F4F6'],
      ['#8C5319', '#FDF6EA'],
    ];
    for (const [foreground, background] of pairs) {
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio('#0D8278', '#E6F5F3')).toBeGreaterThanOrEqual(3);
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

describe('Phase 5 TACTA auth accessibility', () => {
  it('PortalAuthLayout keeps a skip link and main landmark', async () => {
    const source = await fs.readFile(
      path.resolve(projectRoot, 'src/features/auth/PortalAuthLayout.tsx'),
      'utf8',
    );
    expect(source).toContain('Skip to main content');
    expect(source).toContain('id="main-content"');
    expect(source).toContain('tabIndex={-1}');
  });

  it('PortalCredentialForm password toggle is accessible', async () => {
    const source = await fs.readFile(
      path.resolve(projectRoot, 'src/features/auth/PortalCredentialForm.tsx'),
      'utf8',
    );
    expect(source).toContain('type="button"');
    expect(source).toContain('aria-pressed={showPassword}');
    expect(source).toContain('aria-label={showPassword ? \'Hide password\' : \'Show password\'}');
    expect(source).toContain('min-w-11');
  });

  it('TactaPortalEntry uses the split layout', async () => {
    const source = await fs.readFile(
      path.resolve(projectRoot, 'src/features/auth/TactaPortalEntry.tsx'),
      'utf8',
    );
    expect(source).toContain('layout="split"');
    expect(source).toContain('First-time developer activation');
  });

  it('TactaActivationPage uses the split layout and a back link', async () => {
    const source = await fs.readFile(
      path.resolve(projectRoot, 'src/pages/TactaActivationPage.tsx'),
      'utf8',
    );
    expect(source).toContain('layout="split"');
    expect(source).toContain('Back to TACTA Sign In');
    expect(source).toContain('role="status"');
  });

  it('keeps navy-on-mint brand contrast above AA', () => {
    expect(contrastRatio('#142E40', '#62D5BC')).toBeGreaterThanOrEqual(4.5);
  });
});
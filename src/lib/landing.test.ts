import { describe, expect, it } from 'vitest';
import { PORTALS } from '../components/home/PortalGrid';
import { prefersReducedMotion } from './reducedMotion';

describe('portal metadata', () => {
  it('lists the five portals in the specified order', () => {
    expect(PORTALS.map((portal) => portal.key)).toEqual([
      'school',
      'student',
      'organization',
      'tacta',
      'parent',
    ]);
  });

  it('keeps the exact portal labels and actions', () => {
    expect(PORTALS.map((portal) => portal.title)).toEqual([
      'SCHOOL',
      'STUDENT',
      'EDUCATION ORGANIZATIONS',
      'TACTA',
      'PARENTS & CAREGIVERS',
    ]);
    expect(PORTALS.map((portal) => portal.action)).toEqual([
      'Enter School Portal',
      'Enter Student Portal',
      'Enter Organization Portal',
      'Enter Developer Portal',
      'Enter Family Portal',
    ]);
  });

  it('routes each portal to its login target', () => {
    expect(PORTALS.map((portal) => portal.href)).toEqual([
      '/login?portal=school',
      '/login?portal=student',
      '/login?portal=organization',
      '/login?portal=tacta',
      '/login?portal=parent',
    ]);
  });

  it('gives the parents card the full-width layout class', () => {
    expect(PORTALS[4].fullWidth).toBe(true);
    expect(PORTALS.slice(0, 4).every((portal) => !portal.fullWidth)).toBe(true);
  });

  it('does not leak private data into portal metadata', () => {
    const serialised = JSON.stringify(PORTALS);
    expect(serialised).not.toMatch(/@|password|student_id|STUDENT ID/i);
  });
});

describe('prefersReducedMotion', () => {
  it('returns false when window or matchMedia is unavailable', () => {
    const originalWindow = globalThis.window;
    const originalMatchMedia = originalWindow?.matchMedia;
    // @ts-expect-error testing the SSR-safe branch
    delete globalThis.window;

    expect(prefersReducedMotion()).toBe(false);

    if (originalWindow) globalThis.window = originalWindow;
    if (originalMatchMedia) originalWindow.matchMedia = originalMatchMedia;
  });

  it('returns true when the user asks for reduced motion', () => {
    const originalWindow = globalThis.window;
    globalThis.window = {
      matchMedia: (query: string) => ({
        matches: query.includes('reduce'),
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }),
    } as unknown as Window & typeof globalThis;

    expect(prefersReducedMotion()).toBe(true);

    globalThis.window = originalWindow;
  });

  it('returns false when the user allows motion', () => {
    const originalWindow = globalThis.window;
    globalThis.window = {
      matchMedia: (query: string) => ({
        matches: false,
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }),
    } as unknown as Window & typeof globalThis;

    expect(prefersReducedMotion()).toBe(false);

    globalThis.window = originalWindow;
  });
});
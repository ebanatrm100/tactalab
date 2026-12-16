// @ts-nocheck
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { getRoleFeatures, ROLE_FEATURES } from './roleFeatures';
import { VERIFIED_LANGUAGES, LANDING_LANGUAGES, EXPERIMENTAL_LANGUAGES } from './landingLanguages';
import {
  fetchKinyarwandaVoice,
  NativeTtsUnavailableError,
  requestKinyarwandaVoice,
  NATIVE_KINYARWANDA_UNAVAILABLE_MESSAGE,
} from './kinyarwandaTts';

describe('Phase 10 role feature mapping', () => {
  it('gives each role group only its designated workspace tools', () => {
    expect(getRoleFeatures('student')).toContain('/lessons');
    expect(getRoleFeatures('student')).not.toContain('/studio');
    expect(getRoleFeatures('student')).not.toContain('/audit');

    expect(getRoleFeatures('teacher')).toContain('/studio');
    expect(getRoleFeatures('teacher')).toContain('/exams');
    expect(getRoleFeatures('teacher')).not.toContain('/audit');

    expect(getRoleFeatures('director')).toContain('/portal/school/admin');
    expect(getRoleFeatures('director')).toContain('/licensing');
    expect(getRoleFeatures('sneco')).toContain('/audit');

    expect(getRoleFeatures('parent')).toContain('/portal/parent/workspace');
    expect(getRoleFeatures('parent')).not.toContain('/studio');

    expect(getRoleFeatures('org_admin')).toContain('/portal/organization/workspace');
    expect(getRoleFeatures('org_admin')).toContain('/impact');
    expect(getRoleFeatures('org_member')).toContain('/portal/organization/workspace');
    expect(getRoleFeatures('org_member')).toContain('/impact');

    expect(getRoleFeatures('developer')).toContain('/portal/tacta/workspace');
    expect(getRoleFeatures('developer')).toContain('/audit');
    expect(getRoleFeatures('developer')).toContain('/impact');
    expect(getRoleFeatures('developer')).not.toContain('/portal/school');

    expect(getRoleFeatures('director')).toContain('/studio');
    expect(getRoleFeatures('director')).toContain('/students');

    const groups: Array<keyof typeof ROLE_FEATURES> = [
      'student',
      'teacher',
      'director',
      'sneco',
      'parent',
      'org_admin',
      'org_member',
      'developer',
    ];
    for (const group of groups) {
      expect(Array.isArray(ROLE_FEATURES[group])).toBe(true);
    }
  });
});

describe('Phase 10 verified languages', () => {
  it('exposes only complete, verified languages in the primary switcher', () => {
    const values = LANDING_LANGUAGES.map((option) => option.value);
    expect(values).toEqual(['en', 'rw']);
    expect(VERIFIED_LANGUAGES.map((option) => option.value)).toEqual(['en', 'rw']);
    expect(EXPERIMENTAL_LANGUAGES.map((option) => option.value)).not.toContain('en');
    expect(EXPERIMENTAL_LANGUAGES.map((option) => option.value)).not.toContain('rw');
    expect(EXPERIMENTAL_LANGUAGES.map((option) => option.value)).toContain('ha');
    expect(EXPERIMENTAL_LANGUAGES.map((option) => option.value)).toContain('ar');
    expect(EXPERIMENTAL_LANGUAGES.map((option) => option.value)).toContain('sw');
  });
});

describe('Phase 10 Kinyarwanda TTS honesty', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ error: 'native-tts-unavailable' }), { status: 503 })) as any;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('does not silently fall back to English Web Speech when native audio is unavailable', async () => {
    await expect(
      fetchKinyarwandaVoice({ text: 'Muraho', lessonId: 'lesson-1', paragraphIndex: 0 }),
    ).rejects.toBeInstanceOf(NativeTtsUnavailableError);

    const result = await requestKinyarwandaVoice({ text: 'Muraho', lessonId: 'lesson-1', paragraphIndex: 0 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.nativeAudioUnavailable).toBe(true);
      expect(result.message).toBe(NATIVE_KINYARWANDA_UNAVAILABLE_MESSAGE);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { sanitizeText, splitSentences, toEasyRead } from './adapt';

describe('adapt', () => {
  it('trims and caps text', () => {
    expect(sanitizeText('  hello  world  ')).toBe('hello  world');
  });

  it('splits sentences', () => {
    expect(splitSentences('One. Two! Three?')).toHaveLength(3);
  });

  it('creates easy-read chunks', () => {
    const chunks = toEasyRead('Water is important. It helps plants grow.', 'en');
    expect(chunks.length).toBeGreaterThan(0);
  });
});

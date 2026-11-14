import { describe, expect, it } from 'vitest';
import { brailleCells, textToBraille } from './braille';

describe('braille', () => {
  it('converts basic letters', () => {
    expect(textToBraille('ab')).toBe('⠁⠃');
  });

  it('counts cells', () => {
    expect(brailleCells('abc').length).toBe(3);
  });

  it('preserves newlines', () => {
    expect(textToBraille('a\nb')).toContain('\n');
  });
});

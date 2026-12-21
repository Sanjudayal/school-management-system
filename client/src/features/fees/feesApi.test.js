import { describe, expect, it } from 'vitest';
import { paiseToRupees, rupeesToPaise } from './feesApi.js';

describe('fee monetary conversion', () => {
  it('converts rupees to integer paise without floating point arithmetic', () => {
    expect(rupeesToPaise('1500.25')).toBe(150025);
    expect(rupeesToPaise('0.01')).toBe(1);
  });

  it('rejects malformed and excessive precision values', () => {
    expect(() => rupeesToPaise('1.001')).toThrow();
    expect(() => rupeesToPaise('abc')).toThrow();
    expect(() => rupeesToPaise('1000000.01')).toThrow();
  });

  it('formats paise consistently in INR rupee notation', () => {
    expect(paiseToRupees(150025)).toBe('1,500.25');
  });
});

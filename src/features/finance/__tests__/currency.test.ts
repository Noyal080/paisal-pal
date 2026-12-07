import { describe, expect, it } from 'vitest';
import {
  formatNepaliInteger,
  formatNpr,
  fromNepaliDigits,
  parseAmountToPaisa,
  toNepaliDigits,
} from '../currency';

describe('NPR Currency & Integer Paisa Utilities', () => {
  it('converts strings to exact integer paisa without float drift', () => {
    expect(parseAmountToPaisa('19.99')).toBe(1999);
    expect(parseAmountToPaisa('1,25,000.50')).toBe(12500050);
    expect(parseAmountToPaisa('NPR 100,000.05')).toBe(10000005);
    expect(parseAmountToPaisa('Rs. 450')).toBe(45000);
    expect(parseAmountToPaisa('NRs. 0.75')).toBe(75);
    expect(parseAmountToPaisa('रु १,२५०.५०')).toBe(125050);
    expect(parseAmountToPaisa('10.996')).toBe(1100);
    expect(parseAmountToPaisa('not-a-number')).toBeNull();
    expect(parseAmountToPaisa('')).toBeNull();
  });

  it('formats Nepali South-Asian lakh/crore comma groupings accurately', () => {
    expect(formatNepaliInteger(0)).toBe('0');
    expect(formatNepaliInteger(950)).toBe('950');
    expect(formatNepaliInteger(1250)).toBe('1,250');
    expect(formatNepaliInteger(125000)).toBe('1,25,000');
    expect(formatNepaliInteger(12345678)).toBe('1,23,45,678');
  });

  it('formats NPR with signs, decimals, compact units, and Nepali digits', () => {
    expect(formatNpr(12500050)).toBe('Rs. 1,25,000.50');
    expect(formatNpr(12500000, { trimZeroDecimals: true })).toBe(
      'Rs. 1,25,000'
    );
    expect(formatNpr(-45000, { trimZeroDecimals: true })).toBe('-Rs. 450');
    expect(formatNpr(500000, { showSign: true, trimZeroDecimals: true })).toBe(
      '+Rs. 5,000'
    );
    expect(formatNpr(12500000, { compact: true })).toBe('Rs. 1.25 L');
    expect(formatNpr(125000, { nepaliDigits: true })).toBe('रु १,२५०.००');
  });

  it('converts between Latin and Devanagari numerals cleanly', () => {
    expect(toNepaliDigits('2083-08-20')).toBe('२०८३-०८-२०');
    expect(fromNepaliDigits('२०८३-०८-२०')).toBe('2083-08-20');
  });
});

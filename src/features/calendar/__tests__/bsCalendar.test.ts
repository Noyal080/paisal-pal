import { describe, expect, it } from 'vitest';
import {
  adDateToUtcTimestamp,
  adToBs,
  bsDateToUtcTimestamp,
  bsToAd,
  formatDateForMode,
  getDaysInBsMonth,
  getMonthBoundsUtc,
  getTrailingMonthBounds,
  shiftMonthPeriod,
  timestampToAd,
  timestampToBs,
} from '../bsCalendar';

describe('AD <-> BS Calendar Engine (Offline)', () => {
  it('accurately converts known landmark AD/BS dates', () => {
    // 2026-12-05 AD -> 2083 Mangsir 19/20 BS (verify exact round-trip)
    const bs = adToBs({ year: 2026, month: 12, day: 5 });
    expect(bs.year).toBe(2083);
    expect(bs.month).toBe(8); // Mangsir
    expect(bsToAd(bs)).toEqual({ year: 2026, month: 12, day: 5 });

    // Baisakh 1, 2081 BS = April 13, 2024 AD
    expect(bsToAd({ year: 2081, month: 1, day: 1 })).toEqual({
      year: 2024,
      month: 4,
      day: 13,
    });
    expect(adToBs({ year: 2024, month: 4, day: 13 })).toEqual({
      year: 2081,
      month: 1,
      day: 1,
    });
  });

  it('maintains exact round-trip fidelity across years 2000..2033 AD', () => {
    for (let year = 2000; year <= 2033; year++) {
      const sampleDates = [
        { year, month: 1, day: 1 },
        { year, month: 4, day: 14 },
        { year, month: 7, day: 16 },
        { year, month: 10, day: 18 },
        { year, month: 12, day: 31 },
      ];
      for (const ad of sampleDates) {
        const bs = adToBs(ad);
        const backToAd = bsToAd(bs);
        expect(backToAd).toEqual(ad);
      }
    }
  });

  it('handles 32-day BS months and exact month UTC boundaries in Nepal Time (+05:45)', () => {
    const daysJestha2083 = getDaysInBsMonth(2083, 2);
    expect(daysJestha2083).toBeGreaterThanOrEqual(29);
    expect(daysJestha2083).toBeLessThanOrEqual(32);

    const bounds = getMonthBoundsUtc('BS', 2083, 8); // Mangsir 2083
    expect(bounds.label).toBe('Mangsir 2083 BS');

    // First millisecond of Mangsir 1, 2083 NPT
    expect(timestampToBs(bounds.startMs)).toEqual({
      year: 2083,
      month: 8,
      day: 1,
    });
    // 1 ms before startMs belongs to Kartik (month 7)
    expect(timestampToBs(bounds.startMs - 1).month).toBe(7);

    // Final millisecond of Mangsir 2083 NPT
    expect(timestampToBs(bounds.endMs)).toEqual({
      year: 2083,
      month: 8,
      day: bounds.daysInMonth,
    });
    // 1 ms after endMs belongs to Poush 1 (month 9, day 1)
    expect(timestampToBs(bounds.endMs + 1)).toEqual({
      year: 2083,
      month: 9,
      day: 1,
    });
  });

  it('respects UTC+05:45 midnight boundary regardless of host timezone', () => {
    // 2026-12-05T18:15:00Z is exactly 2026-12-06T00:00:00+05:45 NPT
    const nptMidnightDec6 = Date.UTC(2026, 11, 5, 18, 15, 0, 0);
    expect(timestampToAd(nptMidnightDec6)).toEqual({
      year: 2026,
      month: 12,
      day: 6,
    });
    expect(timestampToAd(nptMidnightDec6 - 1)).toEqual({
      year: 2026,
      month: 12,
      day: 5,
    });
  });

  it('shifts month periods across year boundaries accurately and clamps BS bounds', () => {
    expect(shiftMonthPeriod({ year: 2083, month: 12 }, 1, 'BS')).toEqual({
      year: 2084,
      month: 1,
    });
    expect(shiftMonthPeriod({ year: 2083, month: 1 }, -1, 'BS')).toEqual({
      year: 2082,
      month: 12,
    });
    expect(shiftMonthPeriod({ year: 2090, month: 12 }, 1, 'BS')).toEqual({
      year: 2090,
      month: 12,
    });
    expect(shiftMonthPeriod({ year: 2026, month: 1 }, -2, 'AD')).toEqual({
      year: 2025,
      month: 11,
    });
  });

  it('formats AD and BS dates in English and Nepali script', () => {
    const ts = bsDateToUtcTimestamp({ year: 2083, month: 8, day: 19 }, 10, 30);
    expect(formatDateForMode(ts, 'BS')).toBe('19 Mangsir 2083');
    expect(formatDateForMode(ts, 'BS', { nepaliDigits: true })).toBe(
      '१९ मंसिर २०८३'
    );

    const adTs = adDateToUtcTimestamp({ year: 2026, month: 12, day: 5 }, 10, 0);
    expect(formatDateForMode(adTs, 'AD', { compact: true })).toBe(
      '5 Dec 2026'
    );
  });

  it('builds contiguous trailing month buckets across year boundaries for AD and BS', () => {
    const bsBuckets = getTrailingMonthBounds('BS', 2083, 2, 6);
    expect(bsBuckets).toHaveLength(6);
    expect(bsBuckets.map((b) => `${b.year}-${b.month}`)).toEqual([
      '2082-9',
      '2082-10',
      '2082-11',
      '2082-12',
      '2083-1',
      '2083-2',
    ]);
    // Contiguous without gaps or overlaps (next.startMs === prev.endMs + 1)
    for (let i = 1; i < bsBuckets.length; i++) {
      expect(bsBuckets[i].startMs).toBe(bsBuckets[i - 1].endMs + 1);
    }

    const adBuckets = getTrailingMonthBounds('AD', 2026, 2, 4);
    expect(adBuckets.map((b) => b.axisLabel)).toEqual([
      'Nov',
      'Dec',
      'Jan',
      'Feb',
    ]);
    for (let i = 1; i < adBuckets.length; i++) {
      expect(adBuckets[i].startMs).toBe(adBuckets[i - 1].endMs + 1);
    }
  });
});

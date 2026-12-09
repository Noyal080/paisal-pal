import NepaliDate, { dateConfigMap } from 'nepali-date-converter';
import { toNepaliDigits } from '../finance/currency';

export type CalendarMode = 'AD' | 'BS';

export interface CalendarDate {
  year: number;
  /** 1-indexed month (1..12) */
  month: number;
  /** 1-indexed day (1..32) */
  day: number;
}

export interface MonthPeriod {
  year: number;
  /** 1-indexed month (1..12) */
  month: number;
}

export interface MonthBounds {
  startMs: number;
  endMs: number;
  daysInMonth: number;
  label: string;
  shortLabel: string;
}

export interface TrailingMonthBucket extends MonthBounds {
  year: number;
  month: number;
  axisLabel: string;
}

/** Nepal Standard Time is UTC+05:45 (345 minutes ahead of UTC, no DST). */
export const NPT_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;
export const MIN_BS_YEAR = 2000;
export const MAX_BS_YEAR = 2090;

export const BS_MONTH_KEYS = [
  'Baisakh',
  'Jestha',
  'Asar',
  'Shrawan',
  'Bhadra',
  'Aswin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
] as const;

export const BS_MONTH_NAMES_EN = [
  'Baisakh',
  'Jestha',
  'Ashadh',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
] as const;

export const BS_MONTH_SHORT_EN = [
  'Bai',
  'Jes',
  'Ash',
  'Shr',
  'Bha',
  'Asw',
  'Kar',
  'Man',
  'Pou',
  'Mag',
  'Fal',
  'Cha',
] as const;

export const BS_MONTH_NAMES_NP = [
  'वैशाख',
  'जेठ',
  'असार',
  'साउन',
  'भदौ',
  'असोज',
  'कात्तिक',
  'मंसिर',
  'पुस',
  'माघ',
  'फागुन',
  'चैत',
] as const;

export const AD_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const AD_MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** Extracts the calendar date in Nepal Standard Time (UTC+05:45) from a UTC timestamp. */
export function timestampToAd(timestampMs: number): CalendarDate {
  const npt = new Date(timestampMs + NPT_OFFSET_MS);
  return {
    year: npt.getUTCFullYear(),
    month: npt.getUTCMonth() + 1,
    day: npt.getUTCDate(),
  };
}

/** Converts an AD calendar date + Nepal Standard Time clock values to a UTC epoch timestamp. */
export function adDateToUtcTimestamp(
  ad: CalendarDate,
  hour = 0,
  minute = 0,
  second = 0,
  ms = 0
): number {
  return (
    Date.UTC(ad.year, ad.month - 1, ad.day, hour, minute, second, ms) -
    NPT_OFFSET_MS
  );
}

/** Converts a Gregorian (AD) date (1-indexed month) to Bikram Sambat (BS) date (1-indexed month). */
export function adToBs(ad: CalendarDate): CalendarDate {
  // Use local noon to avoid any host DST or midnight shift inside Date arithmetic
  const nd = new NepaliDate(new Date(ad.year, ad.month - 1, ad.day, 12, 0, 0));
  const bs = nd.getBS();
  return {
    year: bs.year,
    month: bs.month + 1,
    day: bs.date,
  };
}

/** Converts a Bikram Sambat (BS) date (1-indexed month) to Gregorian (AD) date (1-indexed month). */
export function bsToAd(bs: CalendarDate): CalendarDate {
  const nd = new NepaliDate(bs.year, bs.month - 1, bs.day);
  const ad = nd.getAD();
  return {
    year: ad.year,
    month: ad.month + 1,
    day: ad.date,
  };
}

export function timestampToBs(timestampMs: number): CalendarDate {
  return adToBs(timestampToAd(timestampMs));
}

export function bsDateToUtcTimestamp(
  bs: CalendarDate,
  hour = 0,
  minute = 0,
  second = 0,
  ms = 0
): number {
  const ad = bsToAd(bs);
  return adDateToUtcTimestamp(ad, hour, minute, second, ms);
}

export function getDaysInAdMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getDaysInBsMonth(year: number, month: number): number {
  const yearEntry = dateConfigMap[String(year)];
  const key = BS_MONTH_KEYS[month - 1];
  if (yearEntry && key) {
    return yearEntry[key];
  }
  return 30;
}

export function getCurrentPeriod(
  mode: CalendarMode,
  nowMs: number = Date.now()
): MonthPeriod {
  const d = mode === 'BS' ? timestampToBs(nowMs) : timestampToAd(nowMs);
  return { year: d.year, month: d.month };
}

export function shiftMonthPeriod(
  period: MonthPeriod,
  deltaMonths: number,
  mode?: CalendarMode
): MonthPeriod {
  const totalMonths = period.year * 12 + (period.month - 1) + deltaMonths;
  let year = Math.floor(totalMonths / 12);
  let month = ((totalMonths % 12) + 12) % 12 + 1;

  if (mode === 'BS') {
    if (year < MIN_BS_YEAR) {
      year = MIN_BS_YEAR;
      month = 1;
    } else if (year > MAX_BS_YEAR) {
      year = MAX_BS_YEAR;
      month = 12;
    }
  }
  return { year, month };
}

/**
 * Returns exact UTC [startMs, endMs] boundaries covering the full AD or BS month
 * in Nepal Standard Time (00:00:00.000 NPT of Day 1 through 23:59:59.999 NPT of final day).
 */
export function getMonthBoundsUtc(
  mode: CalendarMode,
  year: number,
  month: number,
  options: { nepaliDigits?: boolean } = {}
): MonthBounds {
  const { nepaliDigits = false } = options;

  if (mode === 'BS') {
    const daysInMonth = getDaysInBsMonth(year, month);
    const startMs = bsDateToUtcTimestamp({ year, month, day: 1 }, 0, 0, 0, 0);
    const endMs = bsDateToUtcTimestamp(
      { year, month, day: daysInMonth },
      23,
      59,
      59,
      999
    );
    const monthName = nepaliDigits
      ? BS_MONTH_NAMES_NP[month - 1]
      : BS_MONTH_NAMES_EN[month - 1];
    const yearStr = nepaliDigits ? toNepaliDigits(year) : String(year);
    const shortName = BS_MONTH_SHORT_EN[month - 1];
    return {
      startMs,
      endMs,
      daysInMonth,
      label: `${monthName} ${yearStr} BS`,
      shortLabel: `${shortName} ${year}`,
    };
  }

  const daysInMonth = getDaysInAdMonth(year, month);
  const startMs = adDateToUtcTimestamp({ year, month, day: 1 }, 0, 0, 0, 0);
  const endMs = adDateToUtcTimestamp(
    { year, month, day: daysInMonth },
    23,
    59,
    59,
    999
  );
  const monthName = AD_MONTH_NAMES[month - 1];
  const shortName = AD_MONTH_SHORT[month - 1];
  const yearStr = nepaliDigits ? toNepaliDigits(year) : String(year);

  return {
    startMs,
    endMs,
    daysInMonth,
    label: `${monthName} ${yearStr}`,
    shortLabel: `${shortName} ${year}`,
  };
}

export function formatDateForMode(
  timestampMs: number,
  mode: CalendarMode,
  options: { nepaliDigits?: boolean; includeYear?: boolean; compact?: boolean } = {}
): string {
  const { nepaliDigits = false, includeYear = true, compact = false } = options;

  if (mode === 'BS') {
    const bs = timestampToBs(timestampMs);
    const monthName = nepaliDigits
      ? BS_MONTH_NAMES_NP[bs.month - 1]
      : compact
        ? BS_MONTH_SHORT_EN[bs.month - 1]
        : BS_MONTH_NAMES_EN[bs.month - 1];
    const dayStr = nepaliDigits ? toNepaliDigits(bs.day) : String(bs.day);
    const yearStr = nepaliDigits ? toNepaliDigits(bs.year) : String(bs.year);
    return includeYear
      ? `${dayStr} ${monthName} ${yearStr}`
      : `${dayStr} ${monthName}`;
  }

  const ad = timestampToAd(timestampMs);
  const monthName = compact
    ? AD_MONTH_SHORT[ad.month - 1]
    : AD_MONTH_NAMES[ad.month - 1];
  const dayStr = nepaliDigits ? toNepaliDigits(ad.day) : String(ad.day);
  const yearStr = nepaliDigits ? toNepaliDigits(ad.year) : String(ad.year);
  return includeYear
    ? `${dayStr} ${monthName} ${yearStr}`
    : `${dayStr} ${monthName}`;
}

export function formatDateKey(timestampMs: number, mode: CalendarMode): string {
  const d = mode === 'BS' ? timestampToBs(timestampMs) : timestampToAd(timestampMs);
  return `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
}

export function getDualDateSummary(
  timestampMs: number,
  nepaliDigits = false
): { ad: string; bs: string } {
  return {
    ad: formatDateForMode(timestampMs, 'AD', { compact: true, nepaliDigits }),
    bs: formatDateForMode(timestampMs, 'BS', { compact: true, nepaliDigits }),
  };
}

/**
 * Returns `count` consecutive monthly UTC bounds ending at `(year, month)` in
 * chronological order (oldest -> newest) for both AD and BS calendars.
 */
export function getTrailingMonthBounds(
  mode: CalendarMode,
  year: number,
  month: number,
  count = 6,
  options: { nepaliDigits?: boolean } = {}
): TrailingMonthBucket[] {
  const { nepaliDigits = false } = options;
  const safeCount = Math.max(1, Math.min(24, Math.floor(count)));
  const buckets: TrailingMonthBucket[] = [];

  for (let offset = -(safeCount - 1); offset <= 0; offset++) {
    const p = shiftMonthPeriod({ year, month }, offset, mode);
    const bounds = getMonthBoundsUtc(mode, p.year, p.month, { nepaliDigits });
    const axisLabel =
      mode === 'BS'
        ? nepaliDigits
          ? BS_MONTH_NAMES_NP[p.month - 1]
          : BS_MONTH_SHORT_EN[p.month - 1]
        : AD_MONTH_SHORT[p.month - 1];
    buckets.push({
      ...bounds,
      year: p.year,
      month: p.month,
      axisLabel,
    });
  }

  return buckets;
}

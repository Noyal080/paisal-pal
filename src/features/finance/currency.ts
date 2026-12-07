const NEPALI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'] as const;

const NEPALI_DIGIT_MAP: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

export function toNepaliDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (d) => NEPALI_DIGITS[Number(d)]);
}

export function fromNepaliDigits(value: string): string {
  return value.replace(/[०-९]/g, (d) => NEPALI_DIGIT_MAP[d] ?? d);
}

/**
 * Converts a user-entered or SMS-extracted NPR string/number into exact integer paisa.
 * Uses string splitting so floating-point precision loss (e.g. 19.99 * 100) never occurs.
 */
export function parseAmountToPaisa(raw: string | number): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    return Math.round(raw * 100);
  }

  const normalized = fromNepaliDigits(raw)
    .replace(/(?:NPR|NRs\.?|Rs\.?|रु\.?)/gi, '')
    .replace(/,/g, '')
    .trim();

  if (!normalized) return null;

  const match = normalized.match(/^([+-])?(\d+)(?:\.(\d*))?$/);
  if (!match) return null;

  const sign = match[1] === '-' ? -1 : 1;
  const wholePart = parseInt(match[2], 10);
  const fracRaw = match[3] ?? '';
  const fracPadded = (fracRaw + '00').slice(0, 2);
  let paisa = wholePart * 100 + parseInt(fracPadded, 10);

  // Half-up rounding if more than 2 decimal digits were provided
  if (fracRaw.length > 2 && parseInt(fracRaw[2], 10) >= 5) {
    paisa += 1;
  }

  if (!Number.isSafeInteger(paisa)) return null;
  return sign * paisa;
}

export function paisaToNpr(paisa: number): number {
  return paisa / 100;
}

/**
 * Formats integer grouping using Nepali/South Asian system: 12,34,567
 */
export function formatNepaliInteger(absWhole: number): string {
  const str = Math.floor(Math.abs(absWhole)).toString();
  if (str.length <= 3) return str;

  const lastThree = str.slice(-3);
  const leading = str.slice(0, -3);
  const groupedLeading = leading.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedLeading},${lastThree}`;
}

export interface FormatNprOptions {
  /** Currency prefix symbol. Defaults to 'Rs.' (or 'रु' when nepaliDigits=true unless overridden). */
  symbol?: string;
  /** Always show explicit '+' for positive amounts. */
  showSign?: boolean;
  /** Hide '.00' when paisa remainder is zero. Defaults to false. */
  trimZeroDecimals?: boolean;
  /** Use compact Nepali units (K / L / Cr). Defaults to false. */
  compact?: boolean;
  /** Render digits in Devanagari script (०-९). Defaults to false. */
  nepaliDigits?: boolean;
}

export function formatNpr(paisa: number, options: FormatNprOptions = {}): string {
  const {
    showSign = false,
    trimZeroDecimals = false,
    compact = false,
    nepaliDigits = false,
  } = options;

  const symbol = options.symbol ?? (nepaliDigits ? 'रु' : 'Rs.');
  const safePaisa = Math.round(Number.isFinite(paisa) ? paisa : 0);
  const isNegative = safePaisa < 0;
  const absPaisa = Math.abs(safePaisa);

  const signPrefix = isNegative ? '-' : showSign && safePaisa > 0 ? '+' : '';

  let numberStr: string;
  if (compact) {
    const absNpr = absPaisa / 100;
    if (absNpr >= 1_00_00_000) {
      numberStr = `${(absNpr / 1_00_00_000).toFixed(2).replace(/\.00$/, '')} Cr`;
    } else if (absNpr >= 1_00_000) {
      numberStr = `${(absNpr / 1_00_000).toFixed(2).replace(/\.00$/, '')} L`;
    } else if (absNpr >= 1_000) {
      numberStr = `${(absNpr / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
    } else {
      numberStr = formatWholeAndPaisa(absPaisa, trimZeroDecimals);
    }
  } else {
    numberStr = formatWholeAndPaisa(absPaisa, trimZeroDecimals);
  }

  const formattedNumber = nepaliDigits ? toNepaliDigits(numberStr) : numberStr;
  return `${signPrefix}${symbol} ${formattedNumber}`;
}

function formatWholeAndPaisa(absPaisa: number, trimZeroDecimals: boolean): string {
  const whole = Math.floor(absPaisa / 100);
  const rem = absPaisa % 100;
  const wholeFormatted = formatNepaliInteger(whole);

  if (trimZeroDecimals && rem === 0) {
    return wholeFormatted;
  }
  return `${wholeFormatted}.${rem.toString().padStart(2, '0')}`;
}

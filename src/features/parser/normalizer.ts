import {
  adDateToUtcTimestamp,
  bsDateToUtcTimestamp,
  MAX_BS_YEAR,
  MIN_BS_YEAR,
} from '@/features/calendar/bsCalendar';
import {
  fromNepaliDigits,
  parseAmountToPaisa,
} from '@/features/finance/currency';

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

/** Extracts available/remaining account balance in integer paisa, plus the body with balance clause removed. */
export function extractAvailableBalance(body: string): {
  balancePaisa: number | null;
  bodyWithoutBalance: string;
} {
  const normalized = fromNepaliDigits(body);
  const balanceRegex =
    /(?:avail(?:able)?\.?\s*bal(?:ance)?|avl\.?\s*bal(?:ance)?|current\s*bal(?:ance)?|remaining\s*bal(?:ance)?|updated\s*bal(?:ance)?|new\s*bal(?:ance)?|\bbal(?:ance)?)\s*(?:is|:|=|-)?\s*(?:npr|nrs\.?|rs\.?|रु\.?)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i;

  const match = normalized.match(balanceRegex);
  if (!match) {
    return { balancePaisa: null, bodyWithoutBalance: normalized };
  }

  const balancePaisa = parseAmountToPaisa(match[1]);
  const bodyWithoutBalance = normalized.replace(match[0], ' ');
  return { balancePaisa, bodyWithoutBalance };
}

/**
 * Extracts the primary transaction amount in integer paisa from message text
 * (after balance segments have been stripped).
 */
export function extractTransactionAmountPaisa(
  bodyWithoutBalance: string
): number | null {
  const normalized = fromNepaliDigits(bodyWithoutBalance);

  // Strip secondary fee/charge mention when preceded by a primary amount
  const primaryCandidate = normalized.replace(
    /\b(?:service\s+charge|txn\s+fee|charge|fee)\s*(?:of|:)?\s*(?:npr|nrs\.?|rs\.?|रु\.?)\s*[0-9][0-9,]*(?:\.[0-9]{1,2})?/gi,
    (full, offset) => (offset > 25 ? ' ' : full)
  );

  // Prefer currency-prefixed amounts: NPR 4,850.00 / Rs. 1,25,000 / NRs 500 / रु 1200
  const prefixMatch = primaryCandidate.match(
    /(?:NPR|NRs\.?|Rs\.?|रु\.?)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i
  );
  if (prefixMatch) {
    return parseAmountToPaisa(prefixMatch[1]);
  }

  // Suffix currency format: 4,850.00 NPR
  const suffixMatch = primaryCandidate.match(
    /\b([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:NPR|NRs\.?|Rs\.?)\b/i
  );
  if (suffixMatch) {
    return parseAmountToPaisa(suffixMatch[1]);
  }

  return null;
}

/** Extracts masked bank account number (e.g., last 4 digits) or wallet mobile handle. */
export function extractMaskedAccount(body: string): string | null {
  const normalized = fromNepaliDigits(body);

  // Bank account pattern: A/C 001***4821, Ac # XXXX9876, Account ending 4821
  const acMatch = normalized.match(
    /\b(?:a\/c|ac\s*#|acc(?:ount)?(?:\s*no\.?)?|account\s+ending(?:\s+in)?)\s*(?:no\.?|#|:)?\s*([0-9xX*#-]{4,20})/i
  );
  if (acMatch) {
    const digits = acMatch[1].replace(/\D/g, '');
    if (digits.length >= 4) {
      return digits.slice(-4);
    }
    return acMatch[1].slice(-6);
  }

  // Wallet ID / phone number pattern (Nepal 98/97 numbers, possibly masked)
  const phoneMatch = normalized.match(/\b(9[678]\d{2}[*xX]{2,4}\d{2}|9[678]\d{8})\b/);
  if (phoneMatch) {
    const val = phoneMatch[1];
    if (val.length === 10 && /^\d{10}$/.test(val)) {
      return `${val.slice(0, 4)}****${val.slice(-2)}`;
    }
    return val;
  }

  return null;
}

/** Extracts transaction reference / RRN / Txn ID if present. */
export function extractReferenceId(body: string): string | null {
  const normalized = fromNepaliDigits(body);
  const match = normalized.match(
    /\b(?:ref(?:erence)?(?:\s*no\.?|\s*id)?|txn(?:\s*id|\s*no\.?)?|rrn|trace(?:\s*id)?|voucher(?:\s*no\.?)?)\s*(?::|#|=|-)?\s*([A-Za-z0-9_-]{4,24})/i
  );
  return match ? match[1].toUpperCase() : null;
}

/**
 * Extracts an embedded AD or BS date from a Nepali banking message and converts it to UTC ms.
 * Falls back to `fallbackMs` (SMS received timestamp) when absent or invalid.
 */
export function extractOccurredAt(body: string, fallbackMs: number): number {
  const normalized = fromNepaliDigits(body);

  // Format 1: YYYY-MM-DD or YYYY/MM/DD (can be AD 2000..2050 OR BS 2070..2090!)
  const isoMatch = normalized.match(
    /\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/
  );
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10);
    const day = parseInt(isoMatch[3], 10);
    const parsed = resolveYearMonthDay(year, month, day, fallbackMs);
    if (parsed !== null) return parsed;
  }

  // Format 2: DD-Mon-YYYY (e.g. 05-Dec-2026 or 5 Dec 2026)
  const namedMatch = normalized.match(
    /\b(\d{1,2})[\s-]([A-Za-z]{3,9})[\s,-]+(20\d{2})\b/
  );
  if (namedMatch) {
    const day = parseInt(namedMatch[1], 10);
    const month = MONTH_NAME_MAP[namedMatch[2].toLowerCase()];
    const year = parseInt(namedMatch[3], 10);
    if (month && day >= 1 && day <= 31) {
      return adDateToUtcTimestamp({ year, month, day }, 12, 0, 0, 0);
    }
  }

  // Format 3: DD/MM/YYYY or DD-MM-YYYY (common in Nepal/South Asia)
  const dmyMatch = normalized.match(
    /\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2})\b/
  );
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10);
    const year = parseInt(dmyMatch[3], 10);
    const parsed = resolveYearMonthDay(year, month, day, fallbackMs);
    if (parsed !== null) return parsed;
  }

  return fallbackMs;
}

function resolveYearMonthDay(
  year: number,
  month: number,
  day: number,
  fallbackMs: number
): number | null {
  if (month < 1 || month > 12 || day < 1 || day > 32) return null;

  // Detect Bikram Sambat years (e.g., 2070..2090 BS when current AD year is < 2050)
  if (year >= 2065 && year <= MAX_BS_YEAR && year >= MIN_BS_YEAR) {
    try {
      const converted = bsDateToUtcTimestamp({ year, month, day }, 12, 0, 0, 0);
      // Preserve time-of-day if fallback falls on the same date, else keep NPT noon
      return preserveClockIfSameDay(converted, fallbackMs);
    } catch {
      return null;
    }
  }

  if (year >= 2000 && year <= 2050 && day <= 31) {
    const converted = adDateToUtcTimestamp({ year, month, day }, 12, 0, 0, 0);
    return preserveClockIfSameDay(converted, fallbackMs);
  }

  return null;
}

function preserveClockIfSameDay(dateNoonMs: number, fallbackMs: number): number {
  const diff = Math.abs(dateNoonMs - fallbackMs);
  // If embedded date matches the day the SMS arrived, keep exact arrival clock timestamp
  if (diff < 18 * 60 * 60 * 1000) {
    return fallbackMs;
  }
  return dateNoonMs;
}

/**
 * Extracts a clean human-readable merchant / counterparty / purpose label from a Nepali bank or wallet alert.
 */
export function extractMerchantName(
  bodyWithoutBalance: string,
  providerName: string,
  direction: 'EXPENSE' | 'INCOME'
): string {
  const cleaned = fromNepaliDigits(bodyWithoutBalance)
    .replace(/\b(?:ref(?:erence)?|txn\s*id|rrn|trace)\s*[:#=-]?\s*[A-Za-z0-9_-]+/gi, '')
    .replace(/\bon\s+(?:20\d{2}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]20\d{2}|\d{1,2}[\s-][A-Za-z]{3,9}[\s,-]+20\d{2})/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Explicit Remarks / Description / Particulars field
  const remarksMatch = cleaned.match(
    /\b(?:remarks|description|particulars|purpose)\s*[:=-]\s*([^.;\n]{2,55})/i
  );
  if (remarksMatch) {
    return polishMerchant(remarksMatch[1], providerName, direction);
  }

  // "at <Merchant>" (POS / Fonepay QR / ATM)
  const atMatch = cleaned.match(
    /\b(?:payment\s+at|purchase\s+at|withdrawal\s+at|\bat)\s+([A-Za-z0-9&'().,\s/-]{2,50}?)(?=\s+(?:via|on|for|using|with|ref|txn|\.|,|$))/i
  );
  if (atMatch && !/^(?:your|the|a\/c|ac)\b/i.test(atMatch[1])) {
    return polishMerchant(atMatch[1], providerName, direction);
  }

  // "for <Purpose>" (bills, fees, transfers, loads)
  const forMatch = cleaned.match(
    /\bfor\s+([A-Za-z0-9&'()\s/-]{2,55}?)(?=\s+(?:on|via|at|ref|txn|was|has|is|\.|,|$))/i
  );
  if (forMatch && !/^(?:your|the|a\/c|ac)\b/i.test(forMatch[1])) {
    return polishMerchant(forMatch[1], providerName, direction);
  }

  // "to <Recipient>" for outgoing payments
  if (direction === 'EXPENSE') {
    const toMatch = cleaned.match(
      /\b(?:sent|paid|transferred|debited)\b[^.\n]{0,45}?\bto\s+([A-Za-z0-9&'()\s._-]{2,50}?)(?=\s+(?:via|on|for|ref|txn|\(|$|\.))/i
    );
    if (toMatch && !/^(?:your|the|a\/c|ac|account)\b/i.test(toMatch[1])) {
      return polishMerchant(toMatch[1], providerName, direction);
    }
  }

  // "from <Sender>" for incoming payments
  if (direction === 'INCOME') {
    const fromMatch = cleaned.match(
      /\b(?:received|credited|loaded|deposited|transferred)\b[^.\n]{0,45}?\bfrom\s+([A-Za-z0-9&'()\s._-]{2,50}?)(?=\s+(?:via|on|for|ref|txn|\(|$|\.))/i
    );
    if (fromMatch && !/^(?:your|the|a\/c|ac|account)\b/i.test(fromMatch[1])) {
      return polishMerchant(fromMatch[1], providerName, direction);
    }
  }

  // Keyword shortcuts for common Nepali transactions
  if (/\b(?:atm\s+withdrawal|cash\s+withdrawal|atm\s+txn)\b/i.test(cleaned)) {
    return 'ATM Cash Withdrawal';
  }
  if (/\b(?:interest\s+credited|interest\s+earned)\b/i.test(cleaned)) {
    return `${providerName} Interest`;
  }
  if (/\b(?:cashback|reward\s+credited)\b/i.test(cleaned)) {
    return `${providerName} Cashback`;
  }
  if (/\b(?:fonepay\s*qr|qr\s*payment)\b/i.test(cleaned)) {
    return 'Fonepay QR Payment';
  }
  if (/\b(?:connectips|ips\s+transfer)\b/i.test(cleaned)) {
    return direction === 'INCOME' ? 'connectIPS Credit' : 'connectIPS Transfer';
  }

  return direction === 'INCOME'
    ? `${providerName} Credit`
    : `${providerName} Payment`;
}

function polishMerchant(
  raw: string,
  providerName: string,
  direction: 'EXPENSE' | 'INCOME'
): string {
  const trimmed = raw
    .replace(/^[\s:,-]+|[\s:.,-]+$/g, '')
    .replace(/\b(?:a\/c|ac\s*#)\s*[0-9xX*]+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (trimmed.length < 2) {
    return direction === 'INCOME'
      ? `${providerName} Credit`
      : `${providerName} Payment`;
  }
  return trimmed.slice(0, 55);
}

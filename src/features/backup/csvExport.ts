import type { TransactionWithMeta } from '@/db/types';
import {
  BS_MONTH_NAMES_EN,
  formatDateKey,
  NPT_OFFSET_MS,
  timestampToBs,
} from '@/features/calendar/bsCalendar';

const CSV_HEADERS = [
  'Date (AD)',
  'Date (BS)',
  'BS Month',
  'Time (NPT)',
  'Type',
  'Amount (NPR)',
  'Amount (Paisa)',
  'Merchant',
  'Category',
  'Account',
  'Transfer To',
  'Source',
  'Needs Review',
  'Note',
] as const;

/**
 * Escapes a single CSV field per RFC 4180 and mitigates spreadsheet formula injection
 * on user-supplied text fields starting with =, +, -, or @.
 */
export function escapeCsvCell(
  value: string | number | null | undefined,
  options: { guardFormula?: boolean } = {}
): string {
  if (value === null || value === undefined) return '';
  let str = String(value);

  if (options.guardFormula && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatNptTime(timestampMs: number): string {
  const npt = new Date(timestampMs + NPT_OFFSET_MS);
  const hh = String(npt.getUTCHours()).padStart(2, '0');
  const mm = String(npt.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export interface CsvExportOptions {
  /** Prepend UTF-8 BOM so Microsoft Excel & Google Sheets open Nepali Unicode cleanly. */
  includeBom?: boolean;
}

/**
 * Builds an RFC 4180 CSV report containing both AD and Bikram Sambat (BS) date columns
 * alongside exact NPR decimal and integer paisa columns.
 */
export function buildTransactionsCsv(
  transactions: readonly TransactionWithMeta[],
  options: CsvExportOptions = {}
): string {
  const { includeBom = true } = options;
  const lines: string[] = [CSV_HEADERS.join(',')];

  // Export chronologically newest -> oldest as provided
  for (const tx of transactions) {
    const adDate = formatDateKey(tx.occurredAt, 'AD');
    const bsDate = formatDateKey(tx.occurredAt, 'BS');
    const bs = timestampToBs(tx.occurredAt);
    const bsMonthLabel = `${BS_MONTH_NAMES_EN[bs.month - 1]} ${bs.year}`;
    const nptTime = formatNptTime(tx.occurredAt);
    const amountNpr = (Math.round(tx.amountPaisa) / 100).toFixed(2);
    const categoryLabel =
      tx.type === 'TRANSFER'
        ? 'Transfer'
        : (tx.categoryName ?? 'Uncategorized');

    const row = [
      escapeCsvCell(adDate),
      escapeCsvCell(bsDate),
      escapeCsvCell(bsMonthLabel),
      escapeCsvCell(nptTime),
      escapeCsvCell(tx.type),
      escapeCsvCell(amountNpr),
      escapeCsvCell(Math.round(tx.amountPaisa)),
      escapeCsvCell(tx.merchant, { guardFormula: true }),
      escapeCsvCell(categoryLabel, { guardFormula: true }),
      escapeCsvCell(tx.accountName, { guardFormula: true }),
      escapeCsvCell(tx.transferToAccountName ?? '', { guardFormula: true }),
      escapeCsvCell(tx.source),
      escapeCsvCell(tx.needsReview ? 'Yes' : 'No'),
      escapeCsvCell(tx.note ?? '', { guardFormula: true }),
    ];

    lines.push(row.join(','));
  }

  const csvBody = lines.join('\r\n') + '\r\n';
  return includeBom ? `\uFEFF${csvBody}` : csvBody;
}

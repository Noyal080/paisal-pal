import type { CalendarMode } from '@/features/calendar/bsCalendar';
import { getMonthBoundsUtc } from '@/features/calendar/bsCalendar';
import {
  EXPORTABLE_PREFERENCE_KEYS,
  type BackupMerchantRuleRecord,
  type VaultBackupPayload,
} from '@/features/backup/backupService';
import type {
  AccountType,
  TransactionSource,
  TransactionType,
} from '@/features/finance/analytics';
import { getDb, seedDefaultData } from './database';
import type {
  AccountRecord,
  BudgetRecord,
  BudgetStatus,
  CategoryRecord,
  MerchantRuleRecord,
  TransactionRecord,
  TransactionWithMeta,
} from './types';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

interface RawAccountRow {
  id: string;
  name: string;
  type: AccountType;
  provider_code: string;
  masked_number: string | null;
  balance_paisa: number;
  balance_updated_at: number;
  color: string;
  is_archived: number;
  created_at: number;
}

interface RawCategoryRow {
  id: string;
  name: string;
  type: 'EXPENSE' | 'INCOME';
  icon: string;
  color: string;
  is_default: number;
  sort_order: number;
}

interface RawTransactionRow {
  id: string;
  account_id: string;
  category_id: string | null;
  type: TransactionType;
  amount_paisa: number;
  occurred_at: number;
  merchant: string;
  source: TransactionSource;
  fingerprint_hash: string | null;
  linked_transfer_id: string | null;
  transfer_to_account_id: string | null;
  confidence_score: number;
  needs_review: number;
  note: string | null;
  created_at: number;
  account_name: string;
  account_type: AccountType;
  account_color: string;
  transfer_to_account_name: string | null;
  category_name: string | null;
  category_color: string | null;
  category_icon: string | null;
}

function mapAccount(row: RawAccountRow): AccountRecord {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    providerCode: row.provider_code,
    maskedNumber: row.masked_number,
    balancePaisa: row.balance_paisa,
    balanceUpdatedAt: row.balance_updated_at,
    color: row.color,
    isArchived: row.is_archived === 1,
    createdAt: row.created_at,
  };
}

function mapCategory(row: RawCategoryRow): CategoryRecord {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    icon: row.icon,
    color: row.color,
    isDefault: row.is_default === 1,
    sortOrder: row.sort_order,
  };
}

function mapTransaction(row: RawTransactionRow): TransactionWithMeta {
  return {
    id: row.id,
    accountId: row.account_id,
    categoryId: row.category_id,
    type: row.type,
    amountPaisa: row.amount_paisa,
    occurredAt: row.occurred_at,
    merchant: row.merchant,
    source: row.source,
    fingerprintHash: row.fingerprint_hash,
    linkedTransferId: row.linked_transfer_id,
    transferToAccountId: row.transfer_to_account_id,
    confidenceScore: row.confidence_score,
    needsReview: row.needs_review === 1,
    note: row.note,
    createdAt: row.created_at,
    accountName: row.account_name,
    accountType: row.account_type,
    accountColor: row.account_color,
    transferToAccountName: row.transfer_to_account_name,
    categoryName: row.category_name,
    categoryColor: row.category_color,
    categoryIcon: row.category_icon,
  };
}

export function getPreference(key: string): string | null {
  const db = getDb();
  const row = db.getFirstSync<{ value: string }>(
    'SELECT value FROM app_preferences WHERE key = ?;',
    [key]
  );
  return row?.value ?? null;
}

export function setPreference(key: string, value: string): void {
  const db = getDb();
  db.runSync(
    `INSERT INTO app_preferences (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
    [key, value]
  );
}

export function getAccounts(includeArchived = false): AccountRecord[] {
  const db = getDb();
  const rows = db.getAllSync<RawAccountRow>(
    includeArchived
      ? 'SELECT * FROM accounts ORDER BY created_at ASC;'
      : 'SELECT * FROM accounts WHERE is_archived = 0 ORDER BY created_at ASC;'
  );
  return rows.map(mapAccount);
}

export interface CreateAccountInput {
  name: string;
  type: AccountType;
  providerCode: string;
  maskedNumber?: string | null;
  balancePaisa: number;
  color: string;
}

export function createAccount(input: CreateAccountInput): AccountRecord {
  const db = getDb();
  const now = Date.now();
  const id = makeId('acc');
  db.runSync(
    `INSERT INTO accounts (id, name, type, provider_code, masked_number, balance_paisa, balance_updated_at, color, is_archived, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?);`,
    [
      id,
      input.name.trim(),
      input.type,
      input.providerCode,
      input.maskedNumber?.trim() || null,
      Math.round(input.balancePaisa),
      now,
      input.color,
      now,
    ]
  );

  return {
    id,
    name: input.name.trim(),
    type: input.type,
    providerCode: input.providerCode,
    maskedNumber: input.maskedNumber?.trim() || null,
    balancePaisa: Math.round(input.balancePaisa),
    balanceUpdatedAt: now,
    color: input.color,
    isArchived: false,
    createdAt: now,
  };
}

export function updateAccountBalance(accountId: string, newBalancePaisa: number): void {
  const db = getDb();
  db.runSync(
    'UPDATE accounts SET balance_paisa = ?, balance_updated_at = ? WHERE id = ?;',
    [Math.round(newBalancePaisa), Date.now(), accountId]
  );
}

export interface UpdateAccountInput {
  name?: string;
  balancePaisa?: number;
  maskedNumber?: string | null;
  color?: string;
  isArchived?: boolean;
}

export function updateAccount(
  accountId: string,
  updates: UpdateAccountInput
): void {
  const db = getDb();
  const existing = db.getFirstSync<RawAccountRow>(
    'SELECT * FROM accounts WHERE id = ?;',
    [accountId]
  );
  if (!existing) return;

  const now = Date.now();
  const nextName = updates.name?.trim() || existing.name;
  const balanceChanged = updates.balancePaisa !== undefined;
  const nextBalance = balanceChanged
    ? Math.round(updates.balancePaisa!)
    : existing.balance_paisa;
  const nextBalanceUpdatedAt = balanceChanged
    ? now
    : existing.balance_updated_at;
  const nextMasked =
    updates.maskedNumber !== undefined
      ? updates.maskedNumber?.trim() || null
      : existing.masked_number;
  const nextColor = updates.color ?? existing.color;
  const nextArchived =
    updates.isArchived !== undefined
      ? updates.isArchived
        ? 1
        : 0
      : existing.is_archived;

  db.runSync(
    `UPDATE accounts
     SET name = ?, balance_paisa = ?, balance_updated_at = ?, masked_number = ?, color = ?, is_archived = ?
     WHERE id = ?;`,
    [
      nextName,
      nextBalance,
      nextBalanceUpdatedAt,
      nextMasked,
      nextColor,
      nextArchived,
      accountId,
    ]
  );
}

export function deleteAccount(accountId: string): void {
  const db = getDb();
  db.runSync('DELETE FROM accounts WHERE id = ?;', [accountId]);
}

export function getCategories(type?: 'EXPENSE' | 'INCOME'): CategoryRecord[] {
  const db = getDb();
  const rows = type
    ? db.getAllSync<RawCategoryRow>(
        'SELECT * FROM categories WHERE type = ? ORDER BY sort_order ASC, name ASC;',
        [type]
      )
    : db.getAllSync<RawCategoryRow>(
        'SELECT * FROM categories ORDER BY sort_order ASC, name ASC;'
      );
  return rows.map(mapCategory);
}

export interface TransactionQueryFilter {
  type?: TransactionType | 'ALL';
  accountId?: string | 'ALL';
  categoryId?: string | 'ALL';
  source?: TransactionSource | 'ALL';
  search?: string;
}

const TX_SELECT_JOIN = `
  SELECT
    t.*,
    a.name AS account_name,
    a.type AS account_type,
    a.color AS account_color,
    a2.name AS transfer_to_account_name,
    c.name AS category_name,
    c.color AS category_color,
    c.icon AS category_icon
  FROM transactions t
  INNER JOIN accounts a ON a.id = t.account_id
  LEFT JOIN accounts a2 ON a2.id = t.transfer_to_account_id
  LEFT JOIN categories c ON c.id = t.category_id
`;

export function getTransactionsInRange(
  startMs: number,
  endMs: number,
  filter: TransactionQueryFilter = {}
): TransactionWithMeta[] {
  const db = getDb();
  const conditions: string[] = ['t.occurred_at >= ?', 't.occurred_at <= ?'];
  const params: (string | number)[] = [startMs, endMs];

  if (filter.type && filter.type !== 'ALL') {
    conditions.push('t.type = ?');
    params.push(filter.type);
  }
  if (filter.accountId && filter.accountId !== 'ALL') {
    conditions.push('(t.account_id = ? OR t.transfer_to_account_id = ?)');
    params.push(filter.accountId, filter.accountId);
  }
  if (filter.categoryId && filter.categoryId !== 'ALL') {
    if (filter.categoryId === 'UNCATEGORIZED') {
      conditions.push('t.category_id IS NULL');
    } else {
      conditions.push('t.category_id = ?');
      params.push(filter.categoryId);
    }
  }
  if (filter.source && filter.source !== 'ALL') {
    conditions.push('t.source = ?');
    params.push(filter.source);
  }
  if (filter.search && filter.search.trim().length > 0) {
    const q = `%${filter.search.trim()}%`;
    conditions.push(
      '(t.merchant LIKE ? OR COALESCE(t.note, \'\') LIKE ? OR COALESCE(c.name, \'\') LIKE ? OR a.name LIKE ?)'
    );
    params.push(q, q, q, q);
  }

  const sql = `${TX_SELECT_JOIN} WHERE ${conditions.join(' AND ')} ORDER BY t.occurred_at DESC, t.created_at DESC;`;
  const rows = db.getAllSync<RawTransactionRow>(sql, params);
  return rows.map(mapTransaction);
}

export function getRecentTransactions(limit = 8): TransactionWithMeta[] {
  const db = getDb();
  const rows = db.getAllSync<RawTransactionRow>(
    `${TX_SELECT_JOIN} ORDER BY t.occurred_at DESC, t.created_at DESC LIMIT ?;`,
    [limit]
  );
  return rows.map(mapTransaction);
}

export interface CreateTransactionInput {
  accountId: string;
  transferToAccountId?: string | null;
  categoryId?: string | null;
  type: TransactionType;
  amountPaisa: number;
  occurredAt: number;
  merchant: string;
  source?: TransactionSource;
  fingerprintHash?: string | null;
  confidenceScore?: number;
  needsReview?: boolean;
  note?: string | null;
  /** Skip balance delta when account balance was explicitly set from parsed Avail Bal */
  skipBalanceDelta?: boolean;
  /** Internal flag when caller already holds an active SQLite transaction */
  inActiveTransaction?: boolean;
}

function insertTransactionCore(input: CreateTransactionInput): string {
  const db = getDb();
  const id = makeId('tx');
  const now = Date.now();
  const amount = Math.max(0, Math.round(input.amountPaisa));

  db.runSync(
    `INSERT INTO transactions (
      id, account_id, category_id, type, amount_paisa, occurred_at, merchant,
      source, fingerprint_hash, linked_transfer_id, transfer_to_account_id,
      confidence_score, needs_review, note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?);`,
    [
      id,
      input.accountId,
      input.type === 'TRANSFER' ? null : (input.categoryId ?? null),
      input.type,
      amount,
      input.occurredAt,
      input.merchant.trim(),
      input.source ?? 'MANUAL',
      input.fingerprintHash ?? null,
      input.type === 'TRANSFER' ? (input.transferToAccountId ?? null) : null,
      input.confidenceScore ?? 1.0,
      input.needsReview ? 1 : 0,
      input.note?.trim() || null,
      now,
    ]
  );

  if (!input.skipBalanceDelta) {
    if (input.type === 'EXPENSE') {
      db.runSync(
        'UPDATE accounts SET balance_paisa = balance_paisa - ?, balance_updated_at = ? WHERE id = ?;',
        [amount, now, input.accountId]
      );
    } else if (input.type === 'INCOME') {
      db.runSync(
        'UPDATE accounts SET balance_paisa = balance_paisa + ?, balance_updated_at = ? WHERE id = ?;',
        [amount, now, input.accountId]
      );
    } else if (input.type === 'TRANSFER') {
      db.runSync(
        'UPDATE accounts SET balance_paisa = balance_paisa - ?, balance_updated_at = ? WHERE id = ?;',
        [amount, now, input.accountId]
      );
      if (input.transferToAccountId) {
        db.runSync(
          'UPDATE accounts SET balance_paisa = balance_paisa + ?, balance_updated_at = ? WHERE id = ?;',
          [amount, now, input.transferToAccountId]
        );
      }
    }
  }

  return id;
}

export function createTransaction(input: CreateTransactionInput): string {
  if (input.inActiveTransaction) {
    return insertTransactionCore(input);
  }
  const db = getDb();
  let id = '';
  db.withTransactionSync(() => {
    id = insertTransactionCore(input);
  });
  return id;
}

export interface UpdateTransactionInput {
  merchant?: string;
  categoryId?: string | null;
  type?: TransactionType;
  amountPaisa?: number;
  note?: string | null;
  needsReview?: boolean;
}

export function updateTransaction(
  transactionId: string,
  updates: UpdateTransactionInput
): void {
  const db = getDb();
  const now = Date.now();

  db.withTransactionSync(() => {
    const existing = db.getFirstSync<{
      account_id: string;
      transfer_to_account_id: string | null;
      category_id: string | null;
      type: TransactionType;
      amount_paisa: number;
      merchant: string;
      note: string | null;
      needs_review: number;
    }>(
      `SELECT account_id, transfer_to_account_id, category_id, type, amount_paisa, merchant, note, needs_review
       FROM transactions WHERE id = ?;`,
      [transactionId]
    );

    if (!existing) return;

    const nextType = updates.type ?? existing.type;
    const nextAmount =
      updates.amountPaisa !== undefined
        ? Math.max(0, Math.round(updates.amountPaisa))
        : existing.amount_paisa;
    const nextMerchant = updates.merchant?.trim() || existing.merchant;
    const nextCategoryId =
      nextType === 'TRANSFER'
        ? null
        : updates.categoryId !== undefined
          ? updates.categoryId
          : existing.category_id;
    const nextNote =
      updates.note !== undefined ? updates.note?.trim() || null : existing.note;
    const nextNeedsReview =
      updates.needsReview !== undefined
        ? updates.needsReview
          ? 1
          : 0
        : existing.needs_review;

    const balanceRelevantChange =
      nextType !== existing.type || nextAmount !== existing.amount_paisa;

    if (balanceRelevantChange) {
      // Reverse old balance effect
      if (existing.type === 'EXPENSE') {
        db.runSync(
          'UPDATE accounts SET balance_paisa = balance_paisa + ?, balance_updated_at = ? WHERE id = ?;',
          [existing.amount_paisa, now, existing.account_id]
        );
      } else if (existing.type === 'INCOME') {
        db.runSync(
          'UPDATE accounts SET balance_paisa = balance_paisa - ?, balance_updated_at = ? WHERE id = ?;',
          [existing.amount_paisa, now, existing.account_id]
        );
      } else if (existing.type === 'TRANSFER') {
        db.runSync(
          'UPDATE accounts SET balance_paisa = balance_paisa + ?, balance_updated_at = ? WHERE id = ?;',
          [existing.amount_paisa, now, existing.account_id]
        );
        if (existing.transfer_to_account_id) {
          db.runSync(
            'UPDATE accounts SET balance_paisa = balance_paisa - ?, balance_updated_at = ? WHERE id = ?;',
            [existing.amount_paisa, now, existing.transfer_to_account_id]
          );
        }
      }

      // Apply new balance effect
      if (nextType === 'EXPENSE') {
        db.runSync(
          'UPDATE accounts SET balance_paisa = balance_paisa - ?, balance_updated_at = ? WHERE id = ?;',
          [nextAmount, now, existing.account_id]
        );
      } else if (nextType === 'INCOME') {
        db.runSync(
          'UPDATE accounts SET balance_paisa = balance_paisa + ?, balance_updated_at = ? WHERE id = ?;',
          [nextAmount, now, existing.account_id]
        );
      } else if (nextType === 'TRANSFER') {
        db.runSync(
          'UPDATE accounts SET balance_paisa = balance_paisa - ?, balance_updated_at = ? WHERE id = ?;',
          [nextAmount, now, existing.account_id]
        );
        if (existing.transfer_to_account_id) {
          db.runSync(
            'UPDATE accounts SET balance_paisa = balance_paisa + ?, balance_updated_at = ? WHERE id = ?;',
            [nextAmount, now, existing.transfer_to_account_id]
          );
        }
      }
    }

    db.runSync(
      `UPDATE transactions
       SET merchant = ?, category_id = ?, type = ?, amount_paisa = ?, note = ?, needs_review = ?
       WHERE id = ?;`,
      [
        nextMerchant,
        nextCategoryId,
        nextType,
        nextAmount,
        nextNote,
        nextNeedsReview,
        transactionId,
      ]
    );
  });
}

export function deleteTransaction(transactionId: string): void {
  const db = getDb();
  const now = Date.now();

  db.withTransactionSync(() => {
    const existing = db.getFirstSync<{
      account_id: string;
      transfer_to_account_id: string | null;
      type: TransactionType;
      amount_paisa: number;
    }>(
      'SELECT account_id, transfer_to_account_id, type, amount_paisa FROM transactions WHERE id = ?;',
      [transactionId]
    );

    if (!existing) return;

    if (existing.type === 'EXPENSE') {
      db.runSync(
        'UPDATE accounts SET balance_paisa = balance_paisa + ?, balance_updated_at = ? WHERE id = ?;',
        [existing.amount_paisa, now, existing.account_id]
      );
    } else if (existing.type === 'INCOME') {
      db.runSync(
        'UPDATE accounts SET balance_paisa = balance_paisa - ?, balance_updated_at = ? WHERE id = ?;',
        [existing.amount_paisa, now, existing.account_id]
      );
    } else if (existing.type === 'TRANSFER') {
      db.runSync(
        'UPDATE accounts SET balance_paisa = balance_paisa + ?, balance_updated_at = ? WHERE id = ?;',
        [existing.amount_paisa, now, existing.account_id]
      );
      if (existing.transfer_to_account_id) {
        db.runSync(
          'UPDATE accounts SET balance_paisa = balance_paisa - ?, balance_updated_at = ? WHERE id = ?;',
          [existing.amount_paisa, now, existing.transfer_to_account_id]
        );
      }
    }

    db.runSync('DELETE FROM transactions WHERE id = ?;', [transactionId]);
  });
}

export function getBudgetsWithSpent(
  mode: CalendarMode,
  year: number,
  month: number
): BudgetStatus[] {
  const db = getDb();
  const { startMs, endMs } = getMonthBoundsUtc(mode, year, month);

  interface RawBudgetRow {
    id: string;
    category_id: string;
    amount_paisa: number;
    calendar_mode: CalendarMode;
    alert_threshold_pct: number;
    created_at: number;
    category_name: string;
    category_color: string;
    category_icon: string;
    spent_paisa: number;
  }

  const rows = db.getAllSync<RawBudgetRow>(
    `SELECT
      b.*,
      c.name AS category_name,
      c.color AS category_color,
      c.icon AS category_icon,
      COALESCE(SUM(CASE WHEN t.type = 'EXPENSE' THEN t.amount_paisa ELSE 0 END), 0) AS spent_paisa
     FROM budgets b
     INNER JOIN categories c ON c.id = b.category_id
     LEFT JOIN transactions t
       ON t.category_id = b.category_id
       AND t.occurred_at >= ?
       AND t.occurred_at <= ?
     GROUP BY b.id
     ORDER BY spent_paisa DESC, c.sort_order ASC;`,
    [startMs, endMs]
  );

  return rows.map((row) => {
    const remainingPaisa = row.amount_paisa - row.spent_paisa;
    const usedPct =
      row.amount_paisa > 0
        ? Math.round((row.spent_paisa / row.amount_paisa) * 1000) / 10
        : 0;
    return {
      id: row.id,
      categoryId: row.category_id,
      amountPaisa: row.amount_paisa,
      calendarMode: row.calendar_mode,
      alertThresholdPct: row.alert_threshold_pct,
      createdAt: row.created_at,
      categoryName: row.category_name,
      categoryColor: row.category_color,
      categoryIcon: row.category_icon,
      spentPaisa: row.spent_paisa,
      remainingPaisa,
      usedPct,
    };
  });
}

export function upsertBudget(
  categoryId: string,
  amountPaisa: number,
  calendarMode: CalendarMode,
  alertThresholdPct = 80
): void {
  const db = getDb();
  const now = Date.now();
  const id = makeId('bdg');
  db.runSync(
    `INSERT INTO budgets (id, category_id, amount_paisa, calendar_mode, alert_threshold_pct, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(category_id) DO UPDATE SET
       amount_paisa = excluded.amount_paisa,
       calendar_mode = excluded.calendar_mode,
       alert_threshold_pct = excluded.alert_threshold_pct;`,
    [id, categoryId, Math.round(amountPaisa), calendarMode, alertThresholdPct, now]
  );
}

export function deleteBudget(budgetId: string): void {
  const db = getDb();
  db.runSync('DELETE FROM budgets WHERE id = ?;', [budgetId]);
}

/**
 * Loads realistic anonymized Nepali bank & e-wallet sample data in the current month
 * so the user can preview Expenditure vs. Gain analytics, transfers, budgets, and AD/BS dates immediately.
 */
export function seedSampleNepaliData(): void {
  const db = getDb();
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  db.withTransactionSync(() => {
    db.execSync('DELETE FROM transactions;');
    db.execSync('DELETE FROM budgets;');
    db.execSync('DELETE FROM accounts;');
  });

  seedDefaultData(db);

  const nabil = createAccount({
    name: 'Nabil Bank',
    type: 'BANK',
    providerCode: 'NABIL',
    maskedNumber: '4821',
    balancePaisa: 45_000_00,
    color: '#047857',
  });

  const esewa = createAccount({
    name: 'eSewa',
    type: 'EWALLET',
    providerCode: 'ESEWA',
    maskedNumber: '9841****89',
    balancePaisa: 3_500_00,
    color: '#60BB46',
  });

  const khalti = createAccount({
    name: 'Khalti',
    type: 'EWALLET',
    providerCode: 'KHALTI',
    maskedNumber: '9801****22',
    balancePaisa: 1_800_00,
    color: '#5C2D91',
  });

  updateAccountBalance('acc-cash-default', 4_500_00);

  // Sample income, self-transfer, and realistic Nepali expenses across recent days
  createTransaction({
    accountId: nabil.id,
    categoryId: 'cat-salary',
    type: 'INCOME',
    amountPaisa: 85_000_00,
    occurredAt: now - 10 * dayMs,
    merchant: 'Monthly Salary Credit',
    source: 'SMS',
    note: 'A/C ***4821 credited via IPS',
  });

  createTransaction({
    accountId: nabil.id,
    transferToAccountId: esewa.id,
    type: 'TRANSFER',
    amountPaisa: 12_000_00,
    occurredAt: now - 9 * dayMs,
    merchant: 'Load eSewa Wallet',
    source: 'SMS',
    note: 'Self-transfer (excluded from Expenditure & Gain)',
  });

  createTransaction({
    accountId: nabil.id,
    categoryId: 'cat-rent',
    type: 'EXPENSE',
    amountPaisa: 18_000_00,
    occurredAt: now - 8 * dayMs,
    merchant: 'Room Rent (ConnectIPS)',
    source: 'SMS',
  });

  createTransaction({
    accountId: esewa.id,
    categoryId: 'cat-utilities',
    type: 'EXPENSE',
    amountPaisa: 1_850_00,
    occurredAt: now - 6 * dayMs,
    merchant: 'WorldLink FiberNet',
    source: 'NOTIFICATION',
  });

  createTransaction({
    accountId: esewa.id,
    categoryId: 'cat-utilities',
    type: 'EXPENSE',
    amountPaisa: 1_120_00,
    occurredAt: now - 5 * dayMs,
    merchant: 'NEA Electricity Bill',
    source: 'NOTIFICATION',
  });

  createTransaction({
    accountId: nabil.id,
    categoryId: 'cat-groceries',
    type: 'EXPENSE',
    amountPaisa: 4_850_00,
    occurredAt: now - 4 * dayMs,
    merchant: 'Bhatbhateni Supermarket (Fonepay QR)',
    source: 'SMS',
  });

  createTransaction({
    accountId: khalti.id,
    categoryId: 'cat-transport',
    type: 'EXPENSE',
    amountPaisa: 480_00,
    occurredAt: now - 3 * dayMs,
    merchant: 'Pathao Ride',
    source: 'NOTIFICATION',
  });

  createTransaction({
    accountId: esewa.id,
    categoryId: 'cat-food',
    type: 'EXPENSE',
    amountPaisa: 1_240_00,
    occurredAt: now - 2 * dayMs,
    merchant: 'Foodmandu Order',
    source: 'NOTIFICATION',
  });

  createTransaction({
    accountId: 'acc-cash-default',
    categoryId: 'cat-food',
    type: 'EXPENSE',
    amountPaisa: 320_00,
    occurredAt: now - 1 * dayMs,
    merchant: 'Local Chiya & Momo',
    source: 'MANUAL',
  });

  createTransaction({
    accountId: esewa.id,
    categoryId: 'cat-cashback',
    type: 'INCOME',
    amountPaisa: 150_00,
    occurredAt: now - 1 * dayMs + 3600_000,
    merchant: 'eSewa Cashback Reward',
    source: 'NOTIFICATION',
  });

  createTransaction({
    accountId: nabil.id,
    categoryId: 'cat-freelance',
    type: 'INCOME',
    amountPaisa: 15_000_00,
    occurredAt: now - 6 * 3600_000,
    merchant: 'Client Consulting Payment',
    source: 'SMS',
  });

  // Historical trailing months (skipBalanceDelta keeps current balances accurate while populating 6-month trend)
  const historySamples: {
    daysAgo: number;
    gain: number;
    rent: number;
    groceries: number;
    food: number;
    utilities: number;
  }[] = [
    { daysAgo: 35, gain: 85_000_00, rent: 18_000_00, groceries: 8_200_00, food: 5_400_00, utilities: 3_100_00 },
    { daysAgo: 65, gain: 92_000_00, rent: 18_000_00, groceries: 9_600_00, food: 6_800_00, utilities: 2_950_00 },
    { daysAgo: 95, gain: 85_000_00, rent: 18_000_00, groceries: 7_400_00, food: 4_900_00, utilities: 3_400_00 },
    { daysAgo: 125, gain: 88_000_00, rent: 18_000_00, groceries: 8_900_00, food: 7_200_00, utilities: 3_050_00 },
  ];

  for (const h of historySamples) {
    createTransaction({
      accountId: nabil.id,
      categoryId: 'cat-salary',
      type: 'INCOME',
      amountPaisa: h.gain,
      occurredAt: now - h.daysAgo * dayMs,
      merchant: 'Monthly Salary Credit',
      source: 'SMS',
      skipBalanceDelta: true,
    });
    createTransaction({
      accountId: nabil.id,
      categoryId: 'cat-rent',
      type: 'EXPENSE',
      amountPaisa: h.rent,
      occurredAt: now - (h.daysAgo - 1) * dayMs,
      merchant: 'Room Rent (ConnectIPS)',
      source: 'SMS',
      skipBalanceDelta: true,
    });
    createTransaction({
      accountId: nabil.id,
      categoryId: 'cat-groceries',
      type: 'EXPENSE',
      amountPaisa: h.groceries,
      occurredAt: now - (h.daysAgo - 3) * dayMs,
      merchant: 'Bhatbhateni Supermarket',
      source: 'SMS',
      skipBalanceDelta: true,
    });
    createTransaction({
      accountId: esewa.id,
      categoryId: 'cat-food',
      type: 'EXPENSE',
      amountPaisa: h.food,
      occurredAt: now - (h.daysAgo - 5) * dayMs,
      merchant: 'Foodmandu Order',
      source: 'NOTIFICATION',
      skipBalanceDelta: true,
    });
    createTransaction({
      accountId: esewa.id,
      categoryId: 'cat-utilities',
      type: 'EXPENSE',
      amountPaisa: h.utilities,
      occurredAt: now - (h.daysAgo - 6) * dayMs,
      merchant: 'WorldLink & NEA Bills',
      source: 'NOTIFICATION',
      skipBalanceDelta: true,
    });
  }

  // Sample budgets (including one near threshold so budget alert badges are immediately previewable)
  upsertBudget('cat-food', 8_000_00, 'BS', 80);
  upsertBudget('cat-groceries', 5_500_00, 'BS', 80);
  upsertBudget('cat-utilities', 3_200_00, 'BS', 80);
  upsertBudget('cat-transport', 4_000_00, 'BS', 80);
}

export function clearAllUserData(): void {
  const db = getDb();
  db.withTransactionSync(() => {
    db.execSync('DELETE FROM transactions;');
    db.execSync('DELETE FROM budgets;');
    db.execSync('DELETE FROM merchant_rules;');
    db.execSync('DELETE FROM accounts;');
  });
  seedDefaultData(db);
}

// ── Phase 2: Parser Ingestion, Review Queue & Merchant Rules ──────────────────

export function findAccountByProvider(
  providerCode: string,
  maskedNumber?: string | null,
  fallbackName?: string
): AccountRecord | null {
  const db = getDb();

  if (maskedNumber) {
    const exact = db.getFirstSync<RawAccountRow>(
      `SELECT * FROM accounts
       WHERE provider_code = ? AND masked_number = ? AND is_archived = 0
       LIMIT 1;`,
      [providerCode, maskedNumber]
    );
    if (exact) return mapAccount(exact);
  }

  if (providerCode !== 'GENERIC_NP') {
    const byCode = db.getFirstSync<RawAccountRow>(
      `SELECT * FROM accounts
       WHERE provider_code = ? AND is_archived = 0
       ORDER BY created_at ASC
       LIMIT 1;`,
      [providerCode]
    );
    if (byCode) return mapAccount(byCode);
  } else if (fallbackName) {
    const byName = db.getFirstSync<RawAccountRow>(
      `SELECT * FROM accounts
       WHERE LOWER(name) = LOWER(?) AND is_archived = 0
       LIMIT 1;`,
      [fallbackName]
    );
    if (byName) return mapAccount(byName);
  }

  return null;
}

export function findCashAccount(): AccountRecord | null {
  const db = getDb();
  const row = db.getFirstSync<RawAccountRow>(
    `SELECT * FROM accounts WHERE type = 'CASH' AND is_archived = 0 ORDER BY created_at ASC LIMIT 1;`
  );
  return row ? mapAccount(row) : null;
}

export function hasFingerprintHash(fingerprintHash: string): boolean {
  const db = getDb();
  const row = db.getFirstSync<{ id: string }>(
    'SELECT id FROM transactions WHERE fingerprint_hash = ? LIMIT 1;',
    [fingerprintHash]
  );
  return row !== null;
}

export function findRecentTransferCounterpart(
  amountPaisa: number,
  oppositeType: 'EXPENSE' | 'INCOME',
  occurredAt: number,
  excludeAccountId: string,
  windowMs: number
): TransactionWithMeta | null {
  const db = getDb();
  const row = db.getFirstSync<RawTransactionRow>(
    `${TX_SELECT_JOIN}
     WHERE t.type = ?
       AND t.amount_paisa = ?
       AND t.account_id != ?
       AND t.occurred_at >= ?
       AND t.occurred_at <= ?
     ORDER BY ABS(t.occurred_at - ?) ASC
     LIMIT 1;`,
    [
      oppositeType,
      Math.round(amountPaisa),
      excludeAccountId,
      occurredAt - windowMs,
      occurredAt + windowMs,
      occurredAt,
    ]
  );
  return row ? mapTransaction(row) : null;
}

export function convertTransactionToTransfer(
  transactionId: string,
  fromAccountId: string,
  toAccountId: string,
  merchantLabel: string
): void {
  const db = getDb();
  db.runSync(
    `UPDATE transactions
     SET type = 'TRANSFER',
         account_id = ?,
         transfer_to_account_id = ?,
         category_id = NULL,
         merchant = ?,
         needs_review = 0
     WHERE id = ?;`,
    [fromAccountId, toAccountId, merchantLabel, transactionId]
  );
}

export function getReviewQueueTransactions(): TransactionWithMeta[] {
  const db = getDb();
  const rows = db.getAllSync<RawTransactionRow>(
    `${TX_SELECT_JOIN}
     WHERE t.needs_review = 1
     ORDER BY t.occurred_at DESC, t.created_at DESC;`
  );
  return rows.map(mapTransaction);
}

export function getReviewQueueCount(): number {
  const db = getDb();
  const row = db.getFirstSync<{ count: number }>(
    'SELECT COUNT(*) as count FROM transactions WHERE needs_review = 1;'
  );
  return row?.count ?? 0;
}

export function approveReviewedTransaction(
  transactionId: string,
  updates?: {
    categoryId?: string | null;
    type?: TransactionType;
    merchant?: string;
  }
): void {
  const db = getDb();
  if (!updates) {
    db.runSync('UPDATE transactions SET needs_review = 0 WHERE id = ?;', [
      transactionId,
    ]);
    return;
  }

  const existing = db.getFirstSync<{
    category_id: string | null;
    type: TransactionType;
    merchant: string;
  }>('SELECT category_id, type, merchant FROM transactions WHERE id = ?;', [
    transactionId,
  ]);
  if (!existing) return;

  const nextType = updates.type ?? existing.type;
  const nextCategory =
    nextType === 'TRANSFER'
      ? null
      : updates.categoryId !== undefined
        ? updates.categoryId
        : existing.category_id;
  const nextMerchant = updates.merchant?.trim() || existing.merchant;

  db.runSync(
    `UPDATE transactions
     SET needs_review = 0, type = ?, category_id = ?, merchant = ?
     WHERE id = ?;`,
    [nextType, nextCategory, nextMerchant, transactionId]
  );
}

export function getMerchantRules(): MerchantRuleRecord[] {
  const db = getDb();
  interface RawRuleRow {
    id: string;
    match_pattern: string;
    target_category_id: string;
    target_type: TransactionType;
    category_name: string | null;
    created_at: number;
  }
  const rows = db.getAllSync<RawRuleRow>(
    `SELECT r.*, c.name AS category_name
     FROM merchant_rules r
     LEFT JOIN categories c ON c.id = r.target_category_id
     ORDER BY r.created_at DESC;`
  );
  return rows.map((r) => ({
    id: r.id,
    matchPattern: r.match_pattern,
    targetCategoryId: r.target_category_id,
    targetType: r.target_type,
    categoryName: r.category_name,
    createdAt: r.created_at,
  }));
}

export function createMerchantRule(
  matchPattern: string,
  targetCategoryId: string,
  targetType: TransactionType = 'EXPENSE'
): string {
  const db = getDb();
  const id = makeId('rule');
  db.runSync(
    `INSERT INTO merchant_rules (id, match_pattern, target_category_id, target_type, created_at)
     VALUES (?, ?, ?, ?, ?);`,
    [id, matchPattern.trim(), targetCategoryId, targetType, Date.now()]
  );
  return id;
}

export function deleteMerchantRule(ruleId: string): void {
  const db = getDb();
  db.runSync('DELETE FROM merchant_rules WHERE id = ?;', [ruleId]);
}

// ── Phase 4: Export, Encrypted Backup/Restore & Batch Performance Helpers ────

export function getAllTransactionsWithMeta(): TransactionWithMeta[] {
  const db = getDb();
  const rows = db.getAllSync<RawTransactionRow>(
    `${TX_SELECT_JOIN} ORDER BY t.occurred_at DESC, t.created_at DESC;`
  );
  return rows.map(mapTransaction);
}

export function getAllTransactionsCount(): number {
  const db = getDb();
  const row = db.getFirstSync<{ count: number }>(
    'SELECT COUNT(*) as count FROM transactions;'
  );
  return row?.count ?? 0;
}

export function exportVaultSnapshot(): VaultBackupPayload {
  const db = getDb();

  const accounts = getAccounts(true);
  const categories = getCategories();

  interface RawTxOnly {
    id: string;
    account_id: string;
    category_id: string | null;
    type: TransactionType;
    amount_paisa: number;
    occurred_at: number;
    merchant: string;
    source: TransactionSource;
    fingerprint_hash: string | null;
    linked_transfer_id: string | null;
    transfer_to_account_id: string | null;
    confidence_score: number;
    needs_review: number;
    note: string | null;
    created_at: number;
  }

  const txRows = db.getAllSync<RawTxOnly>(
    'SELECT * FROM transactions ORDER BY occurred_at ASC, created_at ASC;'
  );
  const transactions: TransactionRecord[] = txRows.map((row) => ({
    id: row.id,
    accountId: row.account_id,
    categoryId: row.category_id,
    type: row.type,
    amountPaisa: row.amount_paisa,
    occurredAt: row.occurred_at,
    merchant: row.merchant,
    source: row.source,
    fingerprintHash: row.fingerprint_hash,
    linkedTransferId: row.linked_transfer_id,
    transferToAccountId: row.transfer_to_account_id,
    confidenceScore: row.confidence_score,
    needsReview: row.needs_review === 1,
    note: row.note,
    createdAt: row.created_at,
  }));

  interface RawBudgetOnly {
    id: string;
    category_id: string;
    amount_paisa: number;
    calendar_mode: CalendarMode;
    alert_threshold_pct: number;
    created_at: number;
  }
  const budgetRows = db.getAllSync<RawBudgetOnly>('SELECT * FROM budgets;');
  const budgets: BudgetRecord[] = budgetRows.map((row) => ({
    id: row.id,
    categoryId: row.category_id,
    amountPaisa: row.amount_paisa,
    calendarMode: row.calendar_mode,
    alertThresholdPct: row.alert_threshold_pct,
    createdAt: row.created_at,
  }));

  interface RawRuleOnly {
    id: string;
    match_pattern: string;
    target_category_id: string;
    target_type: TransactionType;
    created_at: number;
  }
  const ruleRows = db.getAllSync<RawRuleOnly>('SELECT * FROM merchant_rules;');
  const merchantRules: BackupMerchantRuleRecord[] = ruleRows.map((row) => ({
    id: row.id,
    matchPattern: row.match_pattern,
    targetCategoryId: row.target_category_id,
    targetType: row.target_type,
    createdAt: row.created_at,
  }));

  const preferences: Record<string, string> = {};
  for (const key of EXPORTABLE_PREFERENCE_KEYS) {
    const val = getPreference(key);
    if (val !== null) {
      preferences[key] = val;
    }
  }

  return {
    app: 'PaisaPal',
    schemaVersion: 1,
    exportedAt: Date.now(),
    accounts,
    categories,
    transactions,
    budgets,
    merchantRules,
    preferences,
  };
}

export function restoreVaultSnapshot(payload: VaultBackupPayload): void {
  const db = getDb();

  db.withTransactionSync(() => {
    db.execSync('DELETE FROM transactions;');
    db.execSync('DELETE FROM budgets;');
    db.execSync('DELETE FROM merchant_rules;');
    db.execSync('DELETE FROM accounts;');
    db.execSync('DELETE FROM categories;');

    for (const cat of payload.categories) {
      db.runSync(
        `INSERT OR REPLACE INTO categories (id, name, type, icon, color, is_default, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?);`,
        [
          cat.id,
          cat.name,
          cat.type,
          cat.icon || 'tag',
          cat.color || '#0F766E',
          cat.isDefault ? 1 : 0,
          cat.sortOrder ?? 0,
        ]
      );
    }

    for (const acc of payload.accounts) {
      db.runSync(
        `INSERT OR REPLACE INTO accounts (
          id, name, type, provider_code, masked_number, balance_paisa,
          balance_updated_at, color, is_archived, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          acc.id,
          acc.name,
          acc.type,
          acc.providerCode || 'CUSTOM',
          acc.maskedNumber ?? null,
          Math.round(acc.balancePaisa),
          acc.balanceUpdatedAt ?? Date.now(),
          acc.color || '#0F766E',
          acc.isArchived ? 1 : 0,
          acc.createdAt ?? Date.now(),
        ]
      );
    }

    for (const tx of payload.transactions) {
      db.runSync(
        `INSERT OR REPLACE INTO transactions (
          id, account_id, category_id, type, amount_paisa, occurred_at, merchant,
          source, fingerprint_hash, linked_transfer_id, transfer_to_account_id,
          confidence_score, needs_review, note, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          tx.id,
          tx.accountId,
          tx.type === 'TRANSFER' ? null : (tx.categoryId ?? null),
          tx.type,
          Math.max(0, Math.round(tx.amountPaisa)),
          tx.occurredAt,
          tx.merchant,
          tx.source ?? 'MANUAL',
          tx.fingerprintHash ?? null,
          tx.linkedTransferId ?? null,
          tx.type === 'TRANSFER' ? (tx.transferToAccountId ?? null) : null,
          tx.confidenceScore ?? 1.0,
          tx.needsReview ? 1 : 0,
          tx.note ?? null,
          tx.createdAt ?? tx.occurredAt,
        ]
      );
    }

    for (const b of payload.budgets) {
      db.runSync(
        `INSERT OR REPLACE INTO budgets (
          id, category_id, amount_paisa, calendar_mode, alert_threshold_pct, created_at
        ) VALUES (?, ?, ?, ?, ?, ?);`,
        [
          b.id,
          b.categoryId,
          Math.max(1, Math.round(b.amountPaisa)),
          b.calendarMode === 'AD' ? 'AD' : 'BS',
          b.alertThresholdPct ?? 80,
          b.createdAt ?? Date.now(),
        ]
      );
    }

    for (const rule of payload.merchantRules) {
      db.runSync(
        `INSERT OR REPLACE INTO merchant_rules (
          id, match_pattern, target_category_id, target_type, created_at
        ) VALUES (?, ?, ?, ?, ?);`,
        [
          rule.id,
          rule.matchPattern,
          rule.targetCategoryId,
          rule.targetType ?? 'EXPENSE',
          rule.createdAt ?? Date.now(),
        ]
      );
    }

    for (const key of EXPORTABLE_PREFERENCE_KEYS) {
      const val = payload.preferences[key];
      if (typeof val === 'string') {
        setPreference(key, val);
      }
    }
  });

  // Ensure default categories & fallback Cash Wallet exist if backup was empty
  seedDefaultData(db);
}

/**
 * Loads all existing fingerprint hashes in a single query for O(1) duplicate
 * checks during high-volume SMS batch ingestion (1,000+ alerts).
 */
export function getAllFingerprintHashes(): Set<string> {
  const db = getDb();
  const rows = db.getAllSync<{ fingerprint_hash: string }>(
    'SELECT fingerprint_hash FROM transactions WHERE fingerprint_hash IS NOT NULL;'
  );
  const set = new Set<string>();
  for (const row of rows) {
    set.add(row.fingerprint_hash);
  }
  return set;
}

export function runInDbTransaction<T>(fn: () => T): T {
  const db = getDb();
  let result!: T;
  db.withTransactionSync(() => {
    result = fn();
  });
  return result;
}

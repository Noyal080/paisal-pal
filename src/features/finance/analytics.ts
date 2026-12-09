export type TransactionType = 'EXPENSE' | 'INCOME' | 'TRANSFER';
export type TransactionSource = 'SMS' | 'NOTIFICATION' | 'MANUAL' | 'IMPORT';
export type AccountType = 'BANK' | 'EWALLET' | 'CASH';

export interface CategoryBreakdownItem {
  categoryId: string;
  categoryName: string;
  color: string;
  icon: string;
  totalPaisa: number;
  percentage: number;
  count: number;
}

export interface AccountFlowItem {
  accountId: string;
  accountName: string;
  accountType: AccountType;
  expensePaisa: number;
  incomePaisa: number;
}

export interface ChannelBreakdownItem {
  channel: AccountType;
  label: string;
  expensePaisa: number;
  incomePaisa: number;
  expenseSharePct: number;
  incomeSharePct: number;
  transactionCount: number;
}

export interface MerchantBreakdownItem {
  merchant: string;
  totalPaisa: number;
  count: number;
  percentage: number;
  categoryName: string;
  categoryColor: string;
}

export interface MonthlyTrendBucketInput {
  year: number;
  month: number;
  startMs: number;
  endMs: number;
  label: string;
  shortLabel: string;
  axisLabel: string;
}

export interface MonthlyTrendPoint {
  year: number;
  month: number;
  label: string;
  shortLabel: string;
  axisLabel: string;
  gainPaisa: number;
  expensePaisa: number;
  netPaisa: number;
  transactionCount: number;
}

export interface BudgetAlertInput {
  id: string;
  categoryName: string;
  categoryColor: string;
  amountPaisa: number;
  spentPaisa: number;
  remainingPaisa: number;
  usedPct: number;
  alertThresholdPct: number;
}

export interface BudgetAlertSummary<T extends BudgetAlertInput = BudgetAlertInput> {
  exceeded: T[];
  warning: T[];
  totalAlerts: number;
}

export interface CashflowSummary {
  totalGainPaisa: number;
  totalExpenditurePaisa: number;
  totalTransferPaisa: number;
  netSavingsPaisa: number;
  savingsRatePct: number;
  transactionCount: number;
}

export interface AnalyticsTransactionInput {
  type: TransactionType;
  amountPaisa: number;
  occurredAt?: number;
  merchant?: string | null;
  categoryId: string | null;
  categoryName?: string | null;
  categoryColor?: string | null;
  categoryIcon?: string | null;
  accountId: string;
  accountName?: string | null;
  accountType?: AccountType | null;
}

/**
 * Computes pure Expenditure vs. Gain totals.
 * Strictly excludes TRANSFER rows from both Gain and Expenditure so wallet loads
 * (e.g., Bank -> eSewa) never inflate personal finance totals.
 */
export function computeCashflowSummary(
  transactions: readonly AnalyticsTransactionInput[]
): CashflowSummary {
  let totalGainPaisa = 0;
  let totalExpenditurePaisa = 0;
  let totalTransferPaisa = 0;

  for (const tx of transactions) {
    const amount = Math.max(0, Math.round(tx.amountPaisa));
    if (tx.type === 'INCOME') {
      totalGainPaisa += amount;
    } else if (tx.type === 'EXPENSE') {
      totalExpenditurePaisa += amount;
    } else if (tx.type === 'TRANSFER') {
      totalTransferPaisa += amount;
    }
  }

  const netSavingsPaisa = totalGainPaisa - totalExpenditurePaisa;
  const savingsRatePct =
    totalGainPaisa > 0
      ? Math.round((netSavingsPaisa / totalGainPaisa) * 1000) / 10
      : 0;

  return {
    totalGainPaisa,
    totalExpenditurePaisa,
    totalTransferPaisa,
    netSavingsPaisa,
    savingsRatePct,
    transactionCount: transactions.length,
  };
}

export function computeCategoryBreakdown(
  transactions: readonly AnalyticsTransactionInput[],
  targetType: 'EXPENSE' | 'INCOME' = 'EXPENSE'
): CategoryBreakdownItem[] {
  const buckets = new Map<string, CategoryBreakdownItem>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.type !== targetType) continue;
    const amount = Math.max(0, Math.round(tx.amountPaisa));
    grandTotal += amount;

    const key = tx.categoryId ?? 'uncategorized';
    const existing = buckets.get(key);
    if (existing) {
      existing.totalPaisa += amount;
      existing.count += 1;
    } else {
      buckets.set(key, {
        categoryId: key,
        categoryName: tx.categoryName ?? 'Uncategorized',
        color: tx.categoryColor ?? '#64748B',
        icon: tx.categoryIcon ?? 'tag',
        totalPaisa: amount,
        percentage: 0,
        count: 1,
      });
    }
  }

  const items = Array.from(buckets.values()).sort(
    (a, b) => b.totalPaisa - a.totalPaisa
  );

  for (const item of items) {
    item.percentage =
      grandTotal > 0 ? Math.round((item.totalPaisa / grandTotal) * 1000) / 10 : 0;
  }

  return items;
}

export function computeAccountFlow(
  transactions: readonly AnalyticsTransactionInput[]
): AccountFlowItem[] {
  const map = new Map<string, AccountFlowItem>();

  for (const tx of transactions) {
    if (tx.type === 'TRANSFER') continue;
    const amount = Math.max(0, Math.round(tx.amountPaisa));
    const existing = map.get(tx.accountId) ?? {
      accountId: tx.accountId,
      accountName: tx.accountName ?? 'Account',
      accountType: tx.accountType ?? 'BANK',
      expensePaisa: 0,
      incomePaisa: 0,
    };

    if (tx.type === 'EXPENSE') {
      existing.expensePaisa += amount;
    } else if (tx.type === 'INCOME') {
      existing.incomePaisa += amount;
    }
    map.set(tx.accountId, existing);
  }

  return Array.from(map.values()).sort(
    (a, b) => b.expensePaisa + b.incomePaisa - (a.expensePaisa + a.incomePaisa)
  );
}

const CHANNEL_LABELS: Record<AccountType, string> = {
  BANK: 'Banks',
  EWALLET: 'E-Wallets',
  CASH: 'Cash',
};

/**
 * Aggregates Expenditure and Gain across payment channels (Banks, E-Wallets, Cash),
 * strictly excluding TRANSFER transactions to avoid double-counting wallet loads.
 */
export function computeChannelBreakdown(
  transactions: readonly AnalyticsTransactionInput[]
): ChannelBreakdownItem[] {
  const buckets = new Map<AccountType, ChannelBreakdownItem>();
  let totalExpense = 0;
  let totalIncome = 0;

  for (const tx of transactions) {
    if (tx.type === 'TRANSFER') continue;
    const channel: AccountType = tx.accountType ?? 'CASH';
    const amount = Math.max(0, Math.round(tx.amountPaisa));

    const existing = buckets.get(channel) ?? {
      channel,
      label: CHANNEL_LABELS[channel],
      expensePaisa: 0,
      incomePaisa: 0,
      expenseSharePct: 0,
      incomeSharePct: 0,
      transactionCount: 0,
    };

    if (tx.type === 'EXPENSE') {
      existing.expensePaisa += amount;
      totalExpense += amount;
    } else if (tx.type === 'INCOME') {
      existing.incomePaisa += amount;
      totalIncome += amount;
    }
    existing.transactionCount += 1;
    buckets.set(channel, existing);
  }

  const items = Array.from(buckets.values());
  for (const item of items) {
    item.expenseSharePct =
      totalExpense > 0
        ? Math.round((item.expensePaisa / totalExpense) * 1000) / 10
        : 0;
    item.incomeSharePct =
      totalIncome > 0
        ? Math.round((item.incomePaisa / totalIncome) * 1000) / 10
        : 0;
  }

  return items.sort(
    (a, b) =>
      b.expensePaisa - a.expensePaisa ||
      b.incomePaisa - a.incomePaisa ||
      b.transactionCount - a.transactionCount
  );
}

/**
 * Aggregates top spending merchants in a period, sorted by total expenditure descending.
 */
export function computeTopMerchants(
  transactions: readonly AnalyticsTransactionInput[],
  limit = 5
): MerchantBreakdownItem[] {
  const map = new Map<string, MerchantBreakdownItem>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.type !== 'EXPENSE') continue;
    const rawName = (tx.merchant ?? '').trim();
    if (!rawName) continue;

    const amount = Math.max(0, Math.round(tx.amountPaisa));
    grandTotal += amount;

    const key = rawName.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.totalPaisa += amount;
      existing.count += 1;
    } else {
      map.set(key, {
        merchant: rawName,
        totalPaisa: amount,
        count: 1,
        percentage: 0,
        categoryName: tx.categoryName ?? 'Uncategorized',
        categoryColor: tx.categoryColor ?? '#64748B',
      });
    }
  }

  const sorted = Array.from(map.values()).sort(
    (a, b) => b.totalPaisa - a.totalPaisa || b.count - a.count
  );

  for (const item of sorted) {
    item.percentage =
      grandTotal > 0 ? Math.round((item.totalPaisa / grandTotal) * 1000) / 10 : 0;
  }

  return sorted.slice(0, Math.max(1, limit));
}

/**
 * Buckets Gain and Expenditure into AD or BS monthly intervals for multi-month trend charts.
 * Strictly ignores TRANSFER transactions.
 */
export function computeMonthlyTrend(
  transactions: readonly AnalyticsTransactionInput[],
  buckets: readonly MonthlyTrendBucketInput[]
): MonthlyTrendPoint[] {
  const points: MonthlyTrendPoint[] = buckets.map((b) => ({
    year: b.year,
    month: b.month,
    label: b.label,
    shortLabel: b.shortLabel,
    axisLabel: b.axisLabel,
    gainPaisa: 0,
    expensePaisa: 0,
    netPaisa: 0,
    transactionCount: 0,
  }));

  for (const tx of transactions) {
    if (tx.type === 'TRANSFER') continue;
    if (typeof tx.occurredAt !== 'number') continue;

    const amount = Math.max(0, Math.round(tx.amountPaisa));
    for (let i = 0; i < buckets.length; i++) {
      const bucket = buckets[i];
      if (tx.occurredAt >= bucket.startMs && tx.occurredAt <= bucket.endMs) {
        if (tx.type === 'INCOME') {
          points[i].gainPaisa += amount;
        } else if (tx.type === 'EXPENSE') {
          points[i].expensePaisa += amount;
        }
        points[i].transactionCount += 1;
        break;
      }
    }
  }

  for (const pt of points) {
    pt.netPaisa = pt.gainPaisa - pt.expensePaisa;
  }

  return points;
}

/**
 * Splits category budgets into exceeded (>= 100%) and warning (>= alertThresholdPct) groups.
 */
export function computeBudgetAlerts<T extends BudgetAlertInput>(
  budgets: readonly T[]
): BudgetAlertSummary<T> {
  const exceeded: T[] = [];
  const warning: T[] = [];

  for (const b of budgets) {
    if (b.usedPct >= 100) {
      exceeded.push(b);
    } else if (b.usedPct >= b.alertThresholdPct) {
      warning.push(b);
    }
  }

  exceeded.sort((a, b) => b.usedPct - a.usedPct);
  warning.sort((a, b) => b.usedPct - a.usedPct);

  return {
    exceeded,
    warning,
    totalAlerts: exceeded.length + warning.length,
  };
}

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

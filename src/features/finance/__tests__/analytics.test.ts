import { describe, expect, it } from 'vitest';
import { getTrailingMonthBounds, bsDateToUtcTimestamp } from '@/features/calendar/bsCalendar';
import {
  computeAccountFlow,
  computeBudgetAlerts,
  computeCashflowSummary,
  computeCategoryBreakdown,
  computeChannelBreakdown,
  computeMonthlyTrend,
  computeTopMerchants,
  type AnalyticsTransactionInput,
} from '../analytics';

const SAMPLE_TXS: AnalyticsTransactionInput[] = [
  {
    type: 'INCOME',
    amountPaisa: 8500000, // Rs. 85,000 salary
    categoryId: 'cat-salary',
    categoryName: 'Salary',
    categoryColor: '#059669',
    categoryIcon: 'briefcase',
    accountId: 'acc-nabil',
    accountName: 'Nabil Bank',
    accountType: 'BANK',
  },
  {
    type: 'TRANSFER',
    amountPaisa: 1500000, // Rs. 15,000 Nabil -> eSewa load (MUST NOT inflate spend or gain!)
    categoryId: null,
    accountId: 'acc-nabil',
    accountName: 'Nabil Bank',
    accountType: 'BANK',
  },
  {
    type: 'EXPENSE',
    amountPaisa: 1200000, // Rs. 12,000 rent
    categoryId: 'cat-rent',
    categoryName: 'Rent & Housing',
    categoryColor: '#6366F1',
    categoryIcon: 'home',
    accountId: 'acc-nabil',
    accountName: 'Nabil Bank',
    accountType: 'BANK',
  },
  {
    type: 'EXPENSE',
    amountPaisa: 300000, // Rs. 3,000 food
    categoryId: 'cat-food',
    categoryName: 'Food & Dining',
    categoryColor: '#F97316',
    categoryIcon: 'utensils',
    accountId: 'acc-esewa',
    accountName: 'eSewa',
    accountType: 'EWALLET',
  },
  {
    type: 'EXPENSE',
    amountPaisa: 500000, // Rs. 5,000 food
    categoryId: 'cat-food',
    categoryName: 'Food & Dining',
    categoryColor: '#F97316',
    categoryIcon: 'utensils',
    accountId: 'acc-cash',
    accountName: 'Cash Wallet',
    accountType: 'CASH',
  },
];

describe('Finance Cashflow & Analytics Engine', () => {
  it('excludes TRANSFER transactions from both Gain and Expenditure totals', () => {
    const summary = computeCashflowSummary(SAMPLE_TXS);
    expect(summary.totalGainPaisa).toBe(8500000);
    expect(summary.totalExpenditurePaisa).toBe(2000000);
    expect(summary.totalTransferPaisa).toBe(1500000);
    expect(summary.netSavingsPaisa).toBe(6500000);
    expect(summary.savingsRatePct).toBe(76.5);
    expect(summary.transactionCount).toBe(5);
  });

  it('computes sorted category breakdown percentages accurately', () => {
    const breakdown = computeCategoryBreakdown(SAMPLE_TXS, 'EXPENSE');
    expect(breakdown).toHaveLength(2);
    expect(breakdown[0].categoryId).toBe('cat-rent');
    expect(breakdown[0].totalPaisa).toBe(1200000);
    expect(breakdown[0].percentage).toBe(60);
    expect(breakdown[1].categoryId).toBe('cat-food');
    expect(breakdown[1].totalPaisa).toBe(800000);
    expect(breakdown[1].percentage).toBe(40);
    expect(breakdown[1].count).toBe(2);
  });

  it('computes account-wise flow while ignoring neutral transfers', () => {
    const flows = computeAccountFlow(SAMPLE_TXS);
    const nabil = flows.find((f) => f.accountId === 'acc-nabil');
    const esewa = flows.find((f) => f.accountId === 'acc-esewa');
    expect(nabil).toEqual({
      accountId: 'acc-nabil',
      accountName: 'Nabil Bank',
      accountType: 'BANK',
      incomePaisa: 8500000,
      expensePaisa: 1200000,
    });
    expect(esewa).toEqual({
      accountId: 'acc-esewa',
      accountName: 'eSewa',
      accountType: 'EWALLET',
      incomePaisa: 0,
      expensePaisa: 300000,
    });
  });

  it('aggregates channel breakdown across Banks, E-Wallets, and Cash while excluding transfers', () => {
    const channels = computeChannelBreakdown(SAMPLE_TXS);
    expect(channels).toHaveLength(3);
    expect(channels[0].channel).toBe('BANK');
    expect(channels[0].expensePaisa).toBe(1200000);
    expect(channels[0].incomePaisa).toBe(8500000);
    expect(channels[0].expenseSharePct).toBe(60);
    expect(channels[0].incomeSharePct).toBe(100);

    const cash = channels.find((c) => c.channel === 'CASH');
    const wallet = channels.find((c) => c.channel === 'EWALLET');
    expect(cash?.expenseSharePct).toBe(25);
    expect(wallet?.expenseSharePct).toBe(15);
  });

  it('computes top spending merchants case-insensitively and ignores income/transfers', () => {
    const merchantTxs: AnalyticsTransactionInput[] = [
      {
        type: 'EXPENSE',
        amountPaisa: 450000,
        merchant: 'Bhatbhateni Supermarket',
        categoryId: 'cat-groceries',
        categoryName: 'Groceries',
        categoryColor: '#84CC16',
        accountId: 'acc-nabil',
      },
      {
        type: 'EXPENSE',
        amountPaisa: 150000,
        merchant: 'bhatbhateni supermarket',
        categoryId: 'cat-groceries',
        categoryName: 'Groceries',
        categoryColor: '#84CC16',
        accountId: 'acc-nabil',
      },
      {
        type: 'EXPENSE',
        amountPaisa: 200000,
        merchant: 'Foodmandu',
        categoryId: 'cat-food',
        categoryName: 'Food & Dining',
        categoryColor: '#F97316',
        accountId: 'acc-esewa',
      },
      {
        type: 'INCOME',
        amountPaisa: 9000000,
        merchant: 'Employer Salary',
        categoryId: 'cat-salary',
        accountId: 'acc-nabil',
      },
    ];

    const top = computeTopMerchants(merchantTxs, 5);
    expect(top).toHaveLength(2);
    expect(top[0]).toMatchObject({
      merchant: 'Bhatbhateni Supermarket',
      totalPaisa: 600000,
      count: 2,
      percentage: 75,
    });
    expect(top[1]).toMatchObject({
      merchant: 'Foodmandu',
      totalPaisa: 200000,
      count: 1,
      percentage: 25,
    });
  });

  it('buckets multi-month BS cashflow trends accurately and excludes transfers', () => {
    const buckets = getTrailingMonthBounds('BS', 2083, 8, 3); // Ashwin, Kartik, Mangsir 2083
    const txs: AnalyticsTransactionInput[] = [
      {
        type: 'INCOME',
        amountPaisa: 8000000,
        occurredAt: bsDateToUtcTimestamp({ year: 2083, month: 6, day: 5 }, 10),
        categoryId: 'cat-salary',
        accountId: 'acc-nabil',
      },
      {
        type: 'EXPENSE',
        amountPaisa: 3000000,
        occurredAt: bsDateToUtcTimestamp({ year: 2083, month: 6, day: 12 }, 15),
        categoryId: 'cat-rent',
        accountId: 'acc-nabil',
      },
      {
        type: 'TRANSFER',
        amountPaisa: 2500000,
        occurredAt: bsDateToUtcTimestamp({ year: 2083, month: 7, day: 10 }, 12),
        categoryId: null,
        accountId: 'acc-nabil',
      },
      {
        type: 'EXPENSE',
        amountPaisa: 1200000,
        occurredAt: bsDateToUtcTimestamp({ year: 2083, month: 8, day: 18 }, 9),
        categoryId: 'cat-food',
        accountId: 'acc-esewa',
      },
    ];

    const trend = computeMonthlyTrend(txs, buckets);
    expect(trend).toHaveLength(3);
    expect(trend[0].gainPaisa).toBe(8000000);
    expect(trend[0].expensePaisa).toBe(3000000);
    expect(trend[0].netPaisa).toBe(5000000);
    // Kartik only had a TRANSFER -> must remain 0/0
    expect(trend[1].gainPaisa).toBe(0);
    expect(trend[1].expensePaisa).toBe(0);
    // Mangsir has 12,000 expense -> -12,000 net
    expect(trend[2].expensePaisa).toBe(1200000);
    expect(trend[2].netPaisa).toBe(-1200000);
  });

  it('classifies exceeded (>=100%) and warning (>=threshold) budget alerts cleanly', () => {
    const alerts = computeBudgetAlerts([
      {
        id: 'b1',
        categoryName: 'Food',
        categoryColor: '#F97316',
        amountPaisa: 500000,
        spentPaisa: 550000,
        remainingPaisa: -50000,
        usedPct: 110,
        alertThresholdPct: 80,
      },
      {
        id: 'b2',
        categoryName: 'Utilities',
        categoryColor: '#EAB308',
        amountPaisa: 300000,
        spentPaisa: 255000,
        remainingPaisa: 45000,
        usedPct: 85,
        alertThresholdPct: 80,
      },
      {
        id: 'b3',
        categoryName: 'Transport',
        categoryColor: '#3B82F6',
        amountPaisa: 400000,
        spentPaisa: 100000,
        remainingPaisa: 300000,
        usedPct: 25,
        alertThresholdPct: 80,
      },
    ]);

    expect(alerts.totalAlerts).toBe(2);
    expect(alerts.exceeded.map((b) => b.id)).toEqual(['b1']);
    expect(alerts.warning.map((b) => b.id)).toEqual(['b2']);
  });
});

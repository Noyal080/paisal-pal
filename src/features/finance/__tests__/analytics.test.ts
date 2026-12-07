import { describe, expect, it } from 'vitest';
import {
  computeAccountFlow,
  computeCashflowSummary,
  computeCategoryBreakdown,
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
});

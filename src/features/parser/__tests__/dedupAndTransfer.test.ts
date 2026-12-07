import { describe, expect, it } from 'vitest';
import { computeCashflowSummary } from '@/features/finance/analytics';
import { parseBatchMessages, parseFinancialMessage } from '../pipeline';
import type { CustomMerchantRule, RawFinancialMessage } from '../types';

const BASE_TIME = Date.UTC(2026, 11, 5, 10, 0, 0);

describe('Deduplication, Self-Transfer Pairing & Custom Rules', () => {
  it('deduplicates simultaneous SMS + Push Notification for the same eSewa payment while retaining balance/refId', () => {
    const messages: RawFinancialMessage[] = [
      {
        id: 'push-1',
        sender: 'Payment Successful',
        packageName: 'com.f1soft.esewa',
        title: 'Payment Successful',
        body: 'Rs. 1,850.00 paid for WorldLink Internet via eSewa.',
        receivedAt: BASE_TIME,
        source: 'NOTIFICATION',
      },
      {
        id: 'sms-1',
        sender: 'eSewa',
        body: 'Your payment of NPR 1,850.00 for WorldLink Internet was successful. Ref: ESW98123. Avail Bal: NPR 6,420.00',
        receivedAt: BASE_TIME + 18_000, // 18 seconds later
        source: 'SMS',
      },
    ];

    const result = parseBatchMessages(messages);
    expect(result.candidates).toHaveLength(1);
    expect(result.duplicatesInBatch).toBe(1);
    expect(result.candidates[0].amountPaisa).toBe(185000);
    expect(result.candidates[0].availableBalancePaisa).toBe(642000);
    expect(result.candidates[0].referenceId).toBe('ESW98123');
  });

  it('keeps two equal-amount transactions distinct when they carry different Ref IDs', () => {
    const messages: RawFinancialMessage[] = [
      {
        id: 'sms-a',
        sender: 'eSewa',
        body: 'You have sent NPR 100.00 to Tea Shop. Ref: REFAAA11. Bal: NPR 900.00',
        receivedAt: BASE_TIME,
        source: 'SMS',
      },
      {
        id: 'sms-b',
        sender: 'eSewa',
        body: 'You have sent NPR 100.00 to Tea Shop. Ref: REFBBB22. Bal: NPR 800.00',
        receivedAt: BASE_TIME + 45_000,
        source: 'SMS',
      },
    ];

    const result = parseBatchMessages(messages);
    expect(result.candidates).toHaveLength(2);
    expect(result.duplicatesInBatch).toBe(0);
  });

  it('pairs Bank Debit + eSewa Wallet Load within 15 minutes into a single neutral TRANSFER', () => {
    const messages: RawFinancialMessage[] = [
      {
        id: 'bank-load',
        sender: 'NabilBank',
        body: 'Dear Customer, Your A/C 001***4821 is debited by NPR 10,000.00 for Load eSewa. Avail Bal: NPR 50,000.00',
        receivedAt: BASE_TIME,
        source: 'SMS',
      },
      {
        id: 'esewa-load',
        sender: 'eSewa',
        packageName: 'com.f1soft.esewa',
        body: 'NPR 10,000.00 has been loaded to your eSewa wallet from Nabil Bank. Balance: NPR 12,500.00',
        receivedAt: BASE_TIME + 2 * 60_000, // 2 mins later
        source: 'NOTIFICATION',
      },
    ];

    const result = parseBatchMessages(messages);
    expect(result.transfersPaired).toBe(1);
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0].type).toBe('TRANSFER');
    expect(result.candidates[0].categoryId).toBeNull();
    expect(result.candidates[0].targetWalletHint).toBe('ESEWA');

    // Verify cashflow engine excludes this transfer from Expenditure & Gain
    const summary = computeCashflowSummary(
      result.candidates.map((c) => ({
        type: c.type,
        amountPaisa: c.amountPaisa,
        categoryId: c.categoryId,
        accountId: 'acc-1',
      }))
    );
    expect(summary.totalExpenditurePaisa).toBe(0);
    expect(summary.totalGainPaisa).toBe(0);
    expect(summary.totalTransferPaisa).toBe(1000000);
  });

  it('does NOT pair Bank Debit + Wallet Credit when amounts differ or time exceeds 15 minutes', () => {
    const messages: RawFinancialMessage[] = [
      {
        id: 'bank-1',
        sender: 'NabilBank',
        body: 'Your A/C ***4821 is debited by NPR 5,000.00 at Bhatbhateni.',
        receivedAt: BASE_TIME,
        source: 'SMS',
      },
      {
        id: 'esewa-1',
        sender: 'eSewa',
        body: 'You have received NPR 5,000.00 from Hari.',
        receivedAt: BASE_TIME + 45 * 60_000, // 45 mins later (> 15m window)
        source: 'SMS',
      },
    ];

    const result = parseBatchMessages(messages);
    expect(result.transfersPaired).toBe(0);
    expect(result.candidates).toHaveLength(2);
    expect(result.candidates[0].type).toBe('EXPENSE');
    expect(result.candidates[1].type).toBe('INCOME');
  });

  it('applies user-trained custom merchant rules ahead of built-in rules', () => {
    const customRules: CustomMerchantRule[] = [
      {
        id: 'rule-1',
        matchPattern: 'bhatbhateni',
        targetCategoryId: 'cat-family',
        targetType: 'EXPENSE',
      },
    ];

    const outcome = parseFinancialMessage(
      {
        id: 'custom-rule-tx',
        sender: 'NabilBank',
        body: 'Your A/C 001***4821 is debited by NPR 2,500.00 at Bhatbhateni Supermarket.',
        receivedAt: BASE_TIME,
        source: 'SMS',
      },
      customRules
    );

    expect(outcome.status).toBe('PARSED');
    if (outcome.status === 'PARSED') {
      expect(outcome.candidate.categoryId).toBe('cat-family');
      expect(outcome.candidate.matchedRuleName).toBe('custom:bhatbhateni');
    }
  });
});

import { describe, expect, it } from 'vitest';
import type { TransactionWithMeta } from '@/db/types';
import { adDateToUtcTimestamp } from '@/features/calendar/bsCalendar';
import {
  decryptAndValidateVault,
  inspectEncryptedBackupEnvelope,
  serializeAndEncryptVault,
  type VaultBackupPayload,
} from '../backupService';
import { buildTransactionsCsv, escapeCsvCell } from '../csvExport';

describe('Offline CSV Report Export (AD + BS Columns)', () => {
  it('escapes commas, quotes, newlines, and guards spreadsheet formulas', () => {
    expect(escapeCsvCell('Bhatbhateni, KTM')).toBe('"Bhatbhateni, KTM"');
    expect(escapeCsvCell('Cafe "Himalaya"')).toBe('"Cafe ""Himalaya"""');
    expect(escapeCsvCell('=CMD|calc', { guardFormula: true })).toBe("'=CMD|calc");
    expect(escapeCsvCell('+9779841000000', { guardFormula: true })).toBe(
      "'+9779841000000"
    );
    expect(escapeCsvCell(1850.5)).toBe('1850.5');
  });

  it('exports transactions with exact AD date, BS date, BS month, NPT time, and NPR amounts', () => {
    const occurredAt = adDateToUtcTimestamp(
      { year: 2026, month: 12, day: 5 },
      14,
      30
    );

    const sampleTxs: TransactionWithMeta[] = [
      {
        id: 'tx-1',
        accountId: 'acc-1',
        categoryId: 'cat-groceries',
        type: 'EXPENSE',
        amountPaisa: 485050,
        occurredAt,
        merchant: 'Bhatbhateni, Maharajgunj',
        source: 'SMS',
        fingerprintHash: 'paisapal_abc',
        linkedTransferId: null,
        transferToAccountId: null,
        confidenceScore: 0.98,
        needsReview: false,
        note: 'Ref: FP1234',
        createdAt: occurredAt,
        accountName: 'Nabil Bank',
        accountType: 'BANK',
        accountColor: '#047857',
        transferToAccountName: null,
        categoryName: 'Groceries',
        categoryColor: '#10B981',
        categoryIcon: 'shopping-cart',
      },
      {
        id: 'tx-2',
        accountId: 'acc-1',
        categoryId: null,
        type: 'TRANSFER',
        amountPaisa: 1000000,
        occurredAt,
        merchant: 'Load eSewa Wallet',
        source: 'SMS',
        fingerprintHash: 'paisapal_def',
        linkedTransferId: null,
        transferToAccountId: 'acc-2',
        confidenceScore: 0.99,
        needsReview: false,
        note: null,
        createdAt: occurredAt,
        accountName: 'Nabil Bank',
        accountType: 'BANK',
        accountColor: '#047857',
        transferToAccountName: 'eSewa',
        categoryName: null,
        categoryColor: null,
        categoryIcon: null,
      },
    ];

    const csv = buildTransactionsCsv(sampleTxs, { includeBom: true });
    expect(csv.startsWith('\uFEFF')).toBe(true);

    const lines = csv.slice(1).trim().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(
      'Date (AD),Date (BS),BS Month,Time (NPT),Type,Amount (NPR),Amount (Paisa),Merchant,Category,Account,Transfer To,Source,Needs Review,Note'
    );

    // 2026-12-05 AD === 2083-08-19 BS (Mangsir 2083)
    expect(lines[1]).toContain('2026-12-05,2083-08-19,Mangsir 2083,14:30');
    expect(lines[1]).toContain('EXPENSE,4850.50,485050');
    expect(lines[1]).toContain('"Bhatbhateni, Maharajgunj"');

    // Transfer row includes destination account and Transfer category label
    expect(lines[2]).toContain('TRANSFER,10000.00,1000000');
    expect(lines[2]).toContain(',Transfer,Nabil Bank,eSewa,SMS,No,');
  });
});

describe('Encrypted Local Backup & Restore Service', () => {
  const samplePayload: VaultBackupPayload = {
    app: 'PaisaPal',
    schemaVersion: 1,
    exportedAt: 1765255000000,
    accounts: [
      {
        id: 'acc-nabil',
        name: 'Nabil Bank',
        type: 'BANK',
        providerCode: 'NABIL',
        maskedNumber: '4821',
        balancePaisa: 12500000,
        balanceUpdatedAt: 1765250000000,
        color: '#047857',
        isArchived: false,
        createdAt: 1765200000000,
      },
    ],
    categories: [
      {
        id: 'cat-food',
        name: 'Food & Dining',
        type: 'EXPENSE',
        icon: 'utensils',
        color: '#F59E0B',
        isDefault: true,
        sortOrder: 1,
      },
    ],
    transactions: [
      {
        id: 'tx-100',
        accountId: 'acc-nabil',
        categoryId: 'cat-food',
        type: 'EXPENSE',
        amountPaisa: 124000,
        occurredAt: 1765250000000,
        merchant: 'Foodmandu Order',
        source: 'NOTIFICATION',
        fingerprintHash: 'paisapal_1234',
        linkedTransferId: null,
        transferToAccountId: null,
        confidenceScore: 0.96,
        needsReview: false,
        note: 'Momo & Thukpa',
        createdAt: 1765250000000,
      },
    ],
    budgets: [
      {
        id: 'bdg-1',
        categoryId: 'cat-food',
        amountPaisa: 800000,
        calendarMode: 'BS',
        alertThresholdPct: 80,
        createdAt: 1765200000000,
      },
    ],
    merchantRules: [
      {
        id: 'rule-1',
        matchPattern: 'sajha sahakari',
        targetCategoryId: 'cat-food',
        targetType: 'EXPENSE',
        createdAt: 1765200000000,
      },
    ],
    preferences: {
      calendar_mode: 'BS',
      nepali_digits: '1',
      // Simulate an unexpected sensitive key to confirm export strips it
      app_lock_enabled: '1',
      security_pin_web_fallback_v1: 'SHOULD_NOT_BE_EXPORTED',
    },
  };

  it('encrypts, inspects metadata, decrypts, validates schema, and strips sensitive prefs', () => {
    const encryptedJson = serializeAndEncryptVault(
      samplePayload,
      'NepalVault!2083',
      { iterations: 2000 }
    );

    // Ciphertext must not contain sensitive plaintext
    expect(encryptedJson).not.toContain('Foodmandu');
    expect(encryptedJson).not.toContain('SHOULD_NOT_BE_EXPORTED');

    const inspected = inspectEncryptedBackupEnvelope(encryptedJson);
    expect(inspected.format).toBe('PAISAPAL_ENCRYPTED_BACKUP');
    expect(inspected.version).toBe(1);
    expect(inspected.cipher).toBe('CHACHA20-HMAC-SHA256');

    const { payload, summary } = decryptAndValidateVault(
      encryptedJson,
      'NepalVault!2083'
    );

    expect(summary.accountCount).toBe(1);
    expect(summary.transactionCount).toBe(1);
    expect(summary.budgetCount).toBe(1);
    expect(summary.merchantRuleCount).toBe(1);
    expect(payload.transactions[0].merchant).toBe('Foodmandu Order');

    // Sensitive preferences must be stripped
    expect(payload.preferences.calendar_mode).toBe('BS');
    expect(payload.preferences.nepali_digits).toBe('1');
    expect(payload.preferences.app_lock_enabled).toBeUndefined();
    expect(payload.preferences.security_pin_web_fallback_v1).toBeUndefined();
  });

  it('rejects malformed files and wrong passphrases cleanly', () => {
    expect(() => inspectEncryptedBackupEnvelope('not json')).toThrow(
      /not valid JSON/i
    );
    expect(() => inspectEncryptedBackupEnvelope('{"foo":"bar"}')).toThrow(
      /not a recognized PaisaPal/i
    );

    const encryptedJson = serializeAndEncryptVault(
      samplePayload,
      'CorrectPass99',
      { iterations: 2000 }
    );
    expect(() =>
      decryptAndValidateVault(encryptedJson, 'WrongPass99')
    ).toThrow(/Incorrect passphrase/i);
  });
});

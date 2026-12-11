import type {
  AccountRecord,
  BudgetRecord,
  CategoryRecord,
  MerchantRuleRecord,
  TransactionRecord,
} from '@/db/types';
import {
  decryptBackupPayload,
  encryptBackupPayload,
  type EncryptedEnvelope,
  type RandomBytesProvider,
} from '@/features/security/crypto';

export const VAULT_BACKUP_SCHEMA_VERSION = 1;

/** Only non-sensitive UI preferences are included in portable backups (never PIN hashes). */
export const EXPORTABLE_PREFERENCE_KEYS = [
  'calendar_mode',
  'nepali_digits',
  'atm_to_cash_transfer',
  'theme_mode',
] as const;

export interface BackupMerchantRuleRecord {
  id: string;
  matchPattern: string;
  targetCategoryId: string;
  targetType: MerchantRuleRecord['targetType'];
  createdAt: number;
}

export interface VaultBackupPayload {
  app: 'PaisaPal';
  schemaVersion: 1;
  exportedAt: number;
  accounts: AccountRecord[];
  categories: CategoryRecord[];
  transactions: TransactionRecord[];
  budgets: BudgetRecord[];
  merchantRules: BackupMerchantRuleRecord[];
  preferences: Record<string, string>;
}

export interface VaultBackupSummary {
  exportedAt: number;
  accountCount: number;
  categoryCount: number;
  transactionCount: number;
  budgetCount: number;
  merchantRuleCount: number;
}

export interface InspectedBackupEnvelope {
  format: string;
  version: number;
  cipher: string;
  kdf: string;
  createdAt: number;
  envelope: EncryptedEnvelope;
}

export function summarizeVaultPayload(
  payload: VaultBackupPayload
): VaultBackupSummary {
  return {
    exportedAt: payload.exportedAt,
    accountCount: payload.accounts.length,
    categoryCount: payload.categories.length,
    transactionCount: payload.transactions.length,
    budgetCount: payload.budgets.length,
    merchantRuleCount: payload.merchantRules.length,
  };
}

export function serializeAndEncryptVault(
  payload: VaultBackupPayload,
  passphrase: string,
  options: {
    getRandomBytes?: RandomBytesProvider;
    iterations?: number;
  } = {}
): string {
  const safePrefs: Record<string, string> = {};
  for (const key of EXPORTABLE_PREFERENCE_KEYS) {
    if (typeof payload.preferences[key] === 'string') {
      safePrefs[key] = payload.preferences[key];
    }
  }

  const sanitized: VaultBackupPayload = {
    ...payload,
    app: 'PaisaPal',
    schemaVersion: 1,
    preferences: safePrefs,
  };

  const envelope = encryptBackupPayload(JSON.stringify(sanitized), passphrase, {
    getRandomBytes: options.getRandomBytes,
    iterations: options.iterations,
    createdAt: sanitized.exportedAt,
  });

  return JSON.stringify(envelope, null, 2);
}

export function inspectEncryptedBackupEnvelope(
  rawJsonText: string
): InspectedBackupEnvelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJsonText.trim());
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup file structure.');
  }

  const obj = parsed as Partial<EncryptedEnvelope>;
  if (obj.format !== 'PAISAPAL_ENCRYPTED_BACKUP' || obj.version !== 1) {
    throw new Error(
      'This file is not a recognized PaisaPal v1 encrypted backup.'
    );
  }

  if (
    typeof obj.salt !== 'string' ||
    typeof obj.nonce !== 'string' ||
    typeof obj.mac !== 'string' ||
    typeof obj.ciphertext !== 'string'
  ) {
    throw new Error('Backup file is missing required encryption fields.');
  }

  return {
    format: obj.format,
    version: obj.version,
    cipher: String(obj.cipher ?? ''),
    kdf: String(obj.kdf ?? ''),
    createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : Date.now(),
    envelope: obj as EncryptedEnvelope,
  };
}

function assertArray(value: unknown, fieldName: string): asserts value is unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`Corrupted backup payload: "${fieldName}" must be an array.`);
  }
}

export function validateVaultBackupPayload(raw: unknown): VaultBackupPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Decrypted backup payload is not a JSON object.');
  }

  const data = raw as Partial<VaultBackupPayload>;
  if (data.app !== 'PaisaPal' || data.schemaVersion !== 1) {
    throw new Error('Unsupported PaisaPal backup schema version.');
  }

  assertArray(data.accounts, 'accounts');
  assertArray(data.categories, 'categories');
  assertArray(data.transactions, 'transactions');
  assertArray(data.budgets, 'budgets');
  assertArray(data.merchantRules, 'merchantRules');

  for (const acc of data.accounts) {
    const a = acc as Partial<AccountRecord>;
    if (
      typeof a.id !== 'string' ||
      typeof a.name !== 'string' ||
      (a.type !== 'BANK' && a.type !== 'EWALLET' && a.type !== 'CASH') ||
      typeof a.balancePaisa !== 'number'
    ) {
      throw new Error('Corrupted account entry in backup payload.');
    }
  }

  for (const cat of data.categories) {
    const c = cat as Partial<CategoryRecord>;
    if (
      typeof c.id !== 'string' ||
      typeof c.name !== 'string' ||
      (c.type !== 'EXPENSE' && c.type !== 'INCOME')
    ) {
      throw new Error('Corrupted category entry in backup payload.');
    }
  }

  for (const tx of data.transactions) {
    const t = tx as Partial<TransactionRecord>;
    if (
      typeof t.id !== 'string' ||
      typeof t.accountId !== 'string' ||
      (t.type !== 'EXPENSE' && t.type !== 'INCOME' && t.type !== 'TRANSFER') ||
      typeof t.amountPaisa !== 'number' ||
      typeof t.occurredAt !== 'number'
    ) {
      throw new Error('Corrupted transaction entry in backup payload.');
    }
  }

  const safePrefs: Record<string, string> = {};
  if (data.preferences && typeof data.preferences === 'object') {
    for (const key of EXPORTABLE_PREFERENCE_KEYS) {
      const val = (data.preferences as Record<string, unknown>)[key];
      if (typeof val === 'string') {
        safePrefs[key] = val;
      }
    }
  }

  return {
    app: 'PaisaPal',
    schemaVersion: 1,
    exportedAt:
      typeof data.exportedAt === 'number' ? data.exportedAt : Date.now(),
    accounts: data.accounts as AccountRecord[],
    categories: data.categories as CategoryRecord[],
    transactions: data.transactions as TransactionRecord[],
    budgets: data.budgets as BudgetRecord[],
    merchantRules: data.merchantRules as BackupMerchantRuleRecord[],
    preferences: safePrefs,
  };
}

export function decryptAndValidateVault(
  rawJsonText: string,
  passphrase: string
): {
  payload: VaultBackupPayload;
  summary: VaultBackupSummary;
} {
  const inspected = inspectEncryptedBackupEnvelope(rawJsonText);
  const plaintext = decryptBackupPayload(inspected.envelope, passphrase);

  let decoded: unknown;
  try {
    decoded = JSON.parse(plaintext);
  } catch {
    throw new Error('Decrypted backup content is not valid JSON.');
  }

  const payload = validateVaultBackupPayload(decoded);
  return {
    payload,
    summary: summarizeVaultPayload(payload),
  };
}

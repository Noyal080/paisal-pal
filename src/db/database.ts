import * as SQLite from 'expo-sqlite';
import { DEFAULT_CATEGORIES } from './presets';

const DB_NAME = 'paisapal.db';
const SCHEMA_VERSION = 2;

let dbInstance: SQLite.SQLiteDatabase | null = null;

export function getDb(): SQLite.SQLiteDatabase {
  if (!dbInstance) {
    dbInstance = SQLite.openDatabaseSync(DB_NAME);
  }
  return dbInstance;
}

export function initializeDatabase(): SQLite.SQLiteDatabase {
  const db = getDb();

  db.execSync('PRAGMA foreign_keys = ON;');
  db.execSync('PRAGMA journal_mode = WAL;');

  const versionRow = db.getFirstSync<{ user_version: number }>(
    'PRAGMA user_version;'
  );
  const currentVersion = versionRow?.user_version ?? 0;

  if (currentVersion < 1) {
    db.withTransactionSync(() => {
      db.execSync(`
        CREATE TABLE IF NOT EXISTS accounts (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          type TEXT NOT NULL CHECK (type IN ('BANK', 'EWALLET', 'CASH')),
          provider_code TEXT NOT NULL DEFAULT 'CUSTOM',
          masked_number TEXT,
          balance_paisa INTEGER NOT NULL DEFAULT 0,
          balance_updated_at INTEGER NOT NULL,
          color TEXT NOT NULL DEFAULT '#0F766E',
          is_archived INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS categories (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          type TEXT NOT NULL CHECK (type IN ('EXPENSE', 'INCOME')),
          icon TEXT NOT NULL DEFAULT 'tag',
          color TEXT NOT NULL DEFAULT '#0F766E',
          is_default INTEGER NOT NULL DEFAULT 0,
          sort_order INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS transactions (
          id TEXT PRIMARY KEY NOT NULL,
          account_id TEXT NOT NULL,
          category_id TEXT,
          type TEXT NOT NULL CHECK (type IN ('EXPENSE', 'INCOME', 'TRANSFER')),
          amount_paisa INTEGER NOT NULL CHECK (amount_paisa >= 0),
          occurred_at INTEGER NOT NULL,
          merchant TEXT NOT NULL,
          source TEXT NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('SMS', 'NOTIFICATION', 'MANUAL', 'IMPORT')),
          fingerprint_hash TEXT UNIQUE,
          linked_transfer_id TEXT,
          transfer_to_account_id TEXT,
          confidence_score REAL NOT NULL DEFAULT 1.0,
          needs_review INTEGER NOT NULL DEFAULT 0,
          note TEXT,
          created_at INTEGER NOT NULL,
          FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
          FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
          FOREIGN KEY (transfer_to_account_id) REFERENCES accounts(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS budgets (
          id TEXT PRIMARY KEY NOT NULL,
          category_id TEXT NOT NULL UNIQUE,
          amount_paisa INTEGER NOT NULL CHECK (amount_paisa > 0),
          calendar_mode TEXT NOT NULL DEFAULT 'BS' CHECK (calendar_mode IN ('AD', 'BS')),
          alert_threshold_pct INTEGER NOT NULL DEFAULT 80,
          created_at INTEGER NOT NULL,
          FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS merchant_rules (
          id TEXT PRIMARY KEY NOT NULL,
          match_pattern TEXT NOT NULL,
          target_category_id TEXT NOT NULL,
          target_type TEXT NOT NULL DEFAULT 'EXPENSE' CHECK (target_type IN ('EXPENSE', 'INCOME', 'TRANSFER')),
          created_at INTEGER NOT NULL,
          FOREIGN KEY (target_category_id) REFERENCES categories(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS app_preferences (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_tx_occurred_at ON transactions(occurred_at DESC);
        CREATE INDEX IF NOT EXISTS idx_tx_account_id ON transactions(account_id);
        CREATE INDEX IF NOT EXISTS idx_tx_type ON transactions(type);
        CREATE INDEX IF NOT EXISTS idx_tx_category_id ON transactions(category_id);
      `);

      db.execSync('PRAGMA user_version = 1;');
    });
  }

  if (currentVersion < SCHEMA_VERSION) {
    db.withTransactionSync(() => {
      db.execSync(`
        CREATE INDEX IF NOT EXISTS idx_tx_transfer_match
          ON transactions(type, amount_paisa, occurred_at);
        CREATE INDEX IF NOT EXISTS idx_tx_needs_review
          ON transactions(needs_review) WHERE needs_review = 1;
        CREATE INDEX IF NOT EXISTS idx_acc_provider_mask
          ON accounts(provider_code, masked_number);
      `);
      db.execSync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
    });
  }

  seedDefaultData(db);
  return db;
}

export function seedDefaultData(db: SQLite.SQLiteDatabase): void {
  const now = Date.now();

  db.withTransactionSync(() => {
    for (const cat of DEFAULT_CATEGORIES) {
      db.runSync(
        `INSERT OR IGNORE INTO categories (id, name, type, icon, color, is_default, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?);`,
        [
          cat.id,
          cat.name,
          cat.type,
          cat.icon,
          cat.color,
          cat.isDefault ? 1 : 0,
          cat.sortOrder,
        ]
      );
    }

    const accountCount = db.getFirstSync<{ count: number }>(
      'SELECT COUNT(*) as count FROM accounts;'
    );

    if ((accountCount?.count ?? 0) === 0) {
      db.runSync(
        `INSERT INTO accounts (id, name, type, provider_code, masked_number, balance_paisa, balance_updated_at, color, is_archived, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          'acc-cash-default',
          'Cash Wallet',
          'CASH',
          'CASH',
          null,
          0,
          now,
          '#0F766E',
          0,
          now,
        ]
      );
    }
  });
}

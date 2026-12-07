import type { CalendarMode } from '@/features/calendar/bsCalendar';
import type {
  AccountType,
  TransactionSource,
  TransactionType,
} from '@/features/finance/analytics';

export interface AccountRecord {
  id: string;
  name: string;
  type: AccountType;
  providerCode: string;
  maskedNumber: string | null;
  balancePaisa: number;
  balanceUpdatedAt: number;
  color: string;
  isArchived: boolean;
  createdAt: number;
}

export interface CategoryRecord {
  id: string;
  name: string;
  type: 'EXPENSE' | 'INCOME';
  icon: string;
  color: string;
  isDefault: boolean;
  sortOrder: number;
}

export interface TransactionRecord {
  id: string;
  accountId: string;
  categoryId: string | null;
  type: TransactionType;
  amountPaisa: number;
  occurredAt: number;
  merchant: string;
  source: TransactionSource;
  fingerprintHash: string | null;
  linkedTransferId: string | null;
  transferToAccountId: string | null;
  confidenceScore: number;
  needsReview: boolean;
  note: string | null;
  createdAt: number;
}

export interface TransactionWithMeta extends TransactionRecord {
  accountName: string;
  accountType: AccountType;
  accountColor: string;
  transferToAccountName: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  categoryIcon: string | null;
}

export interface BudgetRecord {
  id: string;
  categoryId: string;
  amountPaisa: number;
  calendarMode: CalendarMode;
  alertThresholdPct: number;
  createdAt: number;
}

export interface BudgetStatus extends BudgetRecord {
  categoryName: string;
  categoryColor: string;
  categoryIcon: string;
  spentPaisa: number;
  remainingPaisa: number;
  usedPct: number;
}

export interface NepaliProviderPreset {
  code: string;
  name: string;
  type: AccountType;
  color: string;
  shortLabel: string;
}

export interface MerchantRuleRecord {
  id: string;
  matchPattern: string;
  targetCategoryId: string;
  targetType: TransactionType;
  categoryName: string | null;
  createdAt: number;
}

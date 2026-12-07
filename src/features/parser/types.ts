import type {
  AccountType,
  TransactionSource,
  TransactionType,
} from '@/features/finance/analytics';

export interface RawFinancialMessage {
  id: string;
  sender: string;
  packageName?: string | null;
  title?: string | null;
  body: string;
  receivedAt: number;
  source: TransactionSource;
}

export interface CustomMerchantRule {
  id: string;
  matchPattern: string;
  targetCategoryId: string;
  targetType: TransactionType;
}

export interface NepaliProviderDefinition {
  code: string;
  name: string;
  accountType: Extract<AccountType, 'BANK' | 'EWALLET'>;
  color: string;
  /** Case-insensitive sender IDs or substrings (e.g. 'NabilBank', '32121', 'eSewa') */
  senderPatterns: readonly RegExp[];
  /** Android package names for NotificationListenerService */
  androidPackages: readonly string[];
  /** Body-level keywords if sender is a generic short code or pasted manually */
  bodyHints: readonly RegExp[];
}

export interface ParsedTransactionCandidate {
  providerCode: string;
  providerName: string;
  accountType: Extract<AccountType, 'BANK' | 'EWALLET'>;
  accountColor: string;
  maskedAccount: string | null;
  type: TransactionType;
  amountPaisa: number;
  availableBalancePaisa: number | null;
  occurredAt: number;
  merchant: string;
  referenceId: string | null;
  categoryId: string | null;
  confidenceScore: number;
  needsReview: boolean;
  fingerprintHash: string;
  source: TransactionSource;
  matchedRuleName: string;
  isWalletLoadHint: boolean;
  targetWalletHint: string | null;
  isAtmWithdrawal: boolean;
}

export type IgnoreReason =
  | 'OTP_OR_SENSITIVE'
  | 'PROMO_OR_NON_TX'
  | 'MISSING_AMOUNT'
  | 'MISSING_DIRECTION';

export type ParseOutcome =
  | { status: 'PARSED'; candidate: ParsedTransactionCandidate }
  | { status: 'IGNORED'; reason: IgnoreReason; detail: string };

export interface BatchParseResult {
  candidates: ParsedTransactionCandidate[];
  otpIgnored: number;
  nonTxIgnored: number;
  duplicatesInBatch: number;
  transfersPaired: number;
}

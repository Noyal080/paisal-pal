import { categorizeTransaction } from './categorizer';
import {
  computeTransactionFingerprint,
  deduplicateAndPairBatch,
} from './deduplicator';
import {
  extractAvailableBalance,
  extractMaskedAccount,
  extractMerchantName,
  extractOccurredAt,
  extractReferenceId,
  extractTransactionAmountPaisa,
} from './normalizer';
import { filterRawMessage } from './otpFilter';
import { matchNepaliProvider } from './providers/registry';
import type {
  BatchParseResult,
  CustomMerchantRule,
  ParsedTransactionCandidate,
  ParseOutcome,
  RawFinancialMessage,
} from './types';

const EXPENSE_PATTERNS: readonly RegExp[] = [
  /\b(?:has\s+been\s+|is\s+|was\s+)?debited\b/i,
  /\b(?:has\s+been\s+|was\s+)?withdrawn\b/i,
  /\b(?:has\s+been\s+|was\s+)?deducted\b/i,
  /\byou\s+(?:have\s+)?(?:sent|paid|transferred)\b/i,
  /\b(?:has\s+been\s+)?paid\s+(?:to|for)\b/i,
  /\byour\s+payment\s+of\b/i,
  /\b(?:pos\s+purchase|qr\s+payment|fonepay\s+qr|merchant\s+payment|bill\s+payment)\b/i,
  /\b(?:atm\s+withdrawal|cash\s+withdrawal)\b/i,
  /\b(?:charged|fee\s+of|deduction\s+of)\b/i,
  /\btransferred\s+to\b/i,
  /\bsent\s+(?:npr|rs\.?|nrs\.?)/i,
];

const INCOME_PATTERNS: readonly RegExp[] = [
  /\b(?:has\s+been\s+|is\s+|was\s+)?credited\b/i,
  /\b(?:you\s+)?(?:have\s+)?received\b/i,
  /\b(?:has\s+been\s+|was\s+)?deposited\b/i,
  /\b(?:has\s+been\s+)?loaded\s+(?:to|into|in)\s+your\b/i,
  /\bwallet\s+(?:has\s+been\s+|is\s+)?loaded\b/i,
  /\b(?:cashback\s+of|earned\s+(?:npr|rs\.?|nrs\.?)\s*[0-9.,]+\s+cashback)\b/i,
  /\b(?:refund(?:ed)?|reversed)\b/i,
  /\binterest\s+(?:credited|earned|paid)\b/i,
  /\btransferred\s+from\b/i,
];

function detectDirection(
  bodyWithoutBalance: string
): 'EXPENSE' | 'INCOME' | null {
  const hasIncome = INCOME_PATTERNS.some((re) => re.test(bodyWithoutBalance));
  const hasExpense = EXPENSE_PATTERNS.some((re) => re.test(bodyWithoutBalance));

  if (hasExpense && !hasIncome) return 'EXPENSE';
  if (hasIncome && !hasExpense) return 'INCOME';

  if (hasExpense && hasIncome) {
    // Disambiguate phrases like "NPR 5000 loaded to your eSewa wallet from Nabil Bank" vs
    // "Your A/C debited for cash received"
    if (
      /\b(?:debited|withdrawn|deducted|paid\s+to|sent\s+(?:npr|rs\.?|nrs\.?))\b/i.test(
        bodyWithoutBalance
      )
    ) {
      return 'EXPENSE';
    }
    return 'INCOME';
  }

  return null;
}

function detectWalletLoadHints(
  body: string,
  accountType: 'BANK' | 'EWALLET',
  direction: 'EXPENSE' | 'INCOME'
): { isWalletLoadHint: boolean; targetWalletHint: string | null } {
  const loadMatch = body.match(
    /\b(?:load(?:ed|ing)?\s+(?:to\s+(?:your\s+)?)?(esewa|khalti|ime\s*pay|prabhu\s*pay)|(esewa|khalti|ime\s*pay|prabhu\s*pay)\s+(?:wallet\s+)?load|wallet\s+load)\b/i
  );

  if (loadMatch) {
    const rawWallet = (loadMatch[1] ?? loadMatch[2] ?? '').toLowerCase();
    const targetWalletHint = rawWallet.includes('esewa')
      ? 'ESEWA'
      : rawWallet.includes('khalti')
        ? 'KHALTI'
        : rawWallet.includes('ime')
          ? 'IMEPAY'
          : rawWallet.includes('prabhu')
            ? 'PRABHUPAY'
            : null;
    return { isWalletLoadHint: true, targetWalletHint };
  }

  // E-Wallet alert explicitly mentioning loaded from a Bank
  if (
    accountType === 'EWALLET' &&
    direction === 'INCOME' &&
    /\b(?:loaded|fund\s+load|bank\s+transfer|linked\s+bank)\b/i.test(body)
  ) {
    return { isWalletLoadHint: true, targetWalletHint: null };
  }

  return { isWalletLoadHint: false, targetWalletHint: null };
}

/**
 * Parses a single raw Nepali bank or e-wallet SMS / push notification completely on-device.
 */
export function parseFinancialMessage(
  raw: RawFinancialMessage,
  customRules: readonly CustomMerchantRule[] = []
): ParseOutcome {
  const combinedBody = raw.title
    ? `${raw.title}. ${raw.body}`.trim()
    : raw.body.trim();

  // 1. Strict privacy / OTP / promo gate
  const gate = filterRawMessage(combinedBody);
  if (!gate.allowed) {
    return {
      status: 'IGNORED',
      reason: gate.reason ?? 'PROMO_OR_NON_TX',
      detail: gate.detail ?? 'Filtered',
    };
  }

  // 2. Extract available balance first so its amount isn't mistaken for the tx amount
  const { balancePaisa, bodyWithoutBalance } =
    extractAvailableBalance(combinedBody);

  // 3. Extract transaction amount in integer paisa
  const amountPaisa = extractTransactionAmountPaisa(bodyWithoutBalance);
  if (amountPaisa === null || amountPaisa <= 0) {
    return {
      status: 'IGNORED',
      reason: 'MISSING_AMOUNT',
      detail: 'Could not extract a positive NPR amount',
    };
  }

  // 4. Identify transaction direction (EXPENSE vs INCOME)
  const direction = detectDirection(bodyWithoutBalance);
  if (!direction) {
    return {
      status: 'IGNORED',
      reason: 'MISSING_DIRECTION',
      detail: 'Could not determine debit or credit direction',
    };
  }

  // 5. Match Nepali bank or e-wallet provider (with generic fallback)
  const providerMatch = matchNepaliProvider(
    raw.sender,
    combinedBody,
    raw.packageName
  );
  const providerCode = providerMatch.provider?.code ?? 'GENERIC_NP';
  const providerName =
    providerMatch.provider?.name ??
    providerMatch.fallbackName ??
    'Nepali Bank / Wallet';
  const accountType = providerMatch.provider?.accountType ?? 'BANK';
  const accountColor = providerMatch.provider?.color ?? '#0F766E';

  // 6. Extract metadata (account mask, ref ID, AD/BS date, merchant)
  const maskedAccount = extractMaskedAccount(combinedBody);
  const referenceId = extractReferenceId(combinedBody);
  const occurredAt = extractOccurredAt(combinedBody, raw.receivedAt);
  const merchant = extractMerchantName(
    bodyWithoutBalance,
    providerName,
    direction
  );

  // 7. Categorize using custom user rules first, then Nepal built-in rules
  const categorization = categorizeTransaction(
    merchant,
    combinedBody,
    direction,
    customRules
  );

  const finalType = categorization.overrideType ?? direction;
  const { isWalletLoadHint, targetWalletHint } = detectWalletLoadHints(
    combinedBody,
    accountType,
    direction
  );
  const isAtmWithdrawal =
    direction === 'EXPENSE' &&
    /\b(?:atm\s+withdrawal|atm\s+cash|cash\s+withdrawal\s+at\s+atm|atm\s+txn)\b/i.test(
      combinedBody
    );

  // 8. Confidence score & review flagging
  let confidence =
    providerMatch.matchedBy === 'PACKAGE' || providerMatch.matchedBy === 'SENDER'
      ? 0.96
      : providerMatch.matchedBy === 'BODY'
        ? 0.88
        : 0.68;

  if (balancePaisa !== null) confidence = Math.min(0.99, confidence + 0.02);
  if (maskedAccount !== null) confidence = Math.min(0.99, confidence + 0.01);

  const needsReview =
    providerMatch.matchedBy === 'FALLBACK' || confidence < 0.78;

  const fingerprintHash = computeTransactionFingerprint({
    providerCode,
    type: finalType,
    amountPaisa,
    occurredAt,
    maskedAccount,
    referenceId,
  });

  const candidate: ParsedTransactionCandidate = {
    providerCode,
    providerName,
    accountType,
    accountColor,
    maskedAccount,
    type: finalType,
    amountPaisa,
    availableBalancePaisa: balancePaisa,
    occurredAt,
    merchant,
    referenceId,
    categoryId: finalType === 'TRANSFER' ? null : categorization.categoryId,
    confidenceScore: Math.round(confidence * 100) / 100,
    needsReview,
    fingerprintHash,
    source: raw.source,
    matchedRuleName: categorization.matchedRuleName,
    isWalletLoadHint,
    targetWalletHint,
    isAtmWithdrawal,
  };

  return { status: 'PARSED', candidate };
}

/**
 * Parses a batch of raw SMS/notifications, removes cross-source duplicates,
 * and pairs matching Bank <-> E-Wallet loads into neutral TRANSFER items.
 */
export function parseBatchMessages(
  messages: readonly RawFinancialMessage[],
  customRules: readonly CustomMerchantRule[] = []
): BatchParseResult {
  const parsed: ParsedTransactionCandidate[] = [];
  let otpIgnored = 0;
  let nonTxIgnored = 0;

  for (const msg of messages) {
    const outcome = parseFinancialMessage(msg, customRules);
    if (outcome.status === 'PARSED') {
      parsed.push(outcome.candidate);
    } else if (outcome.reason === 'OTP_OR_SENSITIVE') {
      otpIgnored += 1;
    } else {
      nonTxIgnored += 1;
    }
  }

  const { candidates, duplicatesRemoved, transfersPaired } =
    deduplicateAndPairBatch(parsed);

  return {
    candidates,
    otpIgnored,
    nonTxIgnored,
    duplicatesInBatch: duplicatesRemoved,
    transfersPaired,
  };
}

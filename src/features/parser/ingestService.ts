import {
  convertTransactionToTransfer,
  createAccount,
  createTransaction,
  findAccountByProvider,
  findCashAccount,
  findRecentTransferCounterpart,
  getAllFingerprintHashes,
  getMerchantRules,
  getPreference,
  runInDbTransaction,
  updateAccountBalance,
} from '@/db/repository';
import type { AccountRecord } from '@/db/types';
import { SELF_TRANSFER_WINDOW_MS } from './deduplicator';
import { parseBatchMessages } from './pipeline';
import { NEPALI_PROVIDERS } from './providers/registry';
import type {
  BatchParseResult,
  ParsedTransactionCandidate,
  RawFinancialMessage,
} from './types';

export interface IngestReport {
  scanned: number;
  imported: number;
  duplicatesSkipped: number;
  otpIgnored: number;
  nonTxIgnored: number;
  transfersPaired: number;
  needsReviewCount: number;
  accountsDetected: string[];
  durationMs?: number;
}

function ensureAccountForCandidate(
  cand: ParsedTransactionCandidate,
  accountCache: Map<string, AccountRecord>
): AccountRecord {
  const cacheKey = `${cand.providerCode}|${cand.maskedAccount ?? ''}|${cand.providerName.toLowerCase()}`;
  let existing = accountCache.get(cacheKey) ?? null;

  if (!existing) {
    existing = findAccountByProvider(
      cand.providerCode,
      cand.maskedAccount,
      cand.providerName
    );
  }

  if (existing) {
    if (
      cand.availableBalancePaisa !== null &&
      cand.occurredAt >= existing.balanceUpdatedAt
    ) {
      updateAccountBalance(existing.id, cand.availableBalancePaisa);
      existing = {
        ...existing,
        balancePaisa: cand.availableBalancePaisa,
        balanceUpdatedAt: cand.occurredAt,
      };
    }
    accountCache.set(cacheKey, existing);
    return existing;
  }

  const created = createAccount({
    name: cand.providerName,
    type: cand.accountType,
    providerCode: cand.providerCode,
    maskedNumber: cand.maskedAccount,
    balancePaisa: cand.availableBalancePaisa ?? 0,
    color: cand.accountColor,
  });
  accountCache.set(cacheKey, created);
  return created;
}

function ensureTargetWalletAccount(
  providerCode: string,
  walletCache: Map<string, AccountRecord | null>
): AccountRecord | null {
  if (walletCache.has(providerCode)) {
    return walletCache.get(providerCode) ?? null;
  }

  const existing = findAccountByProvider(providerCode);
  if (existing) {
    walletCache.set(providerCode, existing);
    return existing;
  }

  const def = NEPALI_PROVIDERS.find((p) => p.code === providerCode);
  if (!def) {
    walletCache.set(providerCode, null);
    return null;
  }

  const created = createAccount({
    name: def.name,
    type: def.accountType,
    providerCode: def.code,
    maskedNumber: null,
    balancePaisa: 0,
    color: def.color,
  });
  walletCache.set(providerCode, created);
  return created;
}

/**
 * Persists a pre-parsed batch inside a single atomic SQLite transaction with
 * preloaded fingerprint hash sets and cached account lookups for high throughput
 * on large SMS inboxes (1,000+ alerts).
 */
export function persistParsedBatch(
  scannedCount: number,
  batch: BatchParseResult,
  startedAtMs: number = Date.now()
): IngestReport {
  const atmToCashEnabled = getPreference('atm_to_cash_transfer') !== '0';

  // Process chronologically (oldest -> newest) so latest availableBalance wins naturally
  const sortedCandidates = [...batch.candidates].sort(
    (a, b) => a.occurredAt - b.occurredAt
  );

  let imported = 0;
  let duplicatesSkipped = batch.duplicatesInBatch;
  let transfersPaired = batch.transfersPaired;
  let needsReviewCount = 0;
  const detectedAccountNames = new Set<string>();

  if (sortedCandidates.length === 0) {
    return {
      scanned: scannedCount,
      imported: 0,
      duplicatesSkipped,
      otpIgnored: batch.otpIgnored,
      nonTxIgnored: batch.nonTxIgnored,
      transfersPaired,
      needsReviewCount: 0,
      accountsDetected: [],
      durationMs: Math.max(0, Date.now() - startedAtMs),
    };
  }

  runInDbTransaction(() => {
    const existingHashes = getAllFingerprintHashes();
    const accountCache = new Map<string, AccountRecord>();
    const walletCache = new Map<string, AccountRecord | null>();
    const cashAccount = atmToCashEnabled ? findCashAccount() : null;

    for (const cand of sortedCandidates) {
      if (existingHashes.has(cand.fingerprintHash)) {
        duplicatesSkipped += 1;
        continue;
      }

      const account = ensureAccountForCandidate(cand, accountCache);
      detectedAccountNames.add(account.name);

      // 1. Pair with an already-stored recent opposite-direction tx in SQLite
      if (cand.type === 'EXPENSE' || cand.type === 'INCOME') {
        const opposite = cand.type === 'EXPENSE' ? 'INCOME' : 'EXPENSE';
        const counterpart = findRecentTransferCounterpart(
          cand.amountPaisa,
          opposite,
          cand.occurredAt,
          account.id,
          SELF_TRANSFER_WINDOW_MS
        );

        if (
          counterpart &&
          ((account.type === 'BANK' && counterpart.accountType === 'EWALLET') ||
            (account.type === 'EWALLET' && counterpart.accountType === 'BANK') ||
            cand.isWalletLoadHint)
        ) {
          const fromId =
            cand.type === 'EXPENSE' ? account.id : counterpart.accountId;
          const toId =
            cand.type === 'INCOME' ? account.id : counterpart.accountId;
          const fromName =
            cand.type === 'EXPENSE' ? account.name : counterpart.accountName;
          const toName =
            cand.type === 'INCOME' ? account.name : counterpart.accountName;

          convertTransactionToTransfer(
            counterpart.id,
            fromId,
            toId,
            `Transfer: ${fromName} → ${toName}`
          );
          existingHashes.add(cand.fingerprintHash);
          transfersPaired += 1;
          continue;
        }
      }

      // 2. Determine transfer destination if batch already paired it or if ATM->Cash is enabled
      let finalType = cand.type;
      let transferToAccountId: string | null = null;
      let finalCategoryId = cand.categoryId;
      let finalMerchant = cand.merchant;

      if (finalType === 'TRANSFER' && cand.targetWalletHint) {
        const target = ensureTargetWalletAccount(
          cand.targetWalletHint,
          walletCache
        );
        if (target) {
          transferToAccountId = target.id;
          detectedAccountNames.add(target.name);
        }
      } else if (cand.isAtmWithdrawal && atmToCashEnabled) {
        if (cashAccount && cashAccount.id !== account.id) {
          finalType = 'TRANSFER';
          transferToAccountId = cashAccount.id;
          finalCategoryId = null;
          finalMerchant = `ATM Cash Withdrawal (${account.name} → Cash)`;
        }
      }

      const noteParts: string[] = [];
      if (cand.referenceId) noteParts.push(`Ref: ${cand.referenceId}`);
      if (cand.availableBalancePaisa !== null) {
        noteParts.push(
          `Parsed Bal: Rs. ${(cand.availableBalancePaisa / 100).toFixed(2)}`
        );
      }

      createTransaction({
        accountId: account.id,
        transferToAccountId,
        categoryId: finalCategoryId,
        type: finalType,
        amountPaisa: cand.amountPaisa,
        occurredAt: cand.occurredAt,
        merchant: finalMerchant,
        source: cand.source,
        fingerprintHash: cand.fingerprintHash,
        confidenceScore: cand.confidenceScore,
        needsReview: cand.needsReview,
        note: noteParts.length > 0 ? noteParts.join(' • ') : null,
        // When the message carried an explicit Available Balance, we already updated the authoritative balance
        skipBalanceDelta: cand.availableBalancePaisa !== null,
        inActiveTransaction: true,
      });

      existingHashes.add(cand.fingerprintHash);
      imported += 1;
      if (cand.needsReview) needsReviewCount += 1;
    }
  });

  return {
    scanned: scannedCount,
    imported,
    duplicatesSkipped,
    otpIgnored: batch.otpIgnored,
    nonTxIgnored: batch.nonTxIgnored,
    transfersPaired,
    needsReviewCount,
    accountsDetected: Array.from(detectedAccountNames),
    durationMs: Math.max(0, Date.now() - startedAtMs),
  };
}

/**
 * Runs the full on-device Nepali parsing, OTP filtering, deduplication,
 * self-transfer pairing, and single-transaction SQLite persistence pipeline.
 */
export function ingestRawMessages(
  rawMessages: readonly RawFinancialMessage[]
): IngestReport {
  const startedAt = Date.now();
  if (rawMessages.length === 0) {
    return {
      scanned: 0,
      imported: 0,
      duplicatesSkipped: 0,
      otpIgnored: 0,
      nonTxIgnored: 0,
      transfersPaired: 0,
      needsReviewCount: 0,
      accountsDetected: [],
      durationMs: 0,
    };
  }

  const customRules = getMerchantRules();
  const batch = parseBatchMessages(rawMessages, customRules);
  return persistParsedBatch(rawMessages.length, batch, startedAt);
}

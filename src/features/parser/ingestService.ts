import {
  convertTransactionToTransfer,
  createAccount,
  createTransaction,
  findAccountByProvider,
  findCashAccount,
  findRecentTransferCounterpart,
  getMerchantRules,
  getPreference,
  hasFingerprintHash,
  updateAccountBalance,
} from '@/db/repository';
import type { AccountRecord } from '@/db/types';
import { SELF_TRANSFER_WINDOW_MS } from './deduplicator';
import { parseBatchMessages } from './pipeline';
import { NEPALI_PROVIDERS } from './providers/registry';
import type { ParsedTransactionCandidate, RawFinancialMessage } from './types';

export interface IngestReport {
  scanned: number;
  imported: number;
  duplicatesSkipped: number;
  otpIgnored: number;
  nonTxIgnored: number;
  transfersPaired: number;
  needsReviewCount: number;
  accountsDetected: string[];
}

function ensureAccountForCandidate(
  cand: ParsedTransactionCandidate
): AccountRecord {
  const existing = findAccountByProvider(
    cand.providerCode,
    cand.maskedAccount,
    cand.providerName
  );
  if (existing) {
    if (
      cand.availableBalancePaisa !== null &&
      cand.occurredAt >= existing.balanceUpdatedAt
    ) {
      updateAccountBalance(existing.id, cand.availableBalancePaisa);
    }
    return existing;
  }

  return createAccount({
    name: cand.providerName,
    type: cand.accountType,
    providerCode: cand.providerCode,
    maskedNumber: cand.maskedAccount,
    balancePaisa: cand.availableBalancePaisa ?? 0,
    color: cand.accountColor,
  });
}

function ensureTargetWalletAccount(providerCode: string): AccountRecord | null {
  const existing = findAccountByProvider(providerCode);
  if (existing) return existing;

  const def = NEPALI_PROVIDERS.find((p) => p.code === providerCode);
  if (!def) return null;

  return createAccount({
    name: def.name,
    type: def.accountType,
    providerCode: def.code,
    maskedNumber: null,
    balancePaisa: 0,
    color: def.color,
  });
}

/**
 * Runs the full on-device Nepali parsing, OTP filtering, deduplication,
 * self-transfer pairing, and SQLite persistence pipeline for a batch of raw alerts.
 */
export function ingestRawMessages(
  rawMessages: readonly RawFinancialMessage[]
): IngestReport {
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
    };
  }

  const customRules = getMerchantRules();
  const atmToCashEnabled = getPreference('atm_to_cash_transfer') !== '0';

  const batch = parseBatchMessages(rawMessages, customRules);

  let imported = 0;
  let duplicatesSkipped = batch.duplicatesInBatch;
  let transfersPaired = batch.transfersPaired;
  let needsReviewCount = 0;
  const detectedAccountNames = new Set<string>();

  // Process chronologically (oldest -> newest) so final availableBalance wins naturally
  const sortedCandidates = [...batch.candidates].sort(
    (a, b) => a.occurredAt - b.occurredAt
  );

  for (const cand of sortedCandidates) {
    if (hasFingerprintHash(cand.fingerprintHash)) {
      duplicatesSkipped += 1;
      continue;
    }

    const account = ensureAccountForCandidate(cand);
    detectedAccountNames.add(account.name);

    // 1. Check if this candidate pairs with an already-stored recent opposite-direction tx in SQLite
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
      const target = ensureTargetWalletAccount(cand.targetWalletHint);
      if (target) {
        transferToAccountId = target.id;
        detectedAccountNames.add(target.name);
      }
    } else if (cand.isAtmWithdrawal && atmToCashEnabled) {
      const cashAcc = findCashAccount();
      if (cashAcc && cashAcc.id !== account.id) {
        finalType = 'TRANSFER';
        transferToAccountId = cashAcc.id;
        finalCategoryId = null;
        finalMerchant = `ATM Cash Withdrawal (${account.name} → Cash)`;
      }
    }

    const noteParts: string[] = [];
    if (cand.referenceId) noteParts.push(`Ref: ${cand.referenceId}`);
    if (cand.availableBalancePaisa !== null) {
      noteParts.push(`Parsed Bal: Rs. ${(cand.availableBalancePaisa / 100).toFixed(2)}`);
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
    });

    imported += 1;
    if (cand.needsReview) needsReviewCount += 1;
  }

  return {
    scanned: rawMessages.length,
    imported,
    duplicatesSkipped,
    otpIgnored: batch.otpIgnored,
    nonTxIgnored: batch.nonTxIgnored,
    transfersPaired,
    needsReviewCount,
    accountsDetected: Array.from(detectedAccountNames),
  };
}

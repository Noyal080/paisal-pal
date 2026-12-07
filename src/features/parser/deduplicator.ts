import type { ParsedTransactionCandidate } from './types';

/** Window in ms within which opposite-direction equal-amount bank/wallet alerts are paired as a self-transfer. */
export const SELF_TRANSFER_WINDOW_MS = 15 * 60 * 1000;

/** Window in ms within which same-provider SMS + Push Notification alerts are treated as duplicates. */
export const CROSS_SOURCE_DUP_WINDOW_MS = 5 * 60 * 1000;

/**
 * Pure TypeScript 64-bit FNV-1a hash (two 32-bit halves) for deterministic offline fingerprinting.
 */
function fnv1aHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`;
}

/**
 * Builds a stable deduplication fingerprint for a parsed transaction.
 * Uses a 5-minute time bucket + provider + direction + integer paisa so simultaneous
 * SMS and Push Notification alerts for the same payment collapse to one hash.
 */
export function computeTransactionFingerprint(params: {
  providerCode: string;
  type: string;
  amountPaisa: number;
  occurredAt: number;
  maskedAccount: string | null;
  referenceId: string | null;
}): string {
  const bucket5m = Math.floor(params.occurredAt / CROSS_SOURCE_DUP_WINDOW_MS);
  const acct = params.maskedAccount ?? 'ANY';
  // Note: intentionally omit referenceId from the primary cross-source bucket hash
  // because push notifications frequently omit Ref IDs that bank SMS messages include.
  const payload = `${params.providerCode}|${acct}|${params.type}|${params.amountPaisa}|${bucket5m}`;
  return `paisapal_${fnv1aHex(payload)}`;
}

/**
 * Checks whether two parsed candidates represent the exact same underlying event
 * (e.g., an SMS and an eSewa push notification arriving 20 seconds apart).
 */
export function areLikelyDuplicates(
  a: ParsedTransactionCandidate,
  b: ParsedTransactionCandidate
): boolean {
  if (a.providerCode !== b.providerCode) return false;
  if (a.type !== b.type) return false;
  if (a.amountPaisa !== b.amountPaisa) return false;

  // If BOTH carry explicit reference IDs and they differ, they are two distinct transactions
  if (a.referenceId && b.referenceId && a.referenceId !== b.referenceId) {
    return false;
  }

  // Same explicit reference ID is always a duplicate regardless of clock drift
  if (a.referenceId && b.referenceId && a.referenceId === b.referenceId) {
    return true;
  }

  return Math.abs(a.occurredAt - b.occurredAt) <= CROSS_SOURCE_DUP_WINDOW_MS;
}

/**
 * Checks whether two opposite-direction candidates represent a self-transfer
 * (such as loading eSewa/Khalti from a Nepali bank account, or bank-to-bank self transfer).
 */
export function isSelfTransferPair(
  debit: ParsedTransactionCandidate,
  credit: ParsedTransactionCandidate
): boolean {
  if (debit.type !== 'EXPENSE' || credit.type !== 'INCOME') return false;
  if (debit.amountPaisa !== credit.amountPaisa) return false;
  if (debit.providerCode === credit.providerCode) return false;
  if (Math.abs(debit.occurredAt - credit.occurredAt) > SELF_TRANSFER_WINDOW_MS) {
    return false;
  }

  // Bank -> E-Wallet load (or E-Wallet -> Bank withdraw)
  const bankAndWallet =
    (debit.accountType === 'BANK' && credit.accountType === 'EWALLET') ||
    (debit.accountType === 'EWALLET' && credit.accountType === 'BANK');

  if (bankAndWallet) {
    // If debit explicitly hinted a specific wallet, make sure it matches when present
    if (
      debit.targetWalletHint &&
      credit.accountType === 'EWALLET' &&
      debit.targetWalletHint !== credit.providerCode
    ) {
      return false;
    }
    return true;
  }

  // Bank -> Bank explicit wallet/self transfer keywords
  if (debit.isWalletLoadHint || credit.isWalletLoadHint) {
    return true;
  }

  return false;
}

/**
 * Deduplicates a batch of candidates (preferring richer metadata such as SMS with balance/refId)
 * and pairs matching Bank <-> E-Wallet load transactions into single neutral TRANSFER entries.
 */
export function deduplicateAndPairBatch(
  rawCandidates: readonly ParsedTransactionCandidate[]
): {
  candidates: ParsedTransactionCandidate[];
  duplicatesRemoved: number;
  transfersPaired: number;
} {
  // 1. Deduplicate cross-source duplicates (SMS + Push Notification)
  const deduped: ParsedTransactionCandidate[] = [];
  let duplicatesRemoved = 0;

  for (const cand of rawCandidates) {
    const existingIdx = deduped.findIndex((item) =>
      areLikelyDuplicates(item, cand)
    );
    if (existingIdx === -1) {
      deduped.push({ ...cand });
    } else {
      duplicatesRemoved += 1;
      // Merge richer metadata into the kept entry (e.g., keep available balance & refId if missing)
      const kept = deduped[existingIdx];
      if (
        kept.availableBalancePaisa === null &&
        cand.availableBalancePaisa !== null
      ) {
        kept.availableBalancePaisa = cand.availableBalancePaisa;
      }
      if (!kept.referenceId && cand.referenceId) {
        kept.referenceId = cand.referenceId;
      }
      if (!kept.maskedAccount && cand.maskedAccount) {
        kept.maskedAccount = cand.maskedAccount;
      }
      if (cand.confidenceScore > kept.confidenceScore) {
        kept.confidenceScore = cand.confidenceScore;
        kept.needsReview = cand.needsReview;
      }
    }
  }

  // 2. Pair opposite-direction Bank <-> E-Wallet self-transfers within 15 minutes
  const consumed = new Set<number>();
  const paired: ParsedTransactionCandidate[] = [];
  let transfersPaired = 0;

  for (let i = 0; i < deduped.length; i++) {
    if (consumed.has(i)) continue;
    const current = deduped[i];

    let matchIdx = -1;
    for (let j = i + 1; j < deduped.length; j++) {
      if (consumed.has(j)) continue;
      const other = deduped[j];

      if (isSelfTransferPair(current, other)) {
        matchIdx = j;
        break;
      }
      if (isSelfTransferPair(other, current)) {
        matchIdx = j;
        break;
      }
    }

    if (matchIdx !== -1) {
      const other = deduped[matchIdx];
      consumed.add(i);
      consumed.add(matchIdx);
      transfersPaired += 1;

      const debitSide = current.type === 'EXPENSE' ? current : other;
      const creditSide = current.type === 'INCOME' ? current : other;

      paired.push({
        ...debitSide,
        type: 'TRANSFER',
        categoryId: null,
        merchant: `Transfer: ${debitSide.providerName} → ${creditSide.providerName}`,
        targetWalletHint: creditSide.providerCode,
        isWalletLoadHint: true,
        needsReview: false,
        confidenceScore: Math.max(
          debitSide.confidenceScore,
          creditSide.confidenceScore
        ),
        matchedRuleName: 'paired_self_transfer',
      });
    } else {
      consumed.add(i);
      paired.push(current);
    }
  }

  return {
    candidates: paired,
    duplicatesRemoved,
    transfersPaired,
  };
}

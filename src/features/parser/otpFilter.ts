/**
 * Privacy & Security Gate for Nepali Bank & E-Wallet alerts.
 *
 * Strictly drops OTPs, MPINs, TPINs, verification codes, login alerts,
 * password resets, and marketing promos BEFORE any parsing or storage occurs.
 *
 * Carefully avoids false-positives when a legitimate transaction SMS appends
 * a generic disclaimer footer like "Never share your OTP/PIN with anyone."
 */

const HARD_SENSITIVE_PATTERNS: readonly RegExp[] = [
  // Explicit OTP / Verification / Auth code delivery
  /\b(?:your|the|use|enter)\s+(?:one[\s-]*time[\s-]*password|otp|verification\s+code|security\s+code|login\s+code|auth(?:entication)?\s+code|m[\s-]?pin|t[\s-]?pin)\b/i,
  /\b(?:otp|verification\s+code|security\s+code|one[\s-]*time[\s-]*password|passcode)\s*(?:is|:|=|-)\s*[0-9०-९]{4,8}\b/i,
  /\b[0-9०-९]{4,8}\s+is\s+your\s+(?:otp|verification\s+code|one[\s-]*time[\s-]*password|security\s+code|login\s+code|eSewa\s+code|Khalti\s+code)\b/i,
  /\botp\b[^.\n]{0,30}\bvalid\s+for\s+\d+\s*(?:min|sec)/i,
  /\b(?:mpin|tpin|pin)\s+(?:has\s+been\s+)?(?:changed|reset|generated|blocked|locked)\b/i,
  /\b(?:password|passcode)\s+(?:has\s+been\s+)?(?:changed|reset|updated)\b/i,
  /\b(?:new\s+device\s+login|logged\s+in\s+from|login\s+alert|sign[\s-]*in\s+attempt)\b/i,
  /\bkyc\s+(?:has\s+been\s+|is\s+)?(?:verified|approved|rejected|pending|updated?)\b/i,
  /\b(?:activation\s+code|confirm\s+your\s+mobile|verify\s+your\s+(?:account|mobile(?:\s+number)?|phone(?:\s+number)?|number|email))\b/i,
];

const PROMO_OR_NON_TX_PATTERNS: readonly RegExp[] = [
  /\b(?:win\s+up\s+to|cashback\s+offer|flat\s+\d+%\s+off|get\s+\d+%\s+(?:off|discount|cashback)|limited\s+time\s+offer|hurry\s+up|apply\s+now\s+for|pre[\s-]*approved\s+loan|fixed\s+deposit\s+rate)\b/i,
  /\b(?:emi\s+due|payment\s+reminder|bill\s+is\s+due|minimum\s+due|statement\s+(?:is\s+)?generated|e-statement\s+ready)\b/i,
  /\b(?:insufficient\s+(?:balance|funds)|transaction\s+(?:failed|declined|unsuccessful|cancelled|rejected)|could\s+not\s+be\s+processed|unable\s+to\s+process)\b/i,
  /\b(?:happy\s+(?:dashain|tihar|new\s+year|holi|losar|teej)|warm\s+wishes)\b/i,
];

const HAS_REAL_TX_VERB =
  /\b(?:debited|credited|withdrawn|deposited|deducted|paid|received|sent|loaded|transferred|purchased|refunded|cashback\s+of|earned\s+(?:npr|rs\.?|nrs\.?))\b/i;

const HAS_CURRENCY_AMOUNT =
  /(?:npr|nrs\.?|rs\.?|रु\.?)\s*[0-9०-९]/i;

/**
 * Strips trailing generic security disclaimer sentences so a real transaction SMS
 * ending with "Do not share OTP or PIN with anyone." is never misclassified as an OTP.
 */
function stripGenericSecurityFooters(text: string): string {
  return text.replace(
    /(?:never|do\s+not|don't)\s+share\s+(?:your\s+)?(?:otp|pin|mpin|password|code)[^.\n]*\.?/gi,
    ''
  );
}

export interface FilterResult {
  allowed: boolean;
  reason?: 'OTP_OR_SENSITIVE' | 'PROMO_OR_NON_TX';
  detail?: string;
}

export function filterRawMessage(rawText: string): FilterResult {
  const cleaned = stripGenericSecurityFooters(rawText).trim();
  if (!cleaned) {
    return {
      allowed: false,
      reason: 'PROMO_OR_NON_TX',
      detail: 'Empty message body',
    };
  }

  // 1. Always drop explicit OTP / MPIN / Login / Security code alerts immediately
  for (const pattern of HARD_SENSITIVE_PATTERNS) {
    if (pattern.test(cleaned)) {
      return {
        allowed: false,
        reason: 'OTP_OR_SENSITIVE',
        detail: 'Matched sensitive OTP/PIN/Auth pattern',
      };
    }
  }

  // Also drop standalone messages mentioning OTP/verification without a real settled tx verb
  if (
    /\b(?:otp|one[\s-]*time[\s-]*password|mpin|tpin)\b/i.test(cleaned) &&
    !HAS_REAL_TX_VERB.test(cleaned)
  ) {
    return {
      allowed: false,
      reason: 'OTP_OR_SENSITIVE',
      detail: 'Contains OTP/PIN reference without completed transaction',
    };
  }

  // 2. Drop failed/declined transactions, reminders, and marketing offers
  for (const pattern of PROMO_OR_NON_TX_PATTERNS) {
    if (pattern.test(cleaned)) {
      return {
        allowed: false,
        reason: 'PROMO_OR_NON_TX',
        detail: 'Matched promotional, reminder, or failed-transaction pattern',
      };
    }
  }

  // 3. Require at least a currency token or clear transaction verb
  if (!HAS_CURRENCY_AMOUNT.test(cleaned) && !HAS_REAL_TX_VERB.test(cleaned)) {
    return {
      allowed: false,
      reason: 'PROMO_OR_NON_TX',
      detail: 'No financial currency or transaction verb present',
    };
  }

  return { allowed: true };
}

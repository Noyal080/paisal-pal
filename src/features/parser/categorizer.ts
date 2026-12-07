import type { TransactionType } from '@/features/finance/analytics';
import type { CustomMerchantRule } from './types';

interface BuiltInCategoryRule {
  categoryId: string;
  targetType: 'EXPENSE' | 'INCOME';
  pattern: RegExp;
}

const BUILTIN_RULES: readonly BuiltInCategoryRule[] = [
  // ── Income / Gain Rules ───────────────────────────────────────────────────
  {
    categoryId: 'cat-salary',
    targetType: 'INCOME',
    pattern: /\b(?:salary|payroll|monthly\s+pay|wages)\b/i,
  },
  {
    categoryId: 'cat-interest',
    targetType: 'INCOME',
    pattern: /\b(?:interest\s+credited|interest\s+earned|int\.?\s*cr|saving\s+interest|fd\s+interest)\b/i,
  },
  {
    categoryId: 'cat-cashback',
    targetType: 'INCOME',
    pattern: /\b(?:cashback|reward|bonus|loyalty\s+point)\b/i,
  },
  {
    categoryId: 'cat-refund',
    targetType: 'INCOME',
    pattern: /\b(?:refund|reversal|reversed|chargeback)\b/i,
  },
  {
    categoryId: 'cat-remittance',
    targetType: 'INCOME',
    pattern: /\b(?:remit(?:tance)?|western\s+union|moneygram|wise|payoneer|prabhu\s+money|ime\s+remit)\b/i,
  },
  {
    categoryId: 'cat-freelance',
    targetType: 'INCOME',
    pattern: /\b(?:freelance|consulting|invoice|client|upwork|fiverr|dividend)\b/i,
  },

  // ── Expenditure Rules (Nepal-tailored) ────────────────────────────────────
  {
    categoryId: 'cat-utilities',
    targetType: 'EXPENSE',
    pattern:
      /\b(?:nea|electricity|vidyut|khanepani|kukl|water\s+bill|worldlink|vianet|subisu|classic\s*tech|dish\s*home|cg\s*net|nt\s*fiber|ntc|nepal\s+telecom|ncell|smart\s*cell|top[\s-]?up|recharge|data\s+pack|internet\s+bill|tv\s+bill)\b/i,
  },
  {
    categoryId: 'cat-transport',
    targetType: 'EXPENSE',
    pattern:
      /\b(?:pathao|indrive|in\s*drive|tootle|uber|taxi|petrol|diesel|fuel|oil\s+corp|noc|yatayat|bus\s+ticket|buddha\s+air|yeti\s+air|shree\s+air|airlines|flight|parking)\b/i,
  },
  {
    categoryId: 'cat-groceries',
    targetType: 'EXPENSE',
    pattern:
      /\b(?:bhat\s*bhateni|bbsm|salesberry|big\s*mart|kk\s*mart|supermarket|kirana|grocery|groceries|vegetable|tarkari|dairy|ddc|mart)\b/i,
  },
  {
    categoryId: 'cat-food',
    targetType: 'EXPENSE',
    pattern:
      /\b(?:foodmandu|bhoj|himalayan\s+java|cafe|coffee|bakery|momo|restaurant|kitchen|dining|biryani|pizza|burger|chiya|tea|thakali|sekuwa|sweet|sweets)\b/i,
  },
  {
    categoryId: 'cat-entertainment',
    targetType: 'EXPENSE',
    pattern:
      /\b(?:qfx|cinema|cinemas|movie|big\s+movies|fcube|netflix|spotify|youtube|gaming|pub|lounge|club|concert|ticket)\b/i,
  },
  {
    categoryId: 'cat-shopping',
    targetType: 'EXPENSE',
    pattern:
      /\b(?:daraz|sastodeal|hamrobazar|miniso|clothing|apparel|fashion|shoes|electronics|gadget|mobile\s+hub|store|mall|civil\s+mall|labim)\b/i,
  },
  {
    categoryId: 'cat-health',
    targetType: 'EXPENSE',
    pattern:
      /\b(?:hospital|clinic|pharmacy|medical|medicine|lab|diagnostic|hams|grande|norvic|mediciti|patan\s+hospital|teaching\s+hospital|dental|optical)\b/i,
  },
  {
    categoryId: 'cat-education',
    targetType: 'EXPENSE',
    pattern:
      /\b(?:school|college|university|tuition|exam\s+fee|course|udemy|coursera|books|stationery|tribhuvan|kathmandu\s+univ)\b/i,
  },
  {
    categoryId: 'cat-rent',
    targetType: 'EXPENSE',
    pattern: /\b(?:rent|room\s+rent|flat\s+rent|house\s+rent|hostel|lease|landlord)\b/i,
  },
  {
    categoryId: 'cat-fees',
    targetType: 'EXPENSE',
    pattern:
      /\b(?:sms\s+(?:alert\s+)?charge|service\s+charge|renewal\s+fee|annual\s+fee|mobile\s+banking\s+fee|debit\s+card\s+fee|atm\s+fee|bank\s+charge|commission|transaction\s+fee)\b/i,
  },
];

export interface CategorizationResult {
  categoryId: string | null;
  overrideType?: TransactionType;
  matchedRuleName: string;
}

export function categorizeTransaction(
  merchant: string,
  body: string,
  direction: 'EXPENSE' | 'INCOME',
  customRules: readonly CustomMerchantRule[] = []
): CategorizationResult {
  const haystack = `${merchant} ${body}`.toLowerCase();

  // 1. User-trained custom merchant rules take highest priority
  for (const rule of customRules) {
    const pattern = rule.matchPattern.trim().toLowerCase();
    if (!pattern) continue;
    if (haystack.includes(pattern)) {
      return {
        categoryId:
          rule.targetType === 'TRANSFER' ? null : rule.targetCategoryId,
        overrideType: rule.targetType,
        matchedRuleName: `custom:${rule.matchPattern}`,
      };
    }
  }

  // 2. Built-in Nepal-specific category rules
  for (const rule of BUILTIN_RULES) {
    if (rule.targetType !== direction) continue;
    if (rule.pattern.test(haystack)) {
      return {
        categoryId: rule.categoryId,
        matchedRuleName: `builtin:${rule.categoryId}`,
      };
    }
  }

  return {
    categoryId: direction === 'INCOME' ? 'cat-other-income' : 'cat-other-expense',
    matchedRuleName: 'default',
  };
}

import type { NepaliProviderDefinition } from '../types';

export const NEPALI_PROVIDERS: readonly NepaliProviderDefinition[] = [
  // ── Nepali E-Wallets & Payment Networks ───────────────────────────────────
  {
    code: 'ESEWA',
    name: 'eSewa',
    accountType: 'EWALLET',
    color: '#60BB46',
    senderPatterns: [/esewa/i, /^32121$/, /^32120$/],
    androidPackages: ['com.f1soft.esewa'],
    bodyHints: [/\besewa\b/i],
  },
  {
    code: 'KHALTI',
    name: 'Khalti',
    accountType: 'EWALLET',
    color: '#5C2D91',
    senderPatterns: [/khalti/i, /^32001$/],
    androidPackages: ['com.khalti'],
    bodyHints: [/\bkhalti\b/i],
  },
  {
    code: 'IMEPAY',
    name: 'IME Pay',
    accountType: 'EWALLET',
    color: '#DC2626',
    senderPatterns: [/ime\s*pay/i, /^31001$/],
    androidPackages: ['com.swifttechnology.imepay'],
    bodyHints: [/\bime\s*pay\b/i],
  },
  {
    code: 'PRABHUPAY',
    name: 'PrabhuPay',
    accountType: 'EWALLET',
    color: '#B91C1C',
    senderPatterns: [/prabhu\s*pay/i],
    androidPackages: ['com.prabhupay.app', 'com.prabhutechnology.prabhupay'],
    bodyHints: [/\bprabhu\s*pay\b/i],
  },
  {
    code: 'CONNECTIPS',
    name: 'connectIPS',
    accountType: 'EWALLET',
    color: '#1D4ED8',
    senderPatterns: [/connect\s*ips/i, /\bnchl\b/i, /\bcips\b/i],
    androidPackages: ['com.nchl.connectips'],
    bodyHints: [/\bconnect\s*ips\b/i],
  },
  {
    code: 'CELLPAY',
    name: 'CellPay',
    accountType: 'EWALLET',
    color: '#0284C7',
    senderPatterns: [/cell\s*pay/i],
    androidPackages: ['com.cellcom.cellpay'],
    bodyHints: [/\bcell\s*pay\b/i],
  },
  {
    code: 'NAMASTEPAY',
    name: 'Namaste Pay',
    accountType: 'EWALLET',
    color: '#EA580C',
    senderPatterns: [/namaste\s*pay/i],
    androidPackages: ['com.ndpc.namastepay'],
    bodyHints: [/\bnamaste\s*pay\b/i],
  },

  // ── Tier-1 Nepali Commercial Banks (Class A) ──────────────────────────────
  {
    code: 'NABIL',
    name: 'Nabil Bank',
    accountType: 'BANK',
    color: '#047857',
    senderPatterns: [/nabil/i, /\bnbank\b/i, /^32200$/],
    androidPackages: ['com.f1soft.nabilbank', 'com.nabilbank.nbank'],
    bodyHints: [/\bnabil\b/i, /\bnbank\b/i],
  },
  {
    code: 'NICASIA',
    name: 'NIC Asia Bank',
    accountType: 'BANK',
    color: '#DC2626',
    senderPatterns: [/nic\s*asia/i, /nicasia/i, /^34488$/],
    androidPackages: ['com.f1soft.nicasia', 'com.nicasia.mobank'],
    bodyHints: [/\bnic\s*asia\b/i],
  },
  {
    code: 'GLOBALIME',
    name: 'Global IME Bank',
    accountType: 'BANK',
    color: '#1E40AF',
    senderPatterns: [/global\s*ime/i, /\bgibl\b/i, /globalsmart/i],
    androidPackages: ['com.f1soft.globalime', 'com.globalimebank.globalsmartplus'],
    bodyHints: [/\bglobal\s*ime\b/i, /\bgibl\b/i],
  },
  {
    code: 'HBL',
    name: 'Himalayan Bank',
    accountType: 'BANK',
    color: '#0369A1',
    senderPatterns: [/himalayan/i, /\bhbl/i, /hi-?mb/i],
    androidPackages: ['com.f1soft.hbl', 'com.hbl.himb'],
    bodyHints: [/\bhimalayan\s*bank\b/i, /\bhbl\b/i],
  },
  {
    code: 'NIMB',
    name: 'NIMB',
    accountType: 'BANK',
    color: '#065F46',
    senderPatterns: [/\bnimb\b/i, /\bnibl\b/i, /mega\s*bank/i],
    androidPackages: ['com.f1soft.nibl', 'com.nimb.smart'],
    bodyHints: [/\bnimb\b/i, /\bnibl\b/i, /nepal\s+investment\s+mega/i],
  },
  {
    code: 'SIDDHARTHA',
    name: 'Siddhartha Bank',
    accountType: 'BANK',
    color: '#B45309',
    senderPatterns: [/siddhartha/i, /\bsbl\b/i],
    androidPackages: ['com.f1soft.siddharthabank', 'com.sbl.banksmart'],
    bodyHints: [/\bsiddhartha\b/i, /\bsbl\s+alert\b/i],
  },
  {
    code: 'SANIMA',
    name: 'Sanima Bank',
    accountType: 'BANK',
    color: '#0F766E',
    senderPatterns: [/sanima/i],
    androidPackages: ['com.f1soft.sanimabank', 'com.sanimabank.sajilo'],
    bodyHints: [/\bsanima\b/i],
  },
  {
    code: 'EVEREST',
    name: 'Everest Bank',
    accountType: 'BANK',
    color: '#991B1B',
    senderPatterns: [/everest/i, /\bebl\b/i],
    androidPackages: ['com.f1soft.everestbank', 'com.ebl.touch24'],
    bodyHints: [/\beverest\s*bank\b/i, /\bebl\b/i],
  },
  {
    code: 'PRABHU',
    name: 'Prabhu Bank',
    accountType: 'BANK',
    color: '#C2410C',
    senderPatterns: [/prabhu\s*bank/i, /^prabhu$/i],
    androidPackages: ['com.f1soft.prabhubank'],
    bodyHints: [/\bprabhu\s*bank\b/i],
  },
  {
    code: 'MBL',
    name: 'Machhapuchchhre Bank',
    accountType: 'BANK',
    color: '#0284C7',
    senderPatterns: [/machhapuch/i, /\bmbl\b/i],
    androidPackages: ['com.f1soft.mbl'],
    bodyHints: [/\bmachhapuch/i, /\bmbl\b/i],
  },
  {
    code: 'KUMARI',
    name: 'Kumari Bank',
    accountType: 'BANK',
    color: '#7C3AED',
    senderPatterns: [/kumari/i, /\bkbl\b/i],
    androidPackages: ['com.f1soft.kumaribank'],
    bodyHints: [/\bkumari\s*bank\b/i, /\bkbl\b/i],
  },
  {
    code: 'LSBL',
    name: 'Laxmi Sunrise Bank',
    accountType: 'BANK',
    color: '#EA580C',
    senderPatterns: [/laxmi/i, /sunrise/i, /\blsbl\b/i],
    androidPackages: ['com.f1soft.laxmibank', 'com.laxmisunrise.orange'],
    bodyHints: [/\blaxmi\s*sunrise\b/i, /\blaxmi\s*bank\b/i, /\blsbl\b/i],
  },
  {
    code: 'NMB',
    name: 'NMB Bank',
    accountType: 'BANK',
    color: '#0369A1',
    senderPatterns: [/\bnmb\b/i, /nmb\s*bank/i, /enmb/i],
    androidPackages: ['com.f1soft.nmbbank'],
    bodyHints: [/\bnmb\s*bank\b/i, /\bnmb\s+a\/c\b/i, /\benmb\b/i],
  },
  {
    code: 'RBB',
    name: 'Rastriya Banijya Bank',
    accountType: 'BANK',
    color: '#1D4ED8',
    senderPatterns: [/\brbb/i, /banijya/i],
    androidPackages: ['com.f1soft.rbb'],
    bodyHints: [/\brbb\b/i, /rastriya\s+banijya/i],
  },
  {
    code: 'NBL',
    name: 'Nepal Bank Ltd',
    accountType: 'BANK',
    color: '#0E7490',
    senderPatterns: [/nepal\s*bank/i, /\bnbl\b/i],
    androidPackages: ['com.f1soft.nepalbank'],
    bodyHints: [/\bnepal\s*bank\b/i, /\bnbl\b/i],
  },
  {
    code: 'ADBL',
    name: 'ADBL Bank',
    accountType: 'BANK',
    color: '#15803D',
    senderPatterns: [/\badbl/i, /krishi/i],
    androidPackages: ['com.f1soft.adbl'],
    bodyHints: [/\badbl\b/i, /agricultural\s+development\s+bank/i],
  },
  {
    code: 'PRIME',
    name: 'Prime Commercial Bank',
    accountType: 'BANK',
    color: '#0D9488',
    senderPatterns: [/prime\s*bank/i, /\bpcbl\b/i],
    androidPackages: ['com.f1soft.primebank'],
    bodyHints: [/\bprime\s*(?:commercial\s*)?bank\b/i],
  },
  {
    code: 'CITIZENS',
    name: 'Citizens Bank',
    accountType: 'BANK',
    color: '#059669',
    senderPatterns: [/citizens/i, /\bczbil\b/i],
    androidPackages: ['com.f1soft.citizensbank'],
    bodyHints: [/\bcitizens\s*bank\b/i],
  },
  {
    code: 'NSBI',
    name: 'Nepal SBI Bank',
    accountType: 'BANK',
    color: '#2563EB',
    senderPatterns: [/nsbi/i, /nepal\s*sbi/i],
    androidPackages: ['com.f1soft.nsbi'],
    bodyHints: [/\bnepal\s*sbi\b/i, /\bnsbi\b/i],
  },
  {
    code: 'SCB',
    name: 'Standard Chartered',
    accountType: 'BANK',
    color: '#047857',
    senderPatterns: [/scbnl/i, /std\s*chart/i, /standard\s*chartered/i],
    androidPackages: ['com.sc.mobile.np'],
    bodyHints: [/standard\s*chartered/i, /\bscbnl\b/i],
  },
];

/** All whitelisted Android package names for NotificationListenerService. */
export const DEFAULT_ALLOWED_NOTIFICATION_PACKAGES: readonly string[] =
  NEPALI_PROVIDERS.flatMap((p) => p.androidPackages);

export interface ProviderMatch {
  provider: NepaliProviderDefinition | null;
  matchedBy: 'PACKAGE' | 'SENDER' | 'BODY' | 'FALLBACK';
  fallbackName?: string;
}

/**
 * Resolves the issuing Nepali bank or e-wallet.
 * Priority: Android Package Name > SMS Sender ID > Body Hint (preferring issuing bank over wallet mentions like "Load eSewa").
 */
export function matchNepaliProvider(
  sender: string,
  body: string,
  packageName?: string | null
): ProviderMatch {
  if (packageName) {
    const pkgLower = packageName.toLowerCase();
    const byPkg = NEPALI_PROVIDERS.find((p) =>
      p.androidPackages.some((pkg) => pkg.toLowerCase() === pkgLower)
    );
    if (byPkg) {
      return { provider: byPkg, matchedBy: 'PACKAGE' };
    }
  }

  const trimmedSender = sender.trim();
  if (trimmedSender) {
    const bySender = NEPALI_PROVIDERS.find((p) =>
      p.senderPatterns.some((re) => re.test(trimmedSender))
    );
    if (bySender) {
      return { provider: bySender, matchedBy: 'SENDER' };
    }
  }

  // Body hints: check banks BEFORE wallets so "Your Nabil A/C debited for Load eSewa" resolves to Nabil!
  const banksFirst = [
    ...NEPALI_PROVIDERS.filter((p) => p.accountType === 'BANK'),
    ...NEPALI_PROVIDERS.filter((p) => p.accountType === 'EWALLET'),
  ];

  // Special case: if body explicitly says "your eSewa wallet / your Khalti wallet / via eSewa" without a bank A/C prefix
  const ownWalletMatch = body.match(
    /\b(?:your\s+)?(esewa|khalti|ime\s*pay|prabhu\s*pay)\s+(?:wallet|account)\b/i
  );
  if (ownWalletMatch) {
    const walletProvider = NEPALI_PROVIDERS.find(
      (p) =>
        p.accountType === 'EWALLET' &&
        p.bodyHints.some((re) => re.test(ownWalletMatch[1]))
    );
    if (walletProvider) {
      return { provider: walletProvider, matchedBy: 'BODY' };
    }
  }

  const byBody = banksFirst.find((p) => p.bodyHints.some((re) => re.test(body)));
  if (byBody) {
    return { provider: byBody, matchedBy: 'BODY' };
  }

  // Fallback for unlisted Nepali banks, development banks (e.g. Muktinath, Garima, Jyoti), or cooperatives (Sahakari)
  const fallbackName = inferFallbackInstitutionName(trimmedSender, body);
  return {
    provider: null,
    matchedBy: 'FALLBACK',
    fallbackName,
  };
}

function inferFallbackInstitutionName(sender: string, body: string): string {
  const bankInBody = body.match(
    /\b([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,3}\s+(?:Bikas\s+Bank|Bank|Finance|Sahakari|Cooperative))\b/
  );
  if (bankInBody) {
    return bankInBody[1].trim();
  }

  if (sender && !/^\+?\d{4,15}$/.test(sender) && sender.toLowerCase() !== 'pasted') {
    return sender.replace(/[_-]+/g, ' ').trim().slice(0, 32);
  }

  return 'Nepali Bank / Wallet';
}

import { describe, expect, it } from 'vitest';
import { timestampToBs } from '@/features/calendar/bsCalendar';
import { parseFinancialMessage } from '../pipeline';
import type { RawFinancialMessage } from '../types';

interface CorpusCase {
  name: string;
  sender: string;
  packageName?: string;
  title?: string;
  source?: 'SMS' | 'NOTIFICATION';
  body: string;
  expectProviderCode: string;
  expectType: 'EXPENSE' | 'INCOME';
  expectAmountPaisa: number;
  expectBalancePaisa?: number | null;
  expectCategoryId?: string;
  expectAccountMask?: string;
  expectNeedsReview?: boolean;
  expectAtm?: boolean;
  expectWalletLoadHint?: boolean;
}

const FIXED_NOW = Date.UTC(2026, 11, 5, 6, 0, 0);

const NEPALI_CORPUS: CorpusCase[] = [
  // ── eSewa (SMS & Push Notifications) ─────────────────────────────────────
  {
    name: 'eSewa peer transfer debit',
    sender: 'eSewa',
    body: 'You have sent NPR 1,250.00 to Ram Sharma (9841234567). Ref: 0AB12CD. Avail Bal: NPR 8,750.00',
    expectProviderCode: 'ESEWA',
    expectType: 'EXPENSE',
    expectAmountPaisa: 125000,
    expectBalancePaisa: 875000,
  },
  {
    name: 'eSewa QR coffee payment',
    sender: '32121',
    body: 'NPR 480.00 has been paid to Himalayan Java Coffee via eSewa QR. Ref: ESW9912. Balance: NPR 8,270.00',
    expectProviderCode: 'ESEWA',
    expectType: 'EXPENSE',
    expectAmountPaisa: 48000,
    expectBalancePaisa: 827000,
    expectCategoryId: 'cat-food',
  },
  {
    name: 'eSewa WorldLink utility bill',
    sender: 'eSewa',
    body: 'Your payment of NPR 1,850.00 for WorldLink Internet was successful. Txn ID: 09XYZ12. Balance: NPR 6,420.00',
    expectProviderCode: 'ESEWA',
    expectType: 'EXPENSE',
    expectAmountPaisa: 185000,
    expectBalancePaisa: 642000,
    expectCategoryId: 'cat-utilities',
  },
  {
    name: 'eSewa NEA electricity payment',
    sender: 'eSewa',
    body: 'Your payment of NPR 1,120.50 for NEA Electricity Bill was successful. Balance: NPR 5,299.50',
    expectProviderCode: 'ESEWA',
    expectType: 'EXPENSE',
    expectAmountPaisa: 112050,
    expectBalancePaisa: 529950,
    expectCategoryId: 'cat-utilities',
  },
  {
    name: 'eSewa received from friend',
    sender: 'eSewa',
    body: 'You have received NPR 2,500.00 from Sita Gurung (9851001122). Avail Bal: NPR 11,250.00',
    expectProviderCode: 'ESEWA',
    expectType: 'INCOME',
    expectAmountPaisa: 250000,
    expectBalancePaisa: 1125000,
  },
  {
    name: 'eSewa loaded from bank',
    sender: 'eSewa',
    body: 'NPR 10,000.00 has been loaded to your eSewa wallet from Nabil Bank. Ref: LD8812. Balance: NPR 18,750.00',
    expectProviderCode: 'ESEWA',
    expectType: 'INCOME',
    expectAmountPaisa: 1000000,
    expectBalancePaisa: 1875000,
    expectWalletLoadHint: true,
  },
  {
    name: 'eSewa cashback reward',
    sender: 'eSewa',
    body: 'Congratulations! Cashback of NPR 50.00 has been credited to your eSewa wallet.',
    expectProviderCode: 'ESEWA',
    expectType: 'INCOME',
    expectAmountPaisa: 5000,
    expectCategoryId: 'cat-cashback',
  },
  {
    name: 'eSewa Android push notification (Foodmandu)',
    sender: 'Payment Successful',
    packageName: 'com.f1soft.esewa',
    title: 'Payment Successful',
    source: 'NOTIFICATION',
    body: 'Rs. 1,240.00 paid to Foodmandu via eSewa. Balance: Rs. 5,100.00',
    expectProviderCode: 'ESEWA',
    expectType: 'EXPENSE',
    expectAmountPaisa: 124000,
    expectBalancePaisa: 510000,
    expectCategoryId: 'cat-food',
  },

  // ── Khalti ───────────────────────────────────────────────────────────────
  {
    name: 'Khalti Pathao payment push',
    sender: 'Khalti',
    packageName: 'com.khalti',
    source: 'NOTIFICATION',
    body: 'Your Khalti account has been debited by Rs. 450.00 for Pathao Nepal. Txn ID: KH88231. Bal: Rs. 1,350.00',
    expectProviderCode: 'KHALTI',
    expectType: 'EXPENSE',
    expectAmountPaisa: 45000,
    expectBalancePaisa: 135000,
    expectCategoryId: 'cat-transport',
  },
  {
    name: 'Khalti wallet load from NIC Asia',
    sender: 'Khalti',
    body: 'Your Khalti wallet has been loaded with Rs. 5,000.00 from NIC Asia Bank. Balance: Rs. 6,350.00',
    expectProviderCode: 'KHALTI',
    expectType: 'INCOME',
    expectAmountPaisa: 500000,
    expectBalancePaisa: 635000,
    expectWalletLoadHint: true,
  },
  {
    name: 'Khalti received money',
    sender: 'Khalti',
    body: 'You received Rs. 1,000.00 in your Khalti wallet from 9801234567. Bal: Rs. 2,350.00',
    expectProviderCode: 'KHALTI',
    expectType: 'INCOME',
    expectAmountPaisa: 100000,
    expectBalancePaisa: 235000,
  },
  {
    name: 'Khalti cashback earned',
    sender: 'Khalti',
    body: 'You earned Rs. 25.00 cashback on Khalti for NTC Topup.',
    expectProviderCode: 'KHALTI',
    expectType: 'INCOME',
    expectAmountPaisa: 2500,
    expectCategoryId: 'cat-cashback',
  },
  {
    name: 'Khalti QFX movie ticket',
    sender: 'Khalti',
    body: 'Your Khalti account has been debited by Rs. 900.00 for QFX Cinemas Civil Mall. Bal: Rs. 1,450.00',
    expectProviderCode: 'KHALTI',
    expectType: 'EXPENSE',
    expectAmountPaisa: 90000,
    expectCategoryId: 'cat-entertainment',
  },

  // ── IME Pay, PrabhuPay, connectIPS, CellPay, Namaste Pay ─────────────────
  {
    name: 'IME Pay Bhatbhateni QR',
    sender: 'IMEPay',
    packageName: 'com.swifttechnology.imepay',
    source: 'NOTIFICATION',
    body: 'NPR 3,750.00 paid to Bhatbhateni Supermarket via IME Pay. Ref: IME7721. Avail Bal: NPR 3,250.00',
    expectProviderCode: 'IMEPAY',
    expectType: 'EXPENSE',
    expectAmountPaisa: 375000,
    expectBalancePaisa: 325000,
    expectCategoryId: 'cat-groceries',
  },
  {
    name: 'IME Pay wallet load',
    sender: 'IMEPay',
    body: 'Your IME Pay wallet is credited with NPR 5,000.00 from Global IME Bank. Bal: NPR 8,250.00',
    expectProviderCode: 'IMEPAY',
    expectType: 'INCOME',
    expectAmountPaisa: 500000,
    expectBalancePaisa: 825000,
  },
  {
    name: 'PrabhuPay Ncell topup',
    sender: 'PrabhuPay',
    body: 'Rs. 600.00 debited from your PrabhuPay wallet for Ncell Recharge. Bal: Rs. 1,400.00',
    expectProviderCode: 'PRABHUPAY',
    expectType: 'EXPENSE',
    expectAmountPaisa: 60000,
    expectBalancePaisa: 140000,
    expectCategoryId: 'cat-utilities',
  },
  {
    name: 'connectIPS outgoing rent transfer',
    sender: 'connectIPS',
    body: 'NPR 18,000.00 has been debited from your A/C ***4821 via connectIPS for Room Rent. Ref: CIPS99812',
    expectProviderCode: 'CONNECTIPS',
    expectType: 'EXPENSE',
    expectAmountPaisa: 1800000,
    expectCategoryId: 'cat-rent',
    expectAccountMask: '4821',
  },
  {
    name: 'connectIPS incoming freelance credit',
    sender: 'NCHL',
    body: 'Your A/C ***4821 is credited with NPR 25,000.00 via connectIPS from Acme Consulting Invoice.',
    expectProviderCode: 'CONNECTIPS',
    expectType: 'INCOME',
    expectAmountPaisa: 2500000,
    expectCategoryId: 'cat-freelance',
  },
  {
    name: 'CellPay utility payment',
    sender: 'CellPay',
    body: 'NPR 1,400.00 paid for Vianet Internet via CellPay. Bal: NPR 4,100.00',
    expectProviderCode: 'CELLPAY',
    expectType: 'EXPENSE',
    expectAmountPaisa: 140000,
    expectCategoryId: 'cat-utilities',
  },
  {
    name: 'Namaste Pay NTC Data Pack',
    sender: 'NamastePay',
    body: 'Rs. 299.00 deducted from your Namaste Pay wallet for NTC Data Pack. Bal: Rs. 701.00',
    expectProviderCode: 'NAMASTEPAY',
    expectType: 'EXPENSE',
    expectAmountPaisa: 29900,
    expectCategoryId: 'cat-utilities',
  },

  // ── Major Nepali Commercial Banks (Class A) ──────────────────────────────
  {
    name: 'Nabil Bank Fonepay QR Bhatbhateni',
    sender: 'NabilBank',
    body: 'Dear Customer, Your A/C 001***4821 is debited by NPR 4,850.00 on 2026-12-05 for Fonepay QR payment at Bhatbhateni Supermarket. Avail Bal: NPR 40,150.00',
    expectProviderCode: 'NABIL',
    expectType: 'EXPENSE',
    expectAmountPaisa: 485000,
    expectBalancePaisa: 4015000,
    expectCategoryId: 'cat-groceries',
    expectAccountMask: '4821',
  },
  {
    name: 'Nabil Bank Daraz shopping payment',
    sender: '32200',
    body: 'Your Nabil A/C 001***4821 debited by NPR 6,500.00 for Daraz Online Shopping. Avl Bal: NPR 33,650.00',
    expectProviderCode: 'NABIL',
    expectType: 'EXPENSE',
    expectAmountPaisa: 650000,
    expectBalancePaisa: 3365000,
    expectCategoryId: 'cat-shopping',
  },
  {
    name: 'NIC Asia Salary Credit with Nepali lakh commas',
    sender: 'NICASIA',
    body: 'Your Ac # XXXX9876 has been credited with NPR 85,000.00 on 05/12/2026. Remarks: Monthly Salary Credit. Avl Bal: NPR 1,25,000.00',
    expectProviderCode: 'NICASIA',
    expectType: 'INCOME',
    expectAmountPaisa: 8500000,
    expectBalancePaisa: 12500000,
    expectCategoryId: 'cat-salary',
    expectAccountMask: '9876',
  },
  {
    name: 'NIC Asia hospital payment',
    sender: 'NICASIA',
    body: 'Your Ac # XXXX9876 is debited by NPR 3,200.00 at Grande Hospital Pharmacy. Avl Bal: NPR 1,21,800.00',
    expectProviderCode: 'NICASIA',
    expectType: 'EXPENSE',
    expectAmountPaisa: 320000,
    expectCategoryId: 'cat-health',
  },
  {
    name: 'Global IME ATM withdrawal with BS date',
    sender: 'GlobalIME',
    body: 'A/C 075***1122 debited with NPR 5,000.00 on 2083/08/19 for ATM Withdrawal at Putalisadak. Bal: NPR 22,500.00',
    expectProviderCode: 'GLOBALIME',
    expectType: 'EXPENSE',
    expectAmountPaisa: 500000,
    expectBalancePaisa: 2250000,
    expectAccountMask: '1122',
    expectAtm: true,
  },
  {
    name: 'Himalayan Bank Load eSewa debit',
    sender: 'HBL',
    body: 'Dear Customer, NPR 10,000.00 has been withdrawn from your A/C ***3344 for Load eSewa on 05-Dec-2026. Avail Bal: NPR 64,200.50',
    expectProviderCode: 'HBL',
    expectType: 'EXPENSE',
    expectAmountPaisa: 1000000,
    expectBalancePaisa: 6420050,
    expectWalletLoadHint: true,
  },
  {
    name: 'NIMB BigMart POS purchase',
    sender: 'NIMB',
    body: 'Your NIMB A/C 012***9012 is debited by Rs. 2,300.00 for POS Purchase at BigMart Lazimpat. Avl Bal: Rs. 18,450.25',
    expectProviderCode: 'NIMB',
    expectType: 'EXPENSE',
    expectAmountPaisa: 230000,
    expectBalancePaisa: 1845025,
    expectCategoryId: 'cat-groceries',
  },
  {
    name: 'Siddhartha Bank interest credit',
    sender: 'SBL',
    body: 'SBL Alert: NPR 1,500.00 credited to A/C ***5511 on 2026-12-05 (Interest Credited). Current Bal: NPR 31,500.00',
    expectProviderCode: 'SIDDHARTHA',
    expectType: 'INCOME',
    expectAmountPaisa: 150000,
    expectBalancePaisa: 3150000,
    expectCategoryId: 'cat-interest',
  },
  {
    name: 'Sanima Bank mobile banking renewal fee',
    sender: 'SanimaBank',
    body: 'Your Sanima A/C 004***7788 debited by NPR 250.00 for Mobile Banking Fee. Bal: NPR 14,750.00',
    expectProviderCode: 'SANIMA',
    expectType: 'EXPENSE',
    expectAmountPaisa: 25000,
    expectBalancePaisa: 1475000,
    expectCategoryId: 'cat-fees',
  },
  {
    name: 'Everest Bank Fonepay IBFT transfer',
    sender: 'EBL',
    body: 'EBL: Your A/c XXXX2211 is debited by NRs. 3,400.00 on 05/12/2026 via Fonepay IBFT to Ramesh Thapa. Avl Bal: NRs. 52,000.00',
    expectProviderCode: 'EVEREST',
    expectType: 'EXPENSE',
    expectAmountPaisa: 340000,
    expectBalancePaisa: 5200000,
  },
  {
    name: 'Prabhu Bank NEA bill deduction',
    sender: 'PrabhuBank',
    body: 'Dear Customer, NPR 1,200.00 deducted from A/C ***6677 for NEA Electricity Bill. Avail Bal: NPR 9,800.00',
    expectProviderCode: 'PRABHU',
    expectType: 'EXPENSE',
    expectAmountPaisa: 120000,
    expectBalancePaisa: 980000,
    expectCategoryId: 'cat-utilities',
  },
  {
    name: 'Machhapuchchhre Bank Buddha Air ticket',
    sender: 'MBL',
    body: 'Your MBL A/C ***1290 is debited by NPR 7,850.00 for Buddha Air Flight Ticket. Bal: NPR 44,150.00',
    expectProviderCode: 'MBL',
    expectType: 'EXPENSE',
    expectAmountPaisa: 785000,
    expectCategoryId: 'cat-transport',
  },
  {
    name: 'Kumari Bank Subisu internet payment',
    sender: 'KBL',
    body: 'Kumari Bank: NPR 1,650.00 debited from A/C ***8899 for Subisu Internet Bill. Avail Bal: NPR 19,350.00',
    expectProviderCode: 'KUMARI',
    expectType: 'EXPENSE',
    expectAmountPaisa: 165000,
    expectCategoryId: 'cat-utilities',
  },
  {
    name: 'Laxmi Sunrise Bank remittance credit',
    sender: 'LSBL',
    body: 'Your Laxmi Sunrise A/C ***4321 is credited by NPR 1,50,000.00 from Wise Remittance. Avl Bal: NPR 2,10,000.00',
    expectProviderCode: 'LSBL',
    expectType: 'INCOME',
    expectAmountPaisa: 15000000,
    expectBalancePaisa: 21000000,
    expectCategoryId: 'cat-remittance',
  },
  {
    name: 'NMB Bank college tuition payment',
    sender: 'NMBBank',
    body: 'Dear Customer, NPR 35,000.00 debited from your NMB A/C ***3001 for College Tuition Fee. Bal: NPR 80,000.00',
    expectProviderCode: 'NMB',
    expectType: 'EXPENSE',
    expectAmountPaisa: 3500000,
    expectCategoryId: 'cat-education',
  },
  {
    name: 'Rastriya Banijya Bank salary deposit',
    sender: 'RBB',
    body: 'RBB: Your A/C ***5009 has been deposited with NPR 62,400.00 Remarks: Government Salary. Bal: NPR 1,85,400.00',
    expectProviderCode: 'RBB',
    expectType: 'INCOME',
    expectAmountPaisa: 6240000,
    expectBalancePaisa: 18540000,
    expectCategoryId: 'cat-salary',
  },
  {
    name: 'Nepal Bank Ltd petrol pump payment',
    sender: 'NepalBank',
    body: 'NBL Alert: A/C ***6123 debited by Rs. 1,500.00 at Sajha Petrol Pump Fuel. Avail Bal: Rs. 28,500.00',
    expectProviderCode: 'NBL',
    expectType: 'EXPENSE',
    expectAmountPaisa: 150000,
    expectCategoryId: 'cat-transport',
  },
  {
    name: 'ADBL refund credit',
    sender: 'ADBL',
    body: 'Your ADBL A/C ***7012 has been credited by NPR 2,150.00 for Daraz Order Refund. Bal: NPR 16,150.00',
    expectProviderCode: 'ADBL',
    expectType: 'INCOME',
    expectAmountPaisa: 215000,
    expectCategoryId: 'cat-refund',
  },
  {
    name: 'Prime Commercial Bank restaurant dinner',
    sender: 'PrimeBank',
    body: 'Prime Bank: NPR 2,850.00 debited from A/C ***4455 at Jimbu Thakali Kitchen. Avail Bal: NPR 12,150.00',
    expectProviderCode: 'PRIME',
    expectType: 'EXPENSE',
    expectAmountPaisa: 285000,
    expectCategoryId: 'cat-food',
  },
  {
    name: 'Citizens Bank SMS alert charge',
    sender: 'Citizens',
    body: 'Citizens Bank: Your A/C ***2020 is debited by NPR 150.00 for SMS Alert Charge. Bal: NPR 11,850.00',
    expectProviderCode: 'CITIZENS',
    expectType: 'EXPENSE',
    expectAmountPaisa: 15000,
    expectCategoryId: 'cat-fees',
  },
  {
    name: 'Nepal SBI Bank InDrive ride',
    sender: 'NSBI',
    body: 'NSBI: Rs. 340.00 debited from A/C ***9900 for InDrive Ride Payment. Avl Bal: Rs. 45,660.00',
    expectProviderCode: 'NSBI',
    expectType: 'EXPENSE',
    expectAmountPaisa: 34000,
    expectCategoryId: 'cat-transport',
  },
  {
    name: 'Standard Chartered Nepal cafe purchase',
    sender: 'SCBNL',
    body: 'SCBNL: NPR 1,100.00 debited from A/C ending 8181 at Kar.ma Coffee Cafe. Avail Bal: NPR 2,40,900.00',
    expectProviderCode: 'SCB',
    expectType: 'EXPENSE',
    expectAmountPaisa: 110000,
    expectBalancePaisa: 24090000,
    expectCategoryId: 'cat-food',
  },

  // ── Unlisted Development Banks / Cooperatives (Fallback Parser) ──────────
  {
    name: 'Unlisted Muktinath Bikas Bank fallback with needsReview',
    sender: '33011',
    body: 'Muktinath Bikas Bank: Your A/C ***4411 is debited by NPR 950.00 on 2026-12-05 at Salesberry Mart. Avail Bal: NPR 12,050.00',
    expectProviderCode: 'GENERIC_NP',
    expectType: 'EXPENSE',
    expectAmountPaisa: 95000,
    expectBalancePaisa: 1205000,
    expectCategoryId: 'cat-groceries',
    expectNeedsReview: true,
  },
  {
    name: 'Local Nepali Sahakari cooperative deposit in Devanagari digits',
    sender: '35002',
    body: 'Sagarmatha Sahakari: A/C ***1204 credited with रु १५,०००.०० on 2083-08-20. Bal: रु १,१५,०००.००',
    expectProviderCode: 'GENERIC_NP',
    expectType: 'INCOME',
    expectAmountPaisa: 1500000,
    expectBalancePaisa: 11500000,
    expectNeedsReview: true,
  },
  {
    name: 'Garima Bikas Bank fallback debit',
    sender: 'GarimaBikas',
    body: 'Garima Bikas Bank: Your A/C ***6110 is debited by NPR 2,200.00 at DishHome Fiber. Avail Bal: NPR 17,800.00',
    expectProviderCode: 'GENERIC_NP',
    expectType: 'EXPENSE',
    expectAmountPaisa: 220000,
    expectBalancePaisa: 1780000,
    expectCategoryId: 'cat-utilities',
    expectNeedsReview: true,
  },
  {
    name: 'eSewa Khanepani water bill',
    sender: 'eSewa',
    body: 'Your payment of NPR 640.00 for KUKL Khanepani Water Bill was successful. Balance: NPR 4,460.00',
    expectProviderCode: 'ESEWA',
    expectType: 'EXPENSE',
    expectAmountPaisa: 64000,
    expectCategoryId: 'cat-utilities',
  },
  {
    name: 'Khalti ClassicTech internet renewal',
    sender: 'Khalti',
    body: 'Rs. 1,550.00 paid for ClassicTech Internet via Khalti. Bal: Rs. 2,900.00',
    expectProviderCode: 'KHALTI',
    expectType: 'EXPENSE',
    expectAmountPaisa: 155000,
    expectCategoryId: 'cat-utilities',
  },
  {
    name: 'Nabil Bank HAMS hospital lab payment',
    sender: 'NabilBank',
    body: 'Dear Customer, Your A/C ***4821 is debited by NPR 4,200.00 at HAMS Hospital Diagnostic Lab. Avail Bal: NPR 35,950.00',
    expectProviderCode: 'NABIL',
    expectType: 'EXPENSE',
    expectAmountPaisa: 420000,
    expectCategoryId: 'cat-health',
  },
  {
    name: 'NIC Asia Yeti Airlines ticket',
    sender: 'NICASIA',
    body: 'Your Ac # XXXX9876 debited by NPR 5,600.00 for Yeti Airlines Pokhara Flight. Avl Bal: NPR 1,16,200.00',
    expectProviderCode: 'NICASIA',
    expectType: 'EXPENSE',
    expectAmountPaisa: 560000,
    expectCategoryId: 'cat-transport',
  },
  {
    name: 'Global IME Bhoj food delivery',
    sender: 'GlobalIME',
    body: 'Global IME: NPR 890.00 debited from A/C ***1122 for Bhoj Food Delivery. Bal: NPR 21,610.00',
    expectProviderCode: 'GLOBALIME',
    expectType: 'EXPENSE',
    expectAmountPaisa: 89000,
    expectCategoryId: 'cat-food',
  },
  {
    name: 'HBL Spotify subscription charge',
    sender: 'HBL',
    body: 'HBL Alert: NPR 420.00 debited from your A/C ***3344 for Spotify Subscription. Avail Bal: NPR 63,780.50',
    expectProviderCode: 'HBL',
    expectType: 'EXPENSE',
    expectAmountPaisa: 42000,
    expectCategoryId: 'cat-entertainment',
  },
  {
    name: 'NIMB Upwork freelance credit',
    sender: 'NIMB',
    body: 'Your NIMB A/C ***9012 is credited with NPR 65,000.00 from Upwork Freelance Payout. Avl Bal: NPR 83,450.25',
    expectProviderCode: 'NIMB',
    expectType: 'INCOME',
    expectAmountPaisa: 6500000,
    expectCategoryId: 'cat-freelance',
  },
  {
    name: 'Siddhartha Bank CG Net bill',
    sender: 'Siddhartha',
    body: 'SBL: Rs. 1,199.00 debited from A/C ***5511 for CG Net Internet. Current Bal: Rs. 30,301.00',
    expectProviderCode: 'SIDDHARTHA',
    expectType: 'EXPENSE',
    expectAmountPaisa: 119900,
    expectCategoryId: 'cat-utilities',
  },
  {
    name: 'Sanima Bank Patan Hospital pharmacy',
    sender: 'Sanima',
    body: 'Sanima Bank: NPR 780.00 debited from A/C ***7788 at Patan Hospital Pharmacy. Bal: NPR 13,970.00',
    expectProviderCode: 'SANIMA',
    expectType: 'EXPENSE',
    expectAmountPaisa: 78000,
    expectCategoryId: 'cat-health',
  },
  {
    name: 'Everest Bank Debit Card annual fee',
    sender: 'EverestBank',
    body: 'EBL: A/C XXXX2211 debited by NPR 500.00 for Debit Card Fee. Avl Bal: NPR 51,500.00',
    expectProviderCode: 'EVEREST',
    expectType: 'EXPENSE',
    expectAmountPaisa: 50000,
    expectCategoryId: 'cat-fees',
  },
  {
    name: 'Prabhu Bank Hostel rent payment',
    sender: 'PrabhuBank',
    body: 'Prabhu Bank: NPR 11,500.00 debited from A/C ***6677 for Hostel Rent. Avail Bal: NPR 28,300.00',
    expectProviderCode: 'PRABHU',
    expectType: 'EXPENSE',
    expectAmountPaisa: 1150000,
    expectCategoryId: 'cat-rent',
  },
  {
    name: 'eSewa NTC topup push notification',
    sender: 'eSewa',
    packageName: 'com.f1soft.esewa',
    source: 'NOTIFICATION',
    body: 'NPR 200.00 paid for NTC Topup 9841234567 via eSewa. Balance: NPR 4,260.00',
    expectProviderCode: 'ESEWA',
    expectType: 'EXPENSE',
    expectAmountPaisa: 20000,
    expectCategoryId: 'cat-utilities',
  },
];

describe('Nepali Bank & E-Wallet Parser Corpus', () => {
  it.each(NEPALI_CORPUS)('parses: $name', (tc) => {
    const raw: RawFinancialMessage = {
      id: `corpus-${tc.name}`,
      sender: tc.sender,
      packageName: tc.packageName,
      title: tc.title,
      body: tc.body,
      receivedAt: FIXED_NOW,
      source: tc.source ?? 'SMS',
    };

    const outcome = parseFinancialMessage(raw);
    expect(outcome.status).toBe('PARSED');
    if (outcome.status !== 'PARSED') return;

    const c = outcome.candidate;
    expect(c.providerCode).toBe(tc.expectProviderCode);
    expect(c.type).toBe(tc.expectType);
    expect(c.amountPaisa).toBe(tc.expectAmountPaisa);

    if (tc.expectBalancePaisa !== undefined) {
      expect(c.availableBalancePaisa).toBe(tc.expectBalancePaisa);
    }
    if (tc.expectCategoryId !== undefined) {
      expect(c.categoryId).toBe(tc.expectCategoryId);
    }
    if (tc.expectAccountMask !== undefined) {
      expect(c.maskedAccount).toBe(tc.expectAccountMask);
    }
    if (tc.expectNeedsReview !== undefined) {
      expect(c.needsReview).toBe(tc.expectNeedsReview);
    }
    if (tc.expectAtm !== undefined) {
      expect(c.isAtmWithdrawal).toBe(tc.expectAtm);
    }
    if (tc.expectWalletLoadHint !== undefined) {
      expect(c.isWalletLoadHint).toBe(tc.expectWalletLoadHint);
    }
  });

  it('converts embedded Bikram Sambat dates (e.g. 2083/08/19) into accurate UTC timestamps', () => {
    const outcome = parseFinancialMessage({
      id: 'bs-date-test',
      sender: 'GlobalIME',
      body: 'A/C 075***1122 debited with NPR 5,000.00 on 2083/08/19 for ATM Withdrawal at Putalisadak. Bal: NPR 22,500.00',
      receivedAt: Date.UTC(2026, 11, 20, 6, 0, 0),
      source: 'SMS',
    });
    expect(outcome.status).toBe('PARSED');
    if (outcome.status === 'PARSED') {
      expect(timestampToBs(outcome.candidate.occurredAt)).toEqual({
        year: 2083,
        month: 8,
        day: 19,
      });
    }
  });
});

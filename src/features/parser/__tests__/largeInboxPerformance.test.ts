import { describe, expect, it } from 'vitest';
import { parseBatchMessages } from '../pipeline';
import type { RawFinancialMessage } from '../types';

describe('Large SMS Inbox Performance (1,000+ Alerts)', () => {
  it('parses, deduplicates, filters OTPs, and pairs self-transfers across 2,000 messages in < 1500ms', () => {
    const baseTime = Date.UTC(2026, 8, 1, 8, 0, 0);
    const messages: RawFinancialMessage[] = [];

    // 1. 1,200 distinct bank & wallet expenses/income spread over 90 days
    const esewaEntries: { idx: number; ts: number; amt: number }[] = [];
    for (let i = 0; i < 1200; i++) {
      const ts = baseTime + i * 90 * 60_000;
      const amt = 150 + (i % 45) * 75;
      if (i % 10 === 0) {
        messages.push({
          id: `inc_${i}`,
          sender: 'NabilBank',
          body: `Dear Customer, Your A/C 001***4821 is credited with NPR ${amt}.00 for Freelance Payment #${i}. Ref: INC${i}. Avail Bal: NPR 85,000.00`,
          receivedAt: ts,
          source: 'SMS',
        });
      } else if (i % 3 === 0) {
        esewaEntries.push({ idx: i, ts, amt });
        messages.push({
          id: `esewa_${i}`,
          sender: 'eSewa',
          packageName: 'com.f1soft.esewa',
          body: `Your payment of NPR ${amt}.00 for Bhatbhateni Store #${i} was successful. Ref: ESW${i}. Balance: NPR 5,200.00`,
          receivedAt: ts,
          source: 'NOTIFICATION',
        });
      } else {
        messages.push({
          id: `bank_${i}`,
          sender: i % 2 === 0 ? 'NICASIA' : 'GlobalIME',
          body: `Your A/C 075***1122 is debited by NPR ${amt}.00 for Fonepay QR at Local Cafe #${i}. Ref: QR${i}. Avail Bal: NPR 32,000.00`,
          receivedAt: ts,
          source: 'SMS',
        });
      }
    }

    // 2. 200 cross-source duplicates (same eSewa tx arriving via SMS 15s after Push)
    for (let i = 0; i < 200; i++) {
      const target = esewaEntries[i];
      messages.push({
        id: `dup_sms_${i}`,
        sender: 'eSewa',
        body: `Your payment of NPR ${target.amt}.00 for Bhatbhateni Store #${target.idx} was successful. Ref: ESW${target.idx}. Balance: NPR 5,200.00`,
        receivedAt: target.ts + 15_000,
        source: 'SMS',
      });
    }

    // 3. 100 Bank Debit + eSewa Load pairs (200 messages -> 100 neutral TRANSFER entries)
    for (let i = 0; i < 100; i++) {
      const ts = baseTime + (1300 + i) * 60 * 60_000;
      const amt = 2000 + i * 50;
      messages.push({
        id: `xfer_bank_${i}`,
        sender: 'NabilBank',
        body: `Your A/C 001***4821 is debited by NPR ${amt}.00 for Load eSewa. Avail Bal: NPR 40,000.00`,
        receivedAt: ts,
        source: 'SMS',
      });
      messages.push({
        id: `xfer_wallet_${i}`,
        sender: 'eSewa',
        packageName: 'com.f1soft.esewa',
        body: `NPR ${amt}.00 has been loaded to your eSewa wallet from Nabil Bank. Balance: NPR 9,000.00`,
        receivedAt: ts + 90_000,
        source: 'NOTIFICATION',
      });
    }

    // 4. 300 OTP / MPIN messages (must achieve 100% exclusion)
    for (let i = 0; i < 300; i++) {
      messages.push({
        id: `otp_${i}`,
        sender: 'NICASIA',
        body: `Your OTP for login is ${100000 + i}. Valid for 5 minutes. Do not share.`,
        receivedAt: baseTime + i * 30_000,
        source: 'SMS',
      });
    }

    // 5. 100 generic Nepali cooperative alerts
    for (let i = 0; i < 100; i++) {
      const ts = baseTime + (1500 + i) * 60 * 60_000;
      messages.push({
        id: `coop_${i}`,
        sender: 'SajhaSahakari',
        body: `Dear Member, Your A/C 104***89 is debited by NPR ${410 + i}.00 at New Road Store #${i}. Avail Bal: NPR 14,500.00`,
        receivedAt: ts,
        source: 'SMS',
      });
    }

    expect(messages).toHaveLength(2000);

    const startMs = Date.now();
    const result = parseBatchMessages(messages);
    const elapsedMs = Date.now() - startMs;

    expect(result.otpIgnored).toBe(300);
    expect(result.duplicatesInBatch).toBe(200);
    expect(result.transfersPaired).toBe(100);
    // 1200 primary + 100 paired transfers + 100 cooperative = 1400
    expect(result.candidates).toHaveLength(1400);
    expect(elapsedMs).toBeLessThan(1500);
  });
});

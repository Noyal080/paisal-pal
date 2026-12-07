import { describe, expect, it } from 'vitest';
import { filterRawMessage } from '../otpFilter';
import { parseFinancialMessage } from '../pipeline';

const OTP_AND_SENSITIVE_MESSAGES = [
  'Your OTP for eSewa login is 482910. Valid for 5 mins.',
  '482910 is your OTP for Nabil Bank fund transfer. Do not share.',
  'Dear Customer, use verification code 992311 to complete your Khalti transaction.',
  'Your One Time Password is 773812 for connectIPS payment of NPR 5,000.',
  'OTP: 654321. Valid for 3 min. Never share with anyone.',
  'Your security code is 118290 for Himalayan Bank mobile banking.',
  'Your MPIN has been changed successfully. If not you, call NIC Asia immediately.',
  'Your TPIN has been reset for Global IME Smart.',
  'Password has been changed for your eSewa account.',
  'New device login detected on your Khalti wallet from Kathmandu.',
  'Login alert: Your Nabil nBank account was signed in.',
  'Your KYC has been verified successfully on IME Pay.',
  'Use 339911 as your eSewa code to verify your mobile number.',
  'Activation code 884422 for Sanima Sajilo eBanking.',
  'Enter OTP 552100 to authorize NPR 2,000 payment at Daraz.',
];

const PROMO_AND_FAILED_MESSAGES = [
  'Win up to Rs. 1,00,000 cashback! Pay electricity bill via eSewa this week.',
  'Flat 20% off on Foodmandu orders when paying with Khalti! Limited time offer.',
  'Get 10% cashback on NTC Topup via IME Pay. Hurry up!',
  'Pre-approved loan up to NPR 5,00,000 from NIC Asia Bank. Apply now for instant approval.',
  'Your transaction of NPR 3,000 at Bhatbhateni failed due to insufficient balance.',
  'Transaction declined for NPR 1,500 on your Nabil Debit Card.',
  'Payment reminder: Your WorldLink internet bill is due on 2083-08-25.',
  'Your monthly e-statement is ready for A/C ***4821.',
  'Happy Dashain and Tihar! Warm wishes from Global IME Bank family.',
  'Insufficient funds in your Khalti wallet to process Rs. 500.',
];

describe('OTP, Security & Promo Privacy Filter', () => {
  it.each(OTP_AND_SENSITIVE_MESSAGES)(
    'strictly drops sensitive OTP/auth alert: %s',
    (body) => {
      const res = filterRawMessage(body);
      expect(res.allowed).toBe(false);
      expect(res.reason).toBe('OTP_OR_SENSITIVE');

      const parsed = parseFinancialMessage({
        id: 'otp-test',
        sender: 'NabilBank',
        body,
        receivedAt: Date.now(),
        source: 'SMS',
      });
      expect(parsed.status).toBe('IGNORED');
      if (parsed.status === 'IGNORED') {
        expect(parsed.reason).toBe('OTP_OR_SENSITIVE');
      }
    }
  );

  it.each(PROMO_AND_FAILED_MESSAGES)(
    'ignores promotional, reminder, and failed tx alert: %s',
    (body) => {
      const res = filterRawMessage(body);
      expect(res.allowed).toBe(false);
      expect(res.reason).toBe('PROMO_OR_NON_TX');
    }
  );

  it('allows legitimate bank transactions that include a generic security footer', () => {
    const sms =
      'Dear Customer, Your A/C 001***4821 is debited by NPR 2,400.00 at Bhatbhateni. Avail Bal: NPR 18,600.00. Never share your OTP or PIN with anyone.';
    const res = filterRawMessage(sms);
    expect(res.allowed).toBe(true);

    const parsed = parseFinancialMessage({
      id: 'legit-footer',
      sender: 'NabilBank',
      body: sms,
      receivedAt: Date.now(),
      source: 'SMS',
    });
    expect(parsed.status).toBe('PARSED');
    if (parsed.status === 'PARSED') {
      expect(parsed.candidate.amountPaisa).toBe(240000);
      expect(parsed.candidate.availableBalancePaisa).toBe(1860000);
    }
  });
});

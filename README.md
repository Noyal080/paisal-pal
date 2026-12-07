# PaisaPal

A 100% offline, privacy-first personal finance app built for Nepal. Track expenditure, income (gain), bank/e-wallet balances, and monthly budgets across both **Bikram Sambat (BS)** and **Gregorian (AD)** calendars—with zero backend servers or cloud sync.

## Current Features

- **Offline Local Vault**: All accounts, transactions, budgets, and merchant rules stay strictly on-device in SQLite (`paisapal.db`).
- **Dual Calendar (BS & AD)**: Instant toggle between Bikram Sambat and Gregorian calendars, plus optional Nepali numerals (`रु`) and Devanagari month names.
- **Cashflow Dashboard & Ledger**: Monthly Gain vs. Expenditure summary, category breakdown, self-transfer exclusion, and filterable transaction ledger.
- **Accounts & Monthly Budgets**: Track Nepali banks, e-wallets (eSewa, Khalti, IME Pay, PrabhuPay, connectIPS), and cash wallets alongside category spending limits.
- **On-Device Bank SMS & E-Wallet Parsing**:
  - Local Android Kotlin modules for historical/live SMS reading (`READ_SMS` / `RECEIVE_SMS`) and e-wallet/bank push notification listening.
  - Strict OTP/MPIN/security-code filtering, cross-source deduplication (SMS + push), Bank ↔ e-Wallet self-transfer pairing, and a paste-to-test mode.
  - Review queue with trainable custom merchant categorization rules.
- **Appearance**: Light, Dark, and System theme support.

## Tech Stack

- **Framework**: Expo (`~58.1`), React Native (`0.88`), React (`19.3`), TypeScript
- **Navigation**: Expo Router (`src/app/`)
- **Database**: `expo-sqlite` (local SQLite)
- **State Management**: Zustand
- **Calendar & Dates**: `nepali-date-converter`
- **UI & Icons**: `lucide-react-native`, `react-native-svg`
- **Native Android Modules**: Local Expo Modules (`expo-dev-client`) in `modules/`
  - `modules/android-sms-reader` — SMS inbox scan & live receiver
  - `modules/android-notification-listener` — Whitelisted bank & e-wallet notification listener
- **Testing**: Vitest

## Project Structure

```text
├── src/
│   ├── app/              # Expo Router tabs & modals
│   ├── components/       # Shared UI components & PaisaPalLogo
│   ├── db/               # SQLite schema, presets, and repository
│   ├── features/         # BS/AD calendar, NPR finance math, SMS/wallet parser
│   ├── hooks/            # Theme hook
│   ├── store/            # Zustand store
│   └── theme/            # Light & dark design tokens
├── modules/              # Local Kotlin Android Expo modules
├── assets/               # App icons & splash screen
└── app.json              # Expo config (com.paisapal.finance)
```

## Getting Started

```bash
npm install
npm start
```

### Scripts

| Command | Description |
| --- | --- |
| `npm start` | Start Expo dev server |
| `npm run android` | Launch on Android |
| `npm run ios` | Launch on iOS |
| `npm run web` | Launch on Web |
| `npm run typecheck` | Run TypeScript type check (`tsc --noEmit`) |
| `npm test` | Run Vitest unit tests |

> **Note:** Native Android SMS reading and Notification Listening require an Android development build (`npx expo run:android` or EAS dev build). In Expo Go, you can still use manual entry, sample Nepali demo data, and the **Paste & Test SMS** tab.

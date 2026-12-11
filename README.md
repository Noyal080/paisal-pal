# PaisaPal

A 100% offline, privacy-first personal finance app built for Nepal. Track expenditure, income (gain), bank/e-wallet balances, and monthly budgets across both **Bikram Sambat (BS)** and **Gregorian (AD)** calendars—with zero backend servers or cloud sync.

## Features

- **Offline Local Vault**: All accounts, transactions, budgets, and merchant rules stay strictly on-device in SQLite (`paisapal.db`).
- **Dual Calendar (BS & AD)**: Instant toggle between Bikram Sambat and Gregorian calendars, plus optional Nepali numerals (`रु`) and Devanagari month names.
- **Analytics & Visual Charts**: Monthly Gain vs. Expenditure hero summary, 6-month trend bar chart, category donut breakdown, payment channel comparison (Banks vs. E-Wallets vs. Cash), top merchants, and self-transfer exclusion.
- **Ledger, Vaults & Monthly Budgets**: Searchable/filterable transaction ledger with inline editing, Nepali bank/e-wallet/cash account management, and AD/BS-aligned category budgets with 80%/100% threshold alerts.
- **On-Device Bank SMS & E-Wallet Parsing**:
  - Local Android Kotlin modules for historical/live SMS reading (`READ_SMS` / `RECEIVE_SMS`) and whitelisted e-wallet/bank push notification listening (eSewa, Khalti, IME Pay, PrabhuPay, connectIPS, and Tier-1 Nepali banks).
  - Strict OTP/MPIN/security-code filtering, O(N) cross-source deduplication & Bank ↔ e-Wallet self-transfer pairing, chunked large-inbox scanning (1,000–5,000+ SMS), and a **Test & Train Rule** utility for unrecognized banks & Nepali cooperatives.
  - Review queue with trainable custom merchant categorization rules.
- **Vault Security (Biometric & PIN Lock)**: Salted PBKDF2-HMAC-SHA256 4–6 digit PIN stored in Android Keystore / iOS Keychain (`expo-secure-store`), Fingerprint / Face ID unlock (`expo-local-authentication`), configurable auto-lock timeout, and 5-attempt cooldown.
- **Offline CSV Export & Encrypted Backup/Restore**:
  - Export active-month or all-time transactions to RFC 4180 CSV with both **AD** and **BS** date columns.
  - Create and atomically restore passphrase-encrypted local `.paisapal.json` vault backups (`PBKDF2-HMAC-SHA256` + `ChaCha20` + `HMAC-SHA256`).
- **Appearance**: Light, Dark, and System theme support.

## Tech Stack

- **Framework**: Expo (`~58.1`), React Native (`0.88`), React (`19.3`), TypeScript
- **Navigation**: Expo Router (`src/app/`)
- **Database**: `expo-sqlite` (local SQLite with indexed schema migrations)
- **State Management**: Zustand
- **Calendar & Dates**: `nepali-date-converter`
- **Security & Portability**: `expo-local-authentication`, `expo-secure-store`, `expo-crypto`, `expo-file-system`, `expo-sharing`, `expo-document-picker`
- **UI & Charts**: `lucide-react-native`, `react-native-svg`
- **Native Android Modules**: Local Kotlin Expo Modules (`expo-dev-client`) in `modules/`
  - `modules/android-sms-reader` — Paginated SMS inbox scan & live receiver
  - `modules/android-notification-listener` — Package-whitelisted bank & e-wallet notification listener
- **Testing & Linting**: Vitest, ESLint (`eslint-config-expo`)

## Project Structure

```text
├── src/
│   ├── app/              # Expo Router tabs & modals
│   ├── components/       # Shared UI components, SVG charts, AppLockGate & PaisaPalLogo
│   ├── db/               # SQLite schema migrations, presets, and repository
│   ├── features/
│   │   ├── backup/       # Dual-calendar CSV export & encrypted backup/restore
│   │   ├── calendar/     # Offline AD <-> BS converter & month bounds
│   │   ├── finance/      # NPR paisa math & cashflow analytics
│   │   ├── parser/       # Nepali bank/wallet parser, deduplicator & ingestion
│   │   └── security/     # Pure-TS crypto (SHA-256/PBKDF2/ChaCha20), PIN & biometrics
│   ├── hooks/            # Theme hook
│   ├── store/            # Zustand store
│   └── theme/            # Light & dark design tokens
├── modules/              # Local Kotlin Android Expo modules
├── docs/                 # Play Store permission & privacy audit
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
| `npm run lint` | Run ESLint (`expo lint`) |
| `npm test` | Run Vitest unit & performance tests |
| `npm run build:apk` | Build standalone installable Android `.apk` via EAS Cloud |
| `npm run build:dev-apk` | Build Android development client `.apk` via EAS Cloud |
| `npm run build:aab` | Build Google Play `.aab` via EAS Cloud |

> **Note:** Native Android SMS reading and Notification Listening require an Android development build (`npx expo run:android` or EAS dev build). See [docs/PLAY_STORE_PERMISSION_AUDIT.md](docs/PLAY_STORE_PERMISSION_AUDIT.md) for Android permission and Play Store release guidelines.

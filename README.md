<p align="center">
  <img src="assets/splash-icon.png" alt="PaisaPal Logo" width="88" style="border-radius: 20px;" />
</p>

<h1 align="center">PaisaPal</h1>

<p align="center">
  <strong>Track Every Rupee. Own Your Privacy.</strong><br/>
  A complete, production-ready, <strong>100% offline-first</strong> Expo / React Native personal finance application built for Nepal — supporting both <strong>Bikram Sambat (BS)</strong> and <strong>Gregorian (AD)</strong> calendars, Nepali bank &amp; e-wallet alert parsing, visual analytics, biometric vault lock, and encrypted local backups with zero login, zero cloud servers, and zero telemetry.
</p>

<p align="center">
  <a href="https://noyal080.github.io/paisal-pal/privacy-policy.html">Privacy Policy</a> &bull;
  <a href="docs/PLAY_STORE_PERMISSION_AUDIT.md">Play Store Audit</a> &bull;
  <a href="https://github.com/Noyal080/paisal-pal/releases">Releases</a>
</p>

---

## App Output Showcase

<p align="center">
  <img src="docs/screenshots/app_showcase.png" alt="PaisaPal Mobile App Output Showcase" width="100%" />
</p>

### Screen-by-Screen Overview

| # | Page | What's Inside |
| :-: | :--- | :--- |
| **1** | **Overview Dashboard** | Instant `BS \| AD` calendar switcher, active month stepper (`Mangsir 2083 BS` / Gregorian), Net Cashflow hero summary (`Total Gain`, `Expenditure`, savings rate %, and excluded self-transfers), 4 quick-action buttons (`Expense`, `Gain`, `Transfer`, `SMS Sync`), horizontal Accounts & Wallets strip, pull-to-refresh auto-sync, and recent activity feed. |
| **2** | **Cashflow Analytics & Charts** | Interactive 6-month Gain vs. Expenditure trend bars aligned to BS or AD months, Category Expenditure Donut chart with percentage breakdown, Payment Channel comparison (`Banks` vs. `E-Wallets` vs. `Cash`), and Top Merchants ranking with one-tap ledger filtering. |
| **3** | **Searchable Transaction Ledger** | Full chronological ledger grouped by dual `BS • AD` dates, instant search across merchants/categories/notes/accounts, multi-filter pills (`All`, `Expenditure`, `Gain`, `Transfers`, account & source filters), period totals bar, and inline transaction editing. |
| **4** | **Vaults & Monthly Budgets** | Unified account manager for Nepali commercial banks, e-wallets (`eSewa`, `Khalti`, `IME Pay`, `PrabhuPay`, `connectIPS`), and `Cash Wallet`, paired with AD/BS-aligned monthly category budgets featuring color-coded progress bars and `80%` / `100%` spending threshold alerts. |
| **5** | **SMS & E-Wallet Sync + Rule Trainer** | Upfront permission consent wizard (`READ_SMS` / `RECEIVE_SMS` & Notification Access), paginated chunked historical inbox scanner (optimized for 1,000–5,000+ SMS), live background alert ingestion, strict OTP/MPIN privacy gate, and a **Test & Train Rule** utility for unlisted Nepali banks & cooperatives. |
| **6** | **Security, Export & Encrypted Backup** | Full Light & Dark Mode settings, 4–6 digit salted PBKDF2 PIN + Fingerprint/Face Unlock vault gate (`expo-secure-store` + `expo-local-authentication`) with 5-attempt lockout cooldown, dual `AD + BS` RFC 4180 CSV spreadsheet export, and atomic `ChaCha20 + HMAC-SHA256` encrypted local backup & restore. |

<details>
<summary><strong>View Individual Screen Outputs</strong></summary>
<br/>

| 1. Overview Dashboard | 2. Cashflow Analytics | 3. Searchable Ledger |
| :---: | :---: | :---: |
| <img src="docs/screenshots/01_dashboard.png" alt="Overview Dashboard" width="240" /> | <img src="docs/screenshots/02_analytics.png" alt="Cashflow Analytics" width="240" /> | <img src="docs/screenshots/03_ledger.png" alt="Searchable Ledger" width="240" /> |

| 4. Vaults & Monthly Budgets | 5. SMS Sync & Rule Trainer | 6. Security & Encrypted Backup |
| :---: | :---: | :---: |
| <img src="docs/screenshots/04_vaults_budgets.png" alt="Vaults and Budgets" width="240" /> | <img src="docs/screenshots/05_sms_sync.png" alt="SMS Sync and Rule Trainer" width="240" /> | <img src="docs/screenshots/06_security_backup.png" alt="Security and Encrypted Backup" width="240" /> |

</details>

---

## Highlights

- **100% Offline-First Architecture**: Powered by local SQLite (`expo-sqlite` with versioned indexed schema migrations in `paisapal.db`) and Zustand — all dashboards, charts, calendars, parsing, budgets, exports, and encrypted backups work completely in Airplane Mode with zero servers or accounts.
- **Native Dual Calendar (Bikram Sambat & Gregorian)**: Deterministic offline `AD ↔ BS` conversion (`2000–2090 BS`, Nepal Standard Time `UTC+05:45`), exact BS month boundaries, optional Nepali numerals (`रु १,२५,०००`) & Devanagari month names, and dual date columns in CSV reports.
- **On-Device Nepali Bank & E-Wallet Parsing Engine**: Local Kotlin Expo Modules (`modules/android-sms-reader` and `modules/android-notification-listener`) supporting Tier-1 Nepali banks (`Nabil`, `NIC Asia`, `Global IME`, `HBL`, `NIMB`, `Siddhartha`, `Sanima`, `Everest`, `Prabhu`, `RBB`, etc.), e-wallets (`eSewa`, `Khalti`, `IME Pay`, `PrabhuPay`, `connectIPS`, `Fonepay`), and a generic fallback for cooperatives — with 100% OTP/MPIN exclusion, `O(N)` cross-source deduplication, Bank ↔ Wallet self-transfer pairing, and ATM-to-Cash transfer support.
- **Exact Integer Paisa Accounting & Visual Insights**: Stores all amounts as exact integer paisa (`100 paisa = NPR 1`) to eliminate floating-point drift, excludes self-transfers from Gain/Expenditure totals, and renders pure SVG 6-month trend bars, category donut charts, channel comparisons, and top merchants.
- **Review Queue & Custom Merchant Rules**: Uncertain or cooperative parses route to a Review Queue where users can categorize in one tap or train reusable `"Always categorize merchant X as Y"` rules directly from live or pasted SMS alerts.
- **Vault Security & Offline Data Portability**: Salted `PBKDF2-HMAC-SHA256` PIN lock stored in hardware keystore (`expo-secure-store`) with Fingerprint/Face ID unlock (`expo-local-authentication`), configurable auto-lock timeout, RFC 4180 CSV export (UTF-8 BOM + AD & BS dates), and passphrase-encrypted `.paisapal.json` backups (`PBKDF2-HMAC-SHA256` + `ChaCha20` + `HMAC-SHA256`).
- **Verified Engineering Quality**: Strict TypeScript (`tsc --noEmit`), Expo ESLint, and **120 automated Vitest unit & performance tests** covering FIPS/RFC crypto vectors, AD/BS calendar round-trips, 100% OTP filtering, Nepali SMS corpus parsing, deduplication/self-transfer pairing, CSV/backup validation, and a 2,000-message inbox benchmark.

## Running & Testing

```powershell
# Install dependencies
npm install

# Run TypeScript typecheck & Expo ESLint
npm run typecheck
npm run lint

# Run all 120 unit & performance tests (crypto, BS/AD calendar, parser corpus, backups)
npm test

# Start the Expo development server
npm start

# Build an installable standalone Android APK or Google Play AAB via EAS Cloud
npm run build:apk
npm run build:aab
```

# PaisaPal — Google Play Store Permission & Privacy Audit

**Package ID:** `com.paisapal.finance`  
**Architecture:** 100% Offline, On-Device Only (Zero Backend Servers, Zero Telemetry, Zero Analytics SDKs)

---

## 1. Complete Android Permission Inventory

| Permission | Declared By | Required? | Purpose & Local Handling |
| --- | --- | --- | --- |
| `android.permission.READ_SMS` | `modules/android-sms-reader` | Optional (user opt-in) | Historical Nepali bank SMS scan (`ContentResolver` over SMS inbox). Strictly local; never leaves device. |
| `android.permission.RECEIVE_SMS` | `modules/android-sms-reader` | Optional (user opt-in) | Live bank SMS capture via `BroadcastReceiver`. Drops OTP/MPIN/promo messages immediately in memory. |
| `android.permission.BIND_NOTIFICATION_LISTENER_SERVICE` | `modules/android-notification-listener` | Optional (user opt-in) | Captures real-time e-wallet & bank push alerts (eSewa, Khalti, IME Pay, PrabhuPay, connectIPS, Nepali banks) via package allowlist. Native Kotlin OTP gate drops OTP notifications before buffering. |
| `android.permission.USE_BIOMETRIC` / `USE_FINGERPRINT` | `expo-local-authentication` | Optional (user opt-in) | Local Fingerprint / Face Unlock for the PaisaPal Vault App Lock screen. |

### Explicitly Absent Permissions (Least Privilege Verified)
- **No** `READ_CONTACTS` / `WRITE_CONTACTS`
- **No** `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION`
- **No** `CAMERA` / `RECORD_AUDIO`
- **No** `READ_EXTERNAL_STORAGE` / `WRITE_EXTERNAL_STORAGE` (uses Android Scoped Storage via `expo-document-picker` + `FileProvider` in `expo-sharing`)
- **No** third-party ad, crash-reporting, or analytics SDKs

---

## 2. Google Play Restricted Permission Policy (`READ_SMS` / `RECEIVE_SMS`)

Google Play restricts `READ_SMS` and `RECEIVE_SMS` to default SMS handlers and narrow exceptions (personal finance trackers are commonly rejected in Play Production review if `READ_SMS` is included in the manifest).

### Recommended Distribution Strategy
1. **Direct APK / Sidoad / Internal Testing Builds (Full Channel Mode)**  
   Includes both `modules/android-sms-reader` (historical + live SMS) and `modules/android-notification-listener` (live e-wallet & bank push alerts). Works immediately on physical Android phones.
2. **Google Play Store Production Build (Play-Compliant Mode)**  
   If Google Play rejects `READ_SMS` / `RECEIVE_SMS`:
   - Remove `modules/android-sms-reader` (or strip `READ_SMS` / `RECEIVE_SMS` in a Play build flavor).
   - Keep `modules/android-notification-listener` (captures real-time push alerts from eSewa, Khalti, IME Pay, PrabhuPay, connectIPS, and mobile banking apps — plus SMS app notifications if the user opts in), Manual Entry, and the **Paste SMS to Test & Train Rule** utility.
   - Because `AndroidSmsReader.isAvailable()` degrades gracefully, the entire app continues functioning with zero crashes.

---

## 3. Prominent Disclosure & Consent Compliance

Google Play requires a **prominent in-app disclosure** before requesting sensitive runtime permissions or directing users to Android Notification Access settings:
- Implemented in `src/app/modals/import-messages.tsx` (`Permission Disclosure (100% Local Processing)` card visible directly above permission buttons).
- Clearly states:
  1. What data is read (Nepali bank SMS and whitelisted e-wallet notifications).
  2. Why it is read (local calculation of Expenditure, Gain, and account balances).
  3. Privacy guarantees (OTPs/MPINs dropped immediately, 100% on-device, zero uploads, completely optional).

---

## 4. Google Play Data Safety Form Reference

Because PaisaPal transmits **zero bytes** off the device (excluding dev-client Metro traffic during local development):
- **Does your app collect or share any of the required user data types?** → **No**
- **Is all user data processed strictly on-device?** → **Yes**
- **Are local backups encrypted?** → **Yes** (`PBKDF2-HMAC-SHA256` + `ChaCha20` + `HMAC-SHA256` Encrypt-then-MAC)
- **Are app lock credentials stored securely?** → **Yes** (Salted `PBKDF2-HMAC-SHA256` PIN hash stored in Android Keystore via `expo-secure-store`, with 5-attempt lockout cooldown).

---

## 5. Sideloaded `.apk` Security Warning & Android 13+ Restricted Settings

When installing an EAS `preview` `.apk` directly (outside Google Play), Android often displays two OS-level security gates **because the APK declares `READ_SMS`, `RECEIVE_SMS`, and `NotificationListenerService` without being signed/distributed through Google Play**:

1. **During APK Install ("Unsafe app blocked" / "Blocked by Play Protect")**
   - This is Google Play Protect flagging an unknown sideloaded APK that requests SMS/Notification permissions — not a build or code defect.
   - **To install for personal testing:** Tap **More details** → **Install anyway**.
   - **To eliminate this warning for testers:** Distribute an `.aab` (`npm run build:aab`) via **Google Play Console → Internal Testing** track so Google Play signs and trusts the build.
2. **When Enabling SMS or Notification Access on Android 13/14/15+ ("Restricted setting")**
   - Android grays out Notification Access (and on Android 15+, SMS permission) for sideloaded APKs with *"For your security, this setting is currently unavailable"*.
   - **How to allow it:** Open **Android Settings → Apps → PaisaPal → tap the 3-dot menu (`⋮`) in the top-right → "Allow restricted settings"** → unlock with PIN/fingerprint → return to PaisaPal and grant SMS / Notification Access.

---

## 6. Pre-Release Physical Device Verification Checklist

- [ ] Test Airplane Mode end-to-end (Dashboard, AD/BS toggle, Ledger, Vaults/Budgets, CSV export, Encrypted Backup/Restore, PIN/Biometric Lock).
- [ ] Verify SMS permission grant, denial, and revocation recovery without crashes.
- [ ] Verify Notification Listener enable/disable toggle in Android Settings (`PaisaPal Financial Alerts`).
- [ ] Confirm OTP alerts from Nepali banks & wallets are 100% excluded in both Kotlin `PaisaPalNotificationListenerService` and TypeScript `otpFilter`.
- [ ] Verify exported `.csv` opens cleanly with Nepali UTF-8 characters (BOM) in Excel / Google Sheets and includes both `Date (AD)` and `Date (BS)` columns.
- [ ] Verify encrypted `.paisapal.json` backup rejects wrong passphrases and restores atomically onto a clean install.

import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { getPreference, setPreference } from '@/db/repository';
import {
  hashPin,
  verifyPin,
  type StoredPinCredentials,
} from './pinAuth';

const PIN_STORE_KEY = 'paisapal_pin_credentials_v1';
const WEB_FALLBACK_PREF_KEY = 'security_pin_web_fallback_v1';

export type LockTimeoutSeconds = 0 | 60 | 300;

export interface BiometricCapability {
  hasHardware: boolean;
  isEnrolled: boolean;
  label: string;
}

export interface LockSettingsSnapshot {
  enabled: boolean;
  biometricEnabled: boolean;
  timeoutSec: LockTimeoutSeconds;
  pinLength: number;
}

function getNativeRandomBytes(length: number): Uint8Array {
  return Crypto.getRandomBytes(length);
}

async function readStoredPinRaw(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return getPreference(WEB_FALLBACK_PREF_KEY);
  }
  try {
    const available = await SecureStore.isAvailableAsync();
    if (!available) {
      return getPreference(WEB_FALLBACK_PREF_KEY);
    }
    return await SecureStore.getItemAsync(PIN_STORE_KEY);
  } catch {
    return getPreference(WEB_FALLBACK_PREF_KEY);
  }
}

async function writeStoredPinRaw(payload: string): Promise<void> {
  if (Platform.OS === 'web') {
    setPreference(WEB_FALLBACK_PREF_KEY, payload);
    return;
  }
  try {
    const available = await SecureStore.isAvailableAsync();
    if (available) {
      await SecureStore.setItemAsync(PIN_STORE_KEY, payload, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
      return;
    }
  } catch {
    // Fallback to local SQLite preference if device keystore is unavailable
  }
  setPreference(WEB_FALLBACK_PREF_KEY, payload);
}

async function deleteStoredPinRaw(): Promise<void> {
  if (Platform.OS !== 'web') {
    try {
      const available = await SecureStore.isAvailableAsync();
      if (available) {
        await SecureStore.deleteItemAsync(PIN_STORE_KEY);
      }
    } catch {
      // Ignore missing key errors
    }
  }
  setPreference(WEB_FALLBACK_PREF_KEY, '');
}

export async function getStoredPinCredentials(): Promise<StoredPinCredentials | null> {
  const raw = await readStoredPinRaw();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredPinCredentials>;
    if (
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string' &&
      typeof parsed.iterations === 'number'
    ) {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        iterations: parsed.iterations,
        length: typeof parsed.length === 'number' ? parsed.length : 4,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function readLockPreferencesSync(): LockSettingsSnapshot {
  const enabled = getPreference('app_lock_enabled') === '1';
  const biometricEnabled = getPreference('biometric_enabled') === '1';
  const rawTimeout = Number(getPreference('lock_timeout_sec') ?? '0');
  const timeoutSec: LockTimeoutSeconds =
    rawTimeout === 60 || rawTimeout === 300 ? rawTimeout : 0;
  const rawLen = Number(getPreference('app_lock_pin_len') ?? '4');
  const pinLength = rawLen >= 4 && rawLen <= 6 ? rawLen : 4;

  return { enabled, biometricEnabled, timeoutSec, pinLength };
}

export async function enableAppPinAsync(
  pin: string,
  options: { biometricEnabled?: boolean; timeoutSec?: LockTimeoutSeconds } = {}
): Promise<LockSettingsSnapshot> {
  const creds = hashPin(pin, { getRandomBytes: getNativeRandomBytes });
  await writeStoredPinRaw(JSON.stringify(creds));

  const current = readLockPreferencesSync();
  const nextBiometric = options.biometricEnabled ?? current.biometricEnabled;
  const nextTimeout = options.timeoutSec ?? current.timeoutSec;

  setPreference('app_lock_enabled', '1');
  setPreference('biometric_enabled', nextBiometric ? '1' : '0');
  setPreference('lock_timeout_sec', String(nextTimeout));
  setPreference('app_lock_pin_len', String(creds.length));

  return {
    enabled: true,
    biometricEnabled: nextBiometric,
    timeoutSec: nextTimeout,
    pinLength: creds.length,
  };
}

export async function disableAppLockAsync(): Promise<LockSettingsSnapshot> {
  await deleteStoredPinRaw();
  setPreference('app_lock_enabled', '0');
  setPreference('biometric_enabled', '0');
  return {
    enabled: false,
    biometricEnabled: false,
    timeoutSec: readLockPreferencesSync().timeoutSec,
    pinLength: 4,
  };
}

export function updateLockOptionsSync(updates: {
  biometricEnabled?: boolean;
  timeoutSec?: LockTimeoutSeconds;
}): LockSettingsSnapshot {
  if (updates.biometricEnabled !== undefined) {
    setPreference('biometric_enabled', updates.biometricEnabled ? '1' : '0');
  }
  if (updates.timeoutSec !== undefined) {
    setPreference('lock_timeout_sec', String(updates.timeoutSec));
  }
  return readLockPreferencesSync();
}

export async function verifyAppPinAsync(pin: string): Promise<boolean> {
  const stored = await getStoredPinCredentials();
  if (!stored) return false;
  return verifyPin(pin, stored);
}

export async function getBiometricCapabilityAsync(): Promise<BiometricCapability> {
  if (Platform.OS === 'web') {
    return { hasHardware: false, isEnrolled: false, label: 'Biometrics' };
  }
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = hasHardware
      ? await LocalAuthentication.isEnrolledAsync()
      : false;
    const types = hasHardware
      ? await LocalAuthentication.supportedAuthenticationTypesAsync()
      : [];

    let label = 'Biometrics';
    if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
      label = Platform.OS === 'ios' ? 'Face ID' : 'Face Unlock';
    } else if (
      types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)
    ) {
      label = Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint';
    }

    return { hasHardware, isEnrolled, label };
  } catch {
    return { hasHardware: false, isEnrolled: false, label: 'Biometrics' };
  }
}

export async function authenticateBiometricAsync(
  promptMessage = 'Unlock PaisaPal Vault'
): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Use PIN',
      fallbackLabel: 'Use PIN',
      disableDeviceFallback: true,
    });
    return result.success;
  } catch {
    return false;
  }
}

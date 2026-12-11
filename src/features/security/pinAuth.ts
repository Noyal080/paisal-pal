import {
  base64ToBytes,
  bytesToBase64,
  constantTimeEqual,
  defaultRandomBytes,
  pbkdf2Sha256,
  utf8ToBytes,
  type RandomBytesProvider,
} from './crypto';

export const PIN_MIN_LENGTH = 4;
export const PIN_MAX_LENGTH = 6;
export const PIN_KDF_ITERATIONS = 10_000;
export const MAX_FAILED_PIN_ATTEMPTS = 5;
export const PIN_COOLDOWN_MS = 30_000;

export interface StoredPinCredentials {
  salt: string;
  hash: string;
  iterations: number;
  length: number;
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

/**
 * Derives a salted PBKDF2-HMAC-SHA256 hash for a 4-6 digit app lock PIN.
 */
export function hashPin(
  pin: string,
  options: {
    getRandomBytes?: RandomBytesProvider;
    iterations?: number;
  } = {}
): StoredPinCredentials {
  if (!isValidPinFormat(pin)) {
    throw new Error('PIN must be 4 to 6 numeric digits.');
  }

  const randomBytes = options.getRandomBytes ?? defaultRandomBytes;
  const iterations = options.iterations ?? PIN_KDF_ITERATIONS;
  const salt = randomBytes(16);
  const digest = pbkdf2Sha256(utf8ToBytes(pin), salt, iterations, 32);

  return {
    salt: bytesToBase64(salt),
    hash: bytesToBase64(digest),
    iterations,
    length: pin.length,
  };
}

/**
 * Constant-time PIN verification against stored salted PBKDF2 credentials.
 */
export function verifyPin(pin: string, stored: StoredPinCredentials): boolean {
  if (!isValidPinFormat(pin)) return false;
  if (!stored || !stored.salt || !stored.hash) return false;
  try {
    const salt = base64ToBytes(stored.salt);
    const expected = base64ToBytes(stored.hash);
    const derived = pbkdf2Sha256(
      utf8ToBytes(pin),
      salt,
      stored.iterations || PIN_KDF_ITERATIONS,
      expected.length
    );
    return constantTimeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function computeLockCooldownRemainingMs(
  failedAttempts: number,
  lockedUntilMs: number | null,
  nowMs: number = Date.now()
): number {
  if (failedAttempts < MAX_FAILED_PIN_ATTEMPTS || lockedUntilMs === null) {
    return 0;
  }
  return Math.max(0, lockedUntilMs - nowMs);
}

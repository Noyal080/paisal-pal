import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Delete, Fingerprint, Lock, ShieldCheck } from 'lucide-react-native';
import { PaisaPalLogo } from '@/components/PaisaPalLogo';
import {
  authenticateBiometricAsync,
  getBiometricCapabilityAsync,
  verifyAppPinAsync,
  type BiometricCapability,
} from '@/features/security/appLockService';
import {
  computeLockCooldownRemainingMs,
  MAX_FAILED_PIN_ATTEMPTS,
  PIN_COOLDOWN_MS,
} from '@/features/security/pinAuth';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING } from '@/theme/theme';

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
] as const;

export function AppLockGate() {
  const { colors } = usePaisaPalTheme();
  const appLockEnabled = usePaisaPalStore((s) => s.appLockEnabled);
  const biometricEnabled = usePaisaPalStore((s) => s.biometricEnabled);
  const lockTimeoutSec = usePaisaPalStore((s) => s.lockTimeoutSec);
  const pinLength = usePaisaPalStore((s) => s.pinLength);
  const isLocked = usePaisaPalStore((s) => s.isLocked);
  const lockApp = usePaisaPalStore((s) => s.lockApp);
  const unlockApp = usePaisaPalStore((s) => s.unlockApp);

  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntilMs, setLockedUntilMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [checking, setChecking] = useState(false);
  const [bioCap, setBioCap] = useState<BiometricCapability>({
    hasHardware: false,
    isEnrolled: false,
    label: 'Biometrics',
  });

  const backgroundedAtRef = useRef<number | null>(null);
  const biometricPromptedRef = useRef(false);

  // Track app backgrounding to re-lock after configured timeout
  useEffect(() => {
    if (!appLockEnabled) return;

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        if (backgroundedAtRef.current === null) {
          backgroundedAtRef.current = Date.now();
        }
      } else if (nextState === 'active') {
        if (backgroundedAtRef.current !== null) {
          const elapsedSec = (Date.now() - backgroundedAtRef.current) / 1000;
          backgroundedAtRef.current = null;
          if (elapsedSec >= lockTimeoutSec) {
            biometricPromptedRef.current = false;
            setPin('');
            setErrorMsg(null);
            lockApp();
          }
        }
      }
    });

    return () => sub.remove();
  }, [appLockEnabled, lockTimeoutSec, lockApp]);

  // Check biometric capability when lock gate appears
  useEffect(() => {
    if (!isLocked) {
      biometricPromptedRef.current = false;
      return;
    }

    let cancelled = false;
    void (async () => {
      const cap = await getBiometricCapabilityAsync();
      if (!cancelled) {
        setBioCap(cap);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isLocked]);

  // Cooldown countdown ticker driven only inside setInterval callback
  useEffect(() => {
    if (lockedUntilMs === null) return;

    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= lockedUntilMs) {
        setLockedUntilMs(null);
        setFailedAttempts(0);
        setErrorMsg(null);
      }
    }, 500);

    return () => clearInterval(timer);
  }, [lockedUntilMs]);

  const cooldownRemainingMs = computeLockCooldownRemainingMs(
    failedAttempts,
    lockedUntilMs,
    nowMs
  );
  const cooldownSec = Math.ceil(cooldownRemainingMs / 1000);

  const handleBiometricUnlock = useCallback(async () => {
    if (!biometricEnabled || !bioCap.hasHardware || !bioCap.isEnrolled) return;
    const ok = await authenticateBiometricAsync('Unlock PaisaPal Vault');
    if (ok) {
      setPin('');
      setErrorMsg(null);
      setFailedAttempts(0);
      setLockedUntilMs(null);
      unlockApp();
    }
  }, [biometricEnabled, bioCap.hasHardware, bioCap.isEnrolled, unlockApp]);

  // Auto-trigger biometric prompt once when lock screen appears
  useEffect(() => {
    if (
      isLocked &&
      biometricEnabled &&
      bioCap.hasHardware &&
      bioCap.isEnrolled &&
      !biometricPromptedRef.current
    ) {
      biometricPromptedRef.current = true;
      void handleBiometricUnlock();
    }
  }, [
    isLocked,
    biometricEnabled,
    bioCap.hasHardware,
    bioCap.isEnrolled,
    handleBiometricUnlock,
  ]);

  const verifyEnteredPin = useCallback(
    async (candidate: string) => {
      setChecking(true);
      try {
        const valid = await verifyAppPinAsync(candidate);
        if (valid) {
          setPin('');
          setErrorMsg(null);
          setFailedAttempts(0);
          setLockedUntilMs(null);
          unlockApp();
        } else {
          const nextFailed = failedAttempts + 1;
          setFailedAttempts(nextFailed);
          setPin('');
          if (nextFailed >= MAX_FAILED_PIN_ATTEMPTS) {
            const now = Date.now();
            setNowMs(now);
            setLockedUntilMs(now + PIN_COOLDOWN_MS);
            setErrorMsg('Too many wrong attempts. Try again in 30 seconds.');
          } else {
            const left = MAX_FAILED_PIN_ATTEMPTS - nextFailed;
            setErrorMsg(
              `Incorrect PIN (${left} ${left === 1 ? 'attempt' : 'attempts'} left)`
            );
          }
        }
      } finally {
        setChecking(false);
      }
    },
    [failedAttempts, unlockApp]
  );

  const handleDigit = (digit: string) => {
    if (checking || cooldownSec > 0) return;
    setErrorMsg(null);
    const next = `${pin}${digit}`;
    if (next.length > pinLength) return;
    setPin(next);
    if (next.length === pinLength) {
      void verifyEnteredPin(next);
    }
  };

  const handleBackspace = () => {
    if (checking || cooldownSec > 0) return;
    setPin((prev) => prev.slice(0, -1));
  };

  if (!appLockEnabled || !isLocked) {
    return null;
  }

  const canUseBiometric =
    biometricEnabled && bioCap.hasHardware && bioCap.isEnrolled;

  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.overlay,
        { backgroundColor: colors.heroBg },
      ]}
    >
      <SafeAreaView style={styles.safe}>
        <View style={styles.topSection}>
          <PaisaPalLogo size={58} />
          <Text style={styles.brandTitle}>PaisaPal Vault Locked</Text>
          <View style={styles.subRow}>
            <ShieldCheck size={14} color="#34D399" />
            <Text style={styles.subText}>
              Enter your {pinLength}-digit PIN to unlock
            </Text>
          </View>

          {/* PIN Dots */}
          <View style={styles.dotsRow}>
            {Array.from({ length: pinLength }).map((_, idx) => {
              const filled = idx < pin.length;
              return (
                <View
                  key={idx}
                  style={[
                    styles.dot,
                    filled ? styles.dotFilled : styles.dotEmpty,
                    errorMsg ? styles.dotError : null,
                  ]}
                />
              );
            })}
          </View>

          {cooldownSec > 0 ? (
            <View style={styles.errorBanner}>
              <Lock size={14} color="#FDE68A" />
              <Text style={styles.cooldownText}>
                Locked for {cooldownSec}s due to repeated wrong PINs
              </Text>
            </View>
          ) : errorMsg ? (
            <Text style={styles.errorText}>{errorMsg}</Text>
          ) : (
            <Text style={styles.hintText}>
              {checking ? 'Verifying...' : '100% offline • Stored in device keystore'}
            </Text>
          )}
        </View>

        {/* Numeric Keypad */}
        <View style={styles.keypad}>
          {KEYPAD_ROWS.map((row, rowIdx) => (
            <View key={rowIdx} style={styles.keyRow}>
              {row.map((digit) => (
                <Pressable
                  key={digit}
                  onPress={() => handleDigit(digit)}
                  disabled={checking || cooldownSec > 0}
                  style={({ pressed }) => [
                    styles.keyBtn,
                    pressed && styles.keyBtnPressed,
                    cooldownSec > 0 && styles.keyDisabled,
                  ]}
                >
                  <Text style={styles.keyText}>{digit}</Text>
                </Pressable>
              ))}
            </View>
          ))}

          <View style={styles.keyRow}>
            {canUseBiometric ? (
              <Pressable
                onPress={() => void handleBiometricUnlock()}
                style={({ pressed }) => [
                  styles.keyBtn,
                  styles.keyActionBtn,
                  pressed && styles.keyBtnPressed,
                ]}
                accessibilityLabel={`Unlock with ${bioCap.label}`}
              >
                <Fingerprint size={26} color="#FDE68A" />
              </Pressable>
            ) : (
              <View style={styles.keyPlaceholder} />
            )}

            <Pressable
              onPress={() => handleDigit('0')}
              disabled={checking || cooldownSec > 0}
              style={({ pressed }) => [
                styles.keyBtn,
                pressed && styles.keyBtnPressed,
                cooldownSec > 0 && styles.keyDisabled,
              ]}
            >
              <Text style={styles.keyText}>0</Text>
            </Pressable>

            <Pressable
              onPress={handleBackspace}
              disabled={checking || pin.length === 0}
              style={({ pressed }) => [
                styles.keyBtn,
                styles.keyActionBtn,
                pressed && styles.keyBtnPressed,
                pin.length === 0 && styles.keyDisabled,
              ]}
              accessibilityLabel="Delete digit"
            >
              <Delete size={24} color="#D1FAE5" />
            </Pressable>
          </View>

          {canUseBiometric && (
            <Pressable
              onPress={() => void handleBiometricUnlock()}
              style={styles.bioPill}
            >
              <Fingerprint size={16} color="#FDE68A" />
              <Text style={styles.bioPillText}>Unlock with {bioCap.label}</Text>
            </Pressable>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    zIndex: 9999,
    elevation: 9999,
  },
  safe: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.xxl,
  },
  topSection: {
    alignItems: 'center',
    marginTop: 28,
    gap: 10,
  },
  brandTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 6,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subText: {
    color: '#D1FAE5',
    fontSize: 13,
    fontWeight: '600',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 22,
    marginBottom: 10,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  dotEmpty: {
    borderColor: 'rgba(209, 250, 229, 0.55)',
    backgroundColor: 'transparent',
  },
  dotFilled: {
    borderColor: '#FBBF24',
    backgroundColor: '#FBBF24',
  },
  dotError: {
    borderColor: '#FCA5A5',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(251, 191, 36, 0.16)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  cooldownText: {
    color: '#FDE68A',
    fontSize: 12,
    fontWeight: '700',
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 13,
    fontWeight: '700',
  },
  hintText: {
    color: '#A7F3D0',
    fontSize: 12,
    opacity: 0.85,
  },
  keypad: {
    alignItems: 'center',
    gap: 14,
    marginBottom: 12,
  },
  keyRow: {
    flexDirection: 'row',
    gap: 24,
    justifyContent: 'center',
  },
  keyBtn: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyActionBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  keyBtnPressed: {
    backgroundColor: 'rgba(251, 191, 36, 0.25)',
    borderColor: '#FBBF24',
  },
  keyDisabled: {
    opacity: 0.4,
  },
  keyPlaceholder: {
    width: 74,
    height: 74,
  },
  keyText: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '700',
  },
  bioPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(251, 191, 36, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
  },
  bioPillText: {
    color: '#FDE68A',
    fontSize: 13,
    fontWeight: '700',
  },
});

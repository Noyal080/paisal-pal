import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CheckCircle2,
  Clock,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldCheck,
  Unlock,
} from 'lucide-react-native';
import {
  authenticateBiometricAsync,
  disableAppLockAsync,
  enableAppPinAsync,
  getBiometricCapabilityAsync,
  updateLockOptionsSync,
  verifyAppPinAsync,
  type BiometricCapability,
  type LockTimeoutSeconds,
} from '@/features/security/appLockService';
import { isValidPinFormat } from '@/features/security/pinAuth';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING } from '@/theme/theme';

const TIMEOUT_OPTIONS: { label: string; value: LockTimeoutSeconds }[] = [
  { label: 'Immediate', value: 0 },
  { label: '1 min', value: 60 },
  { label: '5 min', value: 300 },
];

type Mode = 'IDLE' | 'SETUP' | 'CHANGE' | 'DISABLE';

export default function SecurityLockModal() {
  const { colors } = usePaisaPalTheme();
  const insets = useSafeAreaInsets();
  const appLockEnabled = usePaisaPalStore((s) => s.appLockEnabled);
  const biometricEnabled = usePaisaPalStore((s) => s.biometricEnabled);
  const lockTimeoutSec = usePaisaPalStore((s) => s.lockTimeoutSec);
  const applyLockSettings = usePaisaPalStore((s) => s.applyLockSettings);
  const lockApp = usePaisaPalStore((s) => s.lockApp);

  const [mode, setMode] = useState<Mode>('IDLE');
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [bioCap, setBioCap] = useState<BiometricCapability>({
    hasHardware: false,
    isEnrolled: false,
    label: 'Biometrics',
  });

  useEffect(() => {
    void getBiometricCapabilityAsync().then(setBioCap);
  }, []);

  const resetInputs = () => {
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setMode('IDLE');
  };

  const handleSaveNewPin = async () => {
    if (!isValidPinFormat(newPin)) {
      Alert.alert('Invalid PIN', 'Enter a 4 to 6 digit numeric PIN.');
      return;
    }
    if (newPin !== confirmPin) {
      Alert.alert('PIN Mismatch', 'Your confirmation PIN does not match.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'CHANGE') {
        const ok = await verifyAppPinAsync(currentPin);
        if (!ok) {
          Alert.alert('Wrong Current PIN', 'Please enter your existing PIN.');
          return;
        }
      }

      const snapshot = await enableAppPinAsync(newPin, {
        biometricEnabled:
          mode === 'SETUP'
            ? bioCap.hasHardware && bioCap.isEnrolled
            : biometricEnabled,
        timeoutSec: lockTimeoutSec,
      });
      applyLockSettings(snapshot);
      resetInputs();
      Alert.alert(
        mode === 'SETUP' ? 'Vault Lock Enabled' : 'PIN Updated',
        'Your salted PIN hash is stored securely in the device keystore.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDisableLock = async () => {
    if (!isValidPinFormat(currentPin)) {
      Alert.alert('Enter Current PIN', 'Enter your current PIN to disable lock.');
      return;
    }
    setBusy(true);
    try {
      const ok = await verifyAppPinAsync(currentPin);
      if (!ok) {
        Alert.alert('Wrong PIN', 'Incorrect PIN. App lock remains enabled.');
        return;
      }
      const snapshot = await disableAppLockAsync();
      applyLockSettings(snapshot);
      resetInputs();
      Alert.alert('App Lock Disabled', 'Your PIN has been removed from keystore.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBiometric = async (nextValue: boolean) => {
    if (nextValue) {
      if (!bioCap.hasHardware || !bioCap.isEnrolled) {
        Alert.alert(
          'Biometrics Unavailable',
          'Enroll Fingerprint or Face Unlock in your phone Settings first.'
        );
        return;
      }
      const verified = await authenticateBiometricAsync(
        `Verify ${bioCap.label} for PaisaPal`
      );
      if (!verified) return;
    }
    const snapshot = updateLockOptionsSync({ biometricEnabled: nextValue });
    applyLockSettings(snapshot);
  };

  const handleSelectTimeout = (value: LockTimeoutSeconds) => {
    const snapshot = updateLockOptionsSync({ timeoutSec: value });
    applyLockSettings(snapshot);
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior="padding"
      keyboardVerticalOffset={
        Platform.OS === 'ios' ? insets.top + 44 : insets.top + 56
      }
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 36 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
      {/* Status Banner */}
      <View style={[styles.banner, { backgroundColor: colors.heroBg }]}>
        <View style={styles.bannerIcon}>
          {appLockEnabled ? (
            <ShieldCheck size={24} color="#34D399" />
          ) : (
            <Unlock size={24} color="#FDE68A" />
          )}
        </View>
        <View style={styles.bannerBody}>
          <Text style={styles.bannerTitle}>
            {appLockEnabled ? 'Vault Lock Active' : 'Vault Lock Off'}
          </Text>
          <Text style={styles.bannerSub}>
            {appLockEnabled
              ? 'Protected with salted PBKDF2 PIN in hardware keystore'
              : 'Add a 4–6 digit PIN and optional Fingerprint / Face ID lock'}
          </Text>
        </View>
      </View>

      {/* Main Actions when IDLE */}
      {mode === 'IDLE' && (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
          ]}
        >
          {!appLockEnabled ? (
            <Pressable
              onPress={() => setMode('SETUP')}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            >
              <Lock size={17} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Set Up 4–6 Digit PIN Lock</Text>
            </Pressable>
          ) : (
            <>
              <View style={styles.statusRow}>
                <CheckCircle2 size={18} color={colors.gain} />
                <Text style={[styles.statusText, { color: colors.text }]}>
                  PIN Lock is enabled
                </Text>
                <Pressable
                  onPress={lockApp}
                  style={[
                    styles.lockNowBtn,
                    { backgroundColor: colors.primarySoft },
                  ]}
                >
                  <Text style={[styles.lockNowText, { color: colors.primary }]}>
                    Lock Now
                  </Text>
                </Pressable>
              </View>

              <View
                style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
              />

              {/* Biometric Toggle */}
              <View style={styles.switchRow}>
                <View style={styles.rowLeft}>
                  <Fingerprint size={18} color={colors.primary} />
                  <View style={styles.textWrap}>
                    <Text style={[styles.rowTitle, { color: colors.text }]}>
                      Unlock with {bioCap.label}
                    </Text>
                    <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                      {bioCap.hasHardware && bioCap.isEnrolled
                        ? `Use ${bioCap.label} with your PIN as fallback`
                        : 'No enrolled biometrics detected on this device'}
                    </Text>
                  </View>
                </View>
                <Switch
                  value={biometricEnabled}
                  onValueChange={(v) => void handleToggleBiometric(v)}
                  disabled={!bioCap.hasHardware || !bioCap.isEnrolled}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <View
                style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
              />

              {/* Auto-Lock Timeout */}
              <View style={styles.rowLeft}>
                <Clock size={18} color={colors.primary} />
                <View style={styles.textWrap}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    Auto-Lock After Background
                  </Text>
                  <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                    Re-lock vault when returning from another app
                  </Text>
                </View>
              </View>

              <View style={styles.segmentedRow}>
                {TIMEOUT_OPTIONS.map((opt) => {
                  const active = lockTimeoutSec === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => handleSelectTimeout(opt.value)}
                      style={[
                        styles.segBtn,
                        {
                          backgroundColor: active
                            ? colors.primary
                            : colors.surfaceMuted,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.segBtnText,
                          { color: active ? '#FFFFFF' : colors.textSecondary },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View
                style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
              />

              <View style={styles.btnRow}>
                <Pressable
                  onPress={() => setMode('CHANGE')}
                  style={[
                    styles.secondaryBtn,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <KeyRound size={15} color={colors.text} />
                  <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                    Change PIN
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setMode('DISABLE')}
                  style={[
                    styles.secondaryBtn,
                    {
                      backgroundColor: colors.expenseSoft,
                      borderColor: colors.expense,
                    },
                  ]}
                >
                  <Unlock size={15} color={colors.expense} />
                  <Text
                    style={[styles.secondaryBtnText, { color: colors.expense }]}
                  >
                    Disable Lock
                  </Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      )}

      {/* Setup / Change PIN Form */}
      {(mode === 'SETUP' || mode === 'CHANGE') && (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            {mode === 'SETUP' ? 'Create Vault PIN' : 'Change Vault PIN'}
          </Text>

          {mode === 'CHANGE' && (
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Current PIN
              </Text>
              <TextInput
                value={currentPin}
                onChangeText={(t) => setCurrentPin(t.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                placeholder="Enter current PIN"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            </View>
          )}

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              New PIN (4–6 digits)
            </Text>
            <TextInput
              value={newPin}
              onChangeText={(t) => setNewPin(t.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={6}
              placeholder="e.g. 2580"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Confirm New PIN
            </Text>
            <TextInput
              value={confirmPin}
              onChangeText={(t) => setConfirmPin(t.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={6}
              placeholder="Re-enter PIN"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
          </View>

          <View style={styles.btnRow}>
            <Pressable
              onPress={resetInputs}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void handleSaveNewPin()}
              disabled={busy}
              style={[
                styles.primaryBtn,
                styles.flexBtn,
                { backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 },
              ]}
            >
              <Text style={styles.primaryBtnText}>
                {busy ? 'Saving...' : 'Save PIN'}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Disable Lock Verification Form */}
      {mode === 'DISABLE' && (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.expense },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            Confirm Current PIN to Disable Lock
          </Text>
          <TextInput
            value={currentPin}
            onChangeText={(t) => setCurrentPin(t.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            placeholder="Enter current PIN"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
          />
          <View style={styles.btnRow}>
            <Pressable
              onPress={resetInputs}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void handleDisableLock()}
              disabled={busy}
              style={[
                styles.primaryBtn,
                styles.flexBtn,
                { backgroundColor: colors.expense, opacity: busy ? 0.6 : 1 },
              ]}
            >
              <Text style={styles.primaryBtnText}>
                {busy ? 'Disabling...' : 'Disable Lock'}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      <View
        style={[
          styles.infoBox,
          { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
        ]}
      >
        <Text style={[styles.infoTitle, { color: colors.text }]}>
          How PaisaPal Protects Your PIN
        </Text>
        <Text style={[styles.infoBody, { color: colors.textMuted }]}>
          • Your PIN is never stored in plain text — it is stretched with
          10,000 rounds of PBKDF2-HMAC-SHA256 using a unique random salt.{'\n'}
          • Credentials are stored exclusively in Android Keystore / iOS
          Keychain via Expo SecureStore.{'\n'}
          • 5 consecutive wrong attempts trigger a 30-second lockout cooldown.
        </Text>
      </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    padding: SPACING.lg,
    paddingBottom: 40,
    gap: 14,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: SPACING.lg,
    borderRadius: RADIUS.xl,
  },
  bannerIcon: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerBody: { flex: 1, gap: 2 },
  bannerTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  bannerSub: { color: '#D1FAE5', fontSize: 12, lineHeight: 17 },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusText: { flex: 1, fontSize: 14, fontWeight: '700' },
  lockNowBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  lockNowText: { fontSize: 12, fontWeight: '800' },
  divider: { height: 1 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  textWrap: { flex: 1 },
  rowTitle: { fontSize: 14, fontWeight: '700' },
  rowSub: { fontSize: 12, marginTop: 1, lineHeight: 16 },
  segmentedRow: { flexDirection: 'row', gap: 8 },
  segBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },
  segBtnText: { fontSize: 12, fontWeight: '700' },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '700' },
  input: {
    height: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 18,
    letterSpacing: 4,
    fontWeight: '700',
  },
  btnRow: { flexDirection: 'row', gap: 10 },
  flexBtn: { flex: 1 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: RADIUS.lg,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '700' },
  infoBox: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 6,
  },
  infoTitle: { fontSize: 13, fontWeight: '800' },
  infoBody: { fontSize: 12, lineHeight: 18 },
});

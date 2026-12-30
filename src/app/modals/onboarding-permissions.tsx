import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BellRing,
  Calendar,
  CheckCircle2,
  ExternalLink,
  MessageSquareText,
  ShieldCheck,
} from 'lucide-react-native';
import { AndroidNotificationListener } from '@modules/android-notification-listener';
import { AndroidSmsReader } from '@modules/android-sms-reader';
import { PaisaPalLogo } from '@/components/PaisaPalLogo';
import {
  drainBufferedNotifications,
  scanHistoricalSmsAsync,
} from '@/features/parser/useAutoIngest';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING } from '@/theme/theme';

export default function OnboardingPermissionsModal() {
  const { colors } = usePaisaPalTheme();
  const calendarMode = usePaisaPalStore((s) => s.calendarMode);
  const setCalendarMode = usePaisaPalStore((s) => s.setCalendarMode);
  const completeOnboarding = usePaisaPalStore((s) => s.completeOnboarding);
  const notifyPermissionsChanged = usePaisaPalStore(
    (s) => s.notifyPermissionsChanged
  );
  const bumpRevision = usePaisaPalStore((s) => s.bumpRevision);

  const smsAvailable = AndroidSmsReader.isAvailable();
  const notifAvailable = AndroidNotificationListener.isAvailable();

  const [smsGranted, setSmsGranted] = useState(() =>
    AndroidSmsReader.hasPermissions()
  );
  const [notifEnabled, setNotifEnabled] = useState(() =>
    AndroidNotificationListener.isEnabled()
  );
  const [needsSettingsHint, setNeedsSettingsHint] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncLabel, setSyncLabel] = useState('Scanning bank messages...');

  // Refresh permission badges automatically when returning from Android Settings
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        const nextSms = AndroidSmsReader.hasPermissions();
        const nextNotif = AndroidNotificationListener.isEnabled();
        setSmsGranted(nextSms);
        setNotifEnabled(nextNotif);
        if (nextSms || nextNotif) {
          setNeedsSettingsHint(false);
          notifyPermissionsChanged();
        }
      }
    });
    return () => sub.remove();
  }, [notifyPermissionsChanged]);

  const handleRequestSms = async () => {
    if (!smsAvailable) {
      Alert.alert(
        'Android Build Required',
        'Automatic SMS scanning works on an installed Android APK build. You can still use manual entry or Paste SMS anytime.'
      );
      return;
    }

    const status = await AndroidSmsReader.requestPermissionsDetailedAsync();
    const granted = status === 'granted' || AndroidSmsReader.hasPermissions();
    setSmsGranted(granted);

    if (granted) {
      setNeedsSettingsHint(false);
      notifyPermissionsChanged();
      return;
    }

    setNeedsSettingsHint(true);
    Alert.alert(
      'SMS Permission Needed',
      status === 'never_ask_again'
        ? 'Android blocked the SMS permission dialog (or marked it as a Restricted Setting for a sideloaded APK).\n\nOpen App Settings → Permissions → SMS → Allow. On Android 13+, first tap the 3-dot menu (⋮) in App Info and choose "Allow restricted settings".'
        : 'PaisaPal needs SMS permission to read Nepali bank alerts locally on your phone. You can grant it now or skip and use Manual / Paste SMS mode.',
      [
        { text: 'Not Now', style: 'cancel' },
        {
          text: 'Open App Settings',
          onPress: () => {
            void AndroidSmsReader.openAppSettingsAsync();
          },
        },
      ]
    );
  };

  const handleOpenNotifSettings = () => {
    const opened = AndroidNotificationListener.openSettings();
    if (!opened) {
      Alert.alert(
        'Android Build Required',
        'Notification Access works on an installed Android APK build.'
      );
    }
  };

  const handleFinish = async (runInitialScan: boolean) => {
    completeOnboarding();

    if (runInitialScan && (smsGranted || notifEnabled)) {
      setSyncing(true);
      try {
        drainBufferedNotifications();
        if (smsGranted) {
          await scanHistoricalSmsAsync(90, (count, stage) => {
            setSyncLabel(`${stage ?? 'Scanning messages...'} (${count})`);
          });
        }
        notifyPermissionsChanged();
        bumpRevision();
      } finally {
        setSyncing(false);
      }
    }

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.background }]}
      edges={['top', 'bottom']}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Brand & Privacy Promise */}
        <View style={[styles.hero, { backgroundColor: colors.heroBg }]}>
          <PaisaPalLogo size={56} />
          <Text style={styles.heroTitle}>Welcome to PaisaPal</Text>
          <Text style={styles.heroSub}>
            100% offline personal finance vault for Nepal. Track every Rupee in
            Bikram Sambat (BS) and AD with zero cloud servers.
          </Text>
          <View style={styles.privacyChip}>
            <ShieldCheck size={14} color="#34D399" />
            <Text style={styles.privacyChipText}>
              Messages stay on your phone • OTPs &amp; MPINs blocked
            </Text>
          </View>
        </View>

        {/* Step 1: Calendar Preference */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
          ]}
        >
          <View style={styles.cardHeader}>
            <Calendar size={18} color={colors.primary} />
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              1. Default Calendar
            </Text>
          </View>
          <View style={styles.segmentedRow}>
            {(['BS', 'AD'] as const).map((mode) => {
              const active = calendarMode === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => setCalendarMode(mode)}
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
                    {mode === 'BS' ? 'Bikram Sambat (BS)' : 'Gregorian (AD)'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Step 2: Message Permissions (Requested Upfront) */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            2. Auto-Parse Bank SMS &amp; E-Wallet Alerts
          </Text>
          <Text style={[styles.cardDesc, { color: colors.textMuted }]}>
            Grant optional permissions beforehand so PaisaPal can automatically
            import and categorize Nepali bank SMS and eSewa/Khalti push alerts
            entirely offline.
          </Text>

          {/* Bank SMS Row */}
          <View style={styles.permRow}>
            <View
              style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}
            >
              <MessageSquareText size={18} color={colors.primary} />
            </View>
            <View style={styles.permBody}>
              <Text style={[styles.permTitle, { color: colors.text }]}>
                Bank SMS Permission
              </Text>
              <Text style={[styles.permSub, { color: colors.textMuted }]}>
                {smsGranted
                  ? 'Granted — ready to scan & auto-import bank SMS'
                  : smsAvailable
                    ? 'Reads Nabil, NIC Asia, Global IME, HBL, cooperatives & more'
                    : Platform.OS === 'android'
                      ? 'Available in Android APK build'
                      : 'Android only — use manual entry or Paste SMS here'}
              </Text>
            </View>
            <Pressable
              onPress={() => void handleRequestSms()}
              style={[
                styles.actionPill,
                {
                  backgroundColor: smsGranted
                    ? colors.gainSoft
                    : colors.primary,
                },
              ]}
            >
              {smsGranted && <CheckCircle2 size={13} color={colors.gain} />}
              <Text
                style={[
                  styles.actionPillText,
                  { color: smsGranted ? colors.gain : '#FFFFFF' },
                ]}
              >
                {smsGranted ? 'Allowed' : 'Allow'}
              </Text>
            </Pressable>
          </View>

          <View
            style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
          />

          {/* E-Wallet Notification Row */}
          <View style={styles.permRow}>
            <View
              style={[
                styles.iconBox,
                { backgroundColor: colors.accentGoldSoft },
              ]}
            >
              <BellRing size={18} color={colors.accentGold} />
            </View>
            <View style={styles.permBody}>
              <Text style={[styles.permTitle, { color: colors.text }]}>
                E-Wallet Notification Access
              </Text>
              <Text style={[styles.permSub, { color: colors.textMuted }]}>
                {notifEnabled
                  ? 'Active — capturing eSewa, Khalti, IME Pay & connectIPS alerts'
                  : notifAvailable
                    ? 'Enable "PaisaPal Financial Alerts" for eSewa/Khalti push alerts'
                    : Platform.OS === 'android'
                      ? 'Available in Android APK build'
                      : 'Android only'}
              </Text>
            </View>
            <Pressable
              onPress={handleOpenNotifSettings}
              style={[
                styles.actionPill,
                {
                  backgroundColor: notifEnabled
                    ? colors.gainSoft
                    : colors.accentGold,
                },
              ]}
            >
              {notifEnabled && <CheckCircle2 size={13} color={colors.gain} />}
              <Text
                style={[
                  styles.actionPillText,
                  { color: notifEnabled ? colors.gain : '#FFFFFF' },
                ]}
              >
                {notifEnabled ? 'Active' : 'Enable'}
              </Text>
            </Pressable>
          </View>

          {(needsSettingsHint || (Platform.OS === 'android' && !notifEnabled && notifAvailable)) && (
            <View
              style={[
                styles.hintBox,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.hintTitle, { color: colors.text }]}>
                Android 13+ Sideloaded APK Tip
              </Text>
              <Text style={[styles.hintText, { color: colors.textSecondary }]}>
                If Android grays out SMS or Notification Access with &ldquo;Restricted
                setting&rdquo;, open App Settings → tap the 3-dot menu (⋮) in the
                top-right → choose &ldquo;Allow restricted settings&rdquo;, then
                return here.
              </Text>
              <Pressable
                onPress={() => void AndroidSmsReader.openAppSettingsAsync()}
                style={[styles.settingsLink, { borderColor: colors.primary }]}
              >
                <ExternalLink size={13} color={colors.primary} />
                <Text
                  style={[styles.settingsLinkText, { color: colors.primary }]}
                >
                  Open PaisaPal App Info
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Bottom Actions */}
        <View style={styles.footerActions}>
          <Pressable
            onPress={() => void handleFinish(true)}
            disabled={syncing}
            style={[
              styles.primaryBtn,
              { backgroundColor: colors.primary, opacity: syncing ? 0.75 : 1 },
            ]}
          >
            {syncing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : null}
            <Text style={styles.primaryBtnText}>
              {syncing
                ? syncLabel
                : smsGranted
                  ? 'Sync Last 90 Days & Start'
                  : 'Continue to PaisaPal'}
            </Text>
          </Pressable>

          {!smsGranted && !notifEnabled && (
            <Pressable
              onPress={() => void handleFinish(false)}
              disabled={syncing}
              style={styles.skipBtn}
            >
              <Text style={[styles.skipText, { color: colors.textMuted }]}>
                Skip for now — I&apos;ll add expenses manually
              </Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: {
    padding: SPACING.lg,
    paddingBottom: 36,
    gap: 14,
  },
  hero: {
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: 8,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 4,
  },
  heroSub: {
    color: '#D1FAE5',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  privacyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  privacyChipText: {
    color: '#A7F3D0',
    fontSize: 11,
    fontWeight: '700',
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  cardDesc: { fontSize: 12, lineHeight: 17 },
  segmentedRow: { flexDirection: 'row', gap: 8 },
  segBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  segBtnText: { fontSize: 12, fontWeight: '700' },
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permBody: { flex: 1, gap: 2 },
  permTitle: { fontSize: 14, fontWeight: '700' },
  permSub: { fontSize: 11, lineHeight: 15 },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  actionPillText: { fontSize: 12, fontWeight: '800' },
  divider: { height: 1 },
  hintBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.sm,
    gap: 6,
  },
  hintTitle: { fontSize: 12, fontWeight: '800' },
  hintText: { fontSize: 11, lineHeight: 16 },
  settingsLink: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  settingsLinkText: { fontSize: 12, fontWeight: '700' },
  footerActions: { gap: 10, marginTop: 4 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: RADIUS.lg,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  skipBtn: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  skipText: { fontSize: 13, fontWeight: '600' },
});

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BellRing,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  MessageSquareText,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react-native';
import { AndroidNotificationListener } from '@modules/android-notification-listener';
import { AndroidSmsReader } from '@modules/android-sms-reader';
import {
  createMerchantRule,
  getCategories,
  getMerchantRules,
} from '@/db/repository';
import { formatDateForMode } from '@/features/calendar/bsCalendar';
import type { TransactionType } from '@/features/finance/analytics';
import { formatNpr } from '@/features/finance/currency';
import {
  ingestRawMessages,
  type IngestReport,
} from '@/features/parser/ingestService';
import { parseFinancialMessage } from '@/features/parser/pipeline';
import {
  drainBufferedNotifications,
  scanHistoricalSmsAsync,
} from '@/features/parser/useAutoIngest';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING } from '@/theme/theme';

const SCAN_WINDOWS = [
  { label: '30 Days', days: 30 },
  { label: '90 Days', days: 90 },
  { label: '1 Year', days: 365 },
  { label: 'All SMS', days: null },
] as const;

const SAMPLE_MESSAGES = [
  {
    label: 'Nabil QR',
    sender: 'NabilBank',
    body: 'Dear Customer, Your A/C 001***4821 is debited by NPR 4,850.00 on 2026-12-05 for Fonepay QR payment at Bhatbhateni Supermarket. Avail Bal: NPR 40,150.00',
  },
  {
    label: 'eSewa Pay',
    sender: 'eSewa',
    body: 'Your payment of NPR 1,850.00 for WorldLink Internet was successful. Txn ID: 09XYZ12. Balance: NPR 6,420.00',
  },
  {
    label: 'BS Date ATM',
    sender: 'GlobalIME',
    body: 'A/C 075***1122 debited with NPR 5,000.00 on 2083/08/19 for ATM Withdrawal at Putalisadak. Bal: NPR 22,500.00',
  },
  {
    label: 'Sahakari Co-op',
    sender: 'SajhaSahakari',
    body: 'Dear Member, Your A/C 104***89 is debited by NPR 3,200.00 at New Road Pasal on 2083-08-21. Avail Bal: NPR 18,450.00',
  },
  {
    label: 'OTP Test',
    sender: 'NICASIA',
    body: 'Your OTP for eSewa fund transfer is 482910. Valid for 5 mins. Do not share with anyone.',
  },
] as const;

export default function ImportMessagesModal() {
  const { colors } = usePaisaPalTheme();
  const insets = useSafeAreaInsets();
  const calendarMode = usePaisaPalStore((s) => s.calendarMode);
  const nepaliDigits = usePaisaPalStore((s) => s.nepaliDigits);
  const revision = usePaisaPalStore((s) => s.revision);
  const bumpRevision = usePaisaPalStore((s) => s.bumpRevision);
  const notifyPermissionsChanged = usePaisaPalStore(
    (s) => s.notifyPermissionsChanged
  );

  const [tab, setTab] = useState<'AUTO' | 'PASTE'>('AUTO');
  const [selectedDays, setSelectedDays] = useState<number | null>(90);
  const [scanning, setScanning] = useState(false);
  const [scannedCount, setScannedCount] = useState(0);
  const [scanStageLabel, setScanStageLabel] = useState('Reading SMS inbox...');
  const [lastReport, setLastReport] = useState<IngestReport | null>(null);
  const [permTick, setPermTick] = useState(0);
  const autoPromptedRef = useRef(false);

  // Paste & Rule Trainer tab state
  const [senderInput, setSenderInput] = useState('');
  const [bodyInput, setBodyInput] = useState('');
  const [previewTimestampMs] = useState(() => Date.now());
  const [rulePatternOverride, setRulePatternOverride] = useState<string | null>(
    null
  );
  const [ruleTypeOverride, setRuleTypeOverride] =
    useState<TransactionType | null>(null);
  const [ruleCategoryOverride, setRuleCategoryOverride] = useState<
    string | null
  >(null);
  const [ruleSavedBanner, setRuleSavedBanner] = useState<string | null>(null);

  const smsAvailable = AndroidSmsReader.isAvailable();
  const smsGranted = useMemo(() => {
    void permTick;
    return AndroidSmsReader.hasPermissions();
  }, [permTick]);

  const notifAvailable = AndroidNotificationListener.isAvailable();
  const notifEnabled = useMemo(() => {
    void permTick;
    return AndroidNotificationListener.isEnabled();
  }, [permTick]);

  const allCategories = useMemo(() => getCategories(), []);
  const categoriesById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of allCategories) map.set(c.id, c.name);
    return map;
  }, [allCategories]);

  const customRules = useMemo(() => {
    void revision;
    return getMerchantRules();
  }, [revision]);

  const livePreview = useMemo(() => {
    if (!bodyInput.trim()) return null;
    return parseFinancialMessage(
      {
        id: 'preview',
        sender: senderInput.trim() || 'Pasted',
        body: bodyInput.trim(),
        receivedAt: previewTimestampMs,
        source: 'IMPORT',
      },
      customRules
    );
  }, [senderInput, bodyInput, previewTimestampMs, customRules]);

  const parsedCandidate =
    livePreview?.status === 'PARSED' ? livePreview.candidate : null;

  const rulePatternInput = rulePatternOverride ?? parsedCandidate?.merchant ?? '';
  const ruleType: TransactionType =
    ruleTypeOverride ?? parsedCandidate?.type ?? 'EXPENSE';
  const defaultCatForType =
    ruleType === 'INCOME' ? 'cat-other-income' : 'cat-other-expense';
  const ruleCategoryId =
    ruleCategoryOverride ?? parsedCandidate?.categoryId ?? defaultCatForType;

  const filteredRuleCategories = useMemo(() => {
    const target = ruleType === 'INCOME' ? 'INCOME' : 'EXPENSE';
    return allCategories.filter((c) => c.type === target);
  }, [allCategories, ruleType]);

  const resetRuleTrainerOverrides = () => {
    setRulePatternOverride(null);
    setRuleTypeOverride(null);
    setRuleCategoryOverride(null);
    setRuleSavedBanner(null);
  };

  const handleSaveTrainedRule = () => {
    const pattern = rulePatternInput.trim();
    if (pattern.length < 2) {
      Alert.alert(
        'Pattern Too Short',
        'Enter at least 2 characters for the merchant or cooperative keyword.'
      );
      return;
    }

    const fallbackCatId =
      ruleType === 'INCOME' ? 'cat-other-income' : 'cat-other-expense';
    const validCatId =
      ruleType === 'TRANSFER'
        ? fallbackCatId
        : filteredRuleCategories.some((c) => c.id === ruleCategoryId)
          ? ruleCategoryId
          : (filteredRuleCategories[0]?.id ?? fallbackCatId);

    createMerchantRule(pattern, validCatId, ruleType);
    bumpRevision();
    const catName =
      ruleType === 'TRANSFER'
        ? 'Self-Transfer'
        : (categoriesById.get(validCatId) ?? 'Category');
    setRuleSavedBanner(`Rule saved: "${pattern}" → ${catName} (${ruleType})`);
  };

  const handleRequestSms = useCallback(async (): Promise<boolean> => {
    if (!smsAvailable) {
      Alert.alert(
        'Android Build Required',
        'Automatic SMS scanning works on an installed Android APK build. Use the "Test & Train Rule" tab to paste and import alerts here.'
      );
      return false;
    }

    const status = await AndroidSmsReader.requestPermissionsDetailedAsync();
    const granted = status === 'granted' || AndroidSmsReader.hasPermissions();
    setPermTick((t) => t + 1);

    if (granted) {
      notifyPermissionsChanged();
      return true;
    }

    if (status === 'never_ask_again') {
      Alert.alert(
        'Enable SMS in Android Settings',
        'Android blocked the SMS permission dialog or marked it as a Restricted Setting (common on sideloaded APKs).\n\n1. Open App Settings below.\n2. On Android 13+, tap the 3-dot menu (⋮) top-right → "Allow restricted settings".\n3. Go to Permissions → SMS → Allow.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Open App Settings',
            onPress: () => {
              void AndroidSmsReader.openAppSettingsAsync();
            },
          },
        ]
      );
    } else {
      Alert.alert(
        'SMS Permission Needed',
        'Grant SMS permission so PaisaPal can read Nepali bank alerts locally on your device, or switch to the "Test & Train Rule" tab.',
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
    }

    return false;
  }, [smsAvailable, notifyPermissionsChanged]);

  // Refresh permission badges automatically whenever returning from Android Settings
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        setPermTick((t) => t + 1);
        notifyPermissionsChanged();
      }
    });
    return () => sub.remove();
  }, [notifyPermissionsChanged]);

  // Proactively ask for SMS permission beforehand when opening the Android Auto-Sync message section
  useEffect(() => {
    if (
      tab === 'AUTO' &&
      smsAvailable &&
      !smsGranted &&
      !autoPromptedRef.current
    ) {
      autoPromptedRef.current = true;
      Alert.alert(
        'Allow SMS Permission First?',
        'PaisaPal needs Android SMS permission before scanning your bank messages. All parsing runs 100% offline on your phone and OTPs/MPINs are dropped immediately.',
        [
          { text: 'Not Now', style: 'cancel' },
          {
            text: 'Allow SMS Access',
            onPress: () => {
              void handleRequestSms();
            },
          },
        ]
      );
    }
  }, [tab, smsAvailable, smsGranted, handleRequestSms]);

  const handleOpenNotifSettings = () => {
    const opened = AndroidNotificationListener.openSettings();
    if (!opened) {
      Alert.alert(
        'Android Dev Build Required',
        'Notification Listener runs inside an Android Development Build / APK. Use the Test & Train Rule tab to test any Nepali bank or e-wallet alert right now.'
      );
    }
  };

  const handleScanInbox = async () => {
    if (!smsAvailable) {
      Alert.alert(
        'Android Build Required',
        'SMS inbox scanning requires an installed Android APK build. Switch to the "Test & Train Rule" tab to paste messages here.'
      );
      return;
    }

    // Automatically request permission beforehand if user taps Scan before enabling SMS
    if (!AndroidSmsReader.hasPermissions()) {
      const granted = await handleRequestSms();
      if (!granted) return;
    }

    setScanning(true);
    setScannedCount(0);
    setScanStageLabel('Reading SMS inbox...');
    try {
      const smsReport = await scanHistoricalSmsAsync(selectedDays, (n, stage) => {
        setScannedCount(n);
        if (stage) setScanStageLabel(stage);
      });
      const notifReport = drainBufferedNotifications();
      const combined: IngestReport = {
        scanned: smsReport.scanned + notifReport.scanned,
        imported: smsReport.imported + notifReport.imported,
        duplicatesSkipped:
          smsReport.duplicatesSkipped + notifReport.duplicatesSkipped,
        otpIgnored: smsReport.otpIgnored + notifReport.otpIgnored,
        nonTxIgnored: smsReport.nonTxIgnored + notifReport.nonTxIgnored,
        transfersPaired:
          smsReport.transfersPaired + notifReport.transfersPaired,
        needsReviewCount:
          smsReport.needsReviewCount + notifReport.needsReviewCount,
        accountsDetected: Array.from(
          new Set([
            ...smsReport.accountsDetected,
            ...notifReport.accountsDetected,
          ])
        ),
        durationMs:
          (smsReport.durationMs ?? 0) + (notifReport.durationMs ?? 0),
      };
      setLastReport(combined);
      bumpRevision();
    } finally {
      setScanning(false);
    }
  };

  const handleImportPasted = () => {
    if (!bodyInput.trim()) return;
    const report = ingestRawMessages([
      {
        id: `paste_${Date.now()}`,
        sender: senderInput.trim() || 'Pasted',
        body: bodyInput.trim(),
        receivedAt: Date.now(),
        source: 'IMPORT',
      },
    ]);
    bumpRevision();

    if (report.imported > 0 || report.transfersPaired > 0) {
      Alert.alert(
        'Imported to Vault',
        report.transfersPaired > 0
          ? 'Matched and linked as a neutral self-transfer!'
          : `Saved to your offline vault${report.needsReviewCount > 0 ? ' (flagged for Review Queue)' : ''}.`,
        [
          {
            text: 'Import Another',
            onPress: () => {
              setBodyInput('');
              setSenderInput('');
            },
          },
          { text: 'Done', onPress: () => router.back() },
        ]
      );
    } else if (report.duplicatesSkipped > 0) {
      Alert.alert(
        'Already Imported',
        'This exact transaction was already recorded in your vault.'
      );
    } else if (report.otpIgnored > 0) {
      Alert.alert(
        'OTP Safely Blocked',
        'PaisaPal automatically ignores OTPs and security codes to protect your privacy.'
      );
    } else {
      Alert.alert(
        'Could Not Parse',
        'This message does not look like a completed Nepali bank or e-wallet transaction.'
      );
    }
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
      {/* Offline Privacy Banner */}
      <View style={[styles.privacyBanner, { backgroundColor: colors.heroBg }]}>
        <ShieldCheck size={22} color="#34D399" />
        <View style={styles.privacyTextWrap}>
          <Text style={styles.privacyTitle}>100% On-Device Parsing</Text>
          <Text style={styles.privacyDesc}>
            Messages never leave your phone. OTPs, MPINs, and login alerts are
            automatically dropped before storage.
          </Text>
        </View>
      </View>

      {/* Mode Tabs */}
      <View
        style={[
          styles.tabTrack,
          { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
        ]}
      >
        <Pressable
          onPress={() => setTab('AUTO')}
          style={[
            styles.tabBtn,
            tab === 'AUTO' && { backgroundColor: colors.primary },
          ]}
        >
          <ScanSearch
            size={15}
            color={tab === 'AUTO' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabBtnText,
              { color: tab === 'AUTO' ? '#FFFFFF' : colors.textSecondary },
            ]}
          >
            Android Auto-Sync
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setTab('PASTE')}
          style={[
            styles.tabBtn,
            tab === 'PASTE' && { backgroundColor: colors.primary },
          ]}
        >
          <ClipboardPaste
            size={15}
            color={tab === 'PASTE' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabBtnText,
              { color: tab === 'PASTE' ? '#FFFFFF' : colors.textSecondary },
            ]}
          >
            Test &amp; Train Rule
          </Text>
        </Pressable>
      </View>

      {tab === 'AUTO' ? (
        <>
          {/* Google Play Prominent Privacy Disclosure */}
          <View
            style={[
              styles.disclosureCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.disclosureTitle, { color: colors.text }]}>
              Permission Disclosure (100% Local Processing)
            </Text>
            <Text style={[styles.disclosureBody, { color: colors.textMuted }]}>
              PaisaPal reads bank SMS and whitelisted e-wallet notifications
              solely on your phone to calculate your offline Expense, Gain, and
              account balances. OTPs, MPINs, and non-financial messages are
              dropped immediately and never saved or uploaded. Both permissions
              are optional — you can always use manual entry or Paste SMS.
            </Text>
            {Platform.OS === 'android' && (!smsGranted || !notifEnabled) && (
              <Pressable
                onPress={() => void AndroidSmsReader.openAppSettingsAsync()}
                style={[
                  styles.settingsHelperBtn,
                  { borderColor: colors.border },
                ]}
              >
                <ExternalLink size={13} color={colors.primary} />
                <Text
                  style={[styles.settingsHelperText, { color: colors.primary }]}
                >
                  Restricted on Android 13+? Open App Info (⋮ → Allow restricted
                  settings)
                </Text>
              </Pressable>
            )}
          </View>

          {/* Android Permission Cards */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
            ]}
          >
            <View style={styles.permRow}>
              <View
                style={[
                  styles.permIcon,
                  { backgroundColor: colors.primarySoft },
                ]}
              >
                <MessageSquareText size={18} color={colors.primary} />
              </View>
              <View style={styles.permInfo}>
                <Text style={[styles.permTitle, { color: colors.text }]}>
                  Nepali Bank SMS Access
                </Text>
                <Text style={[styles.permSub, { color: colors.textMuted }]}>
                  {smsGranted
                    ? 'Active — scanning & live SMS listener ready'
                    : smsAvailable
                      ? 'Grant READ_SMS & RECEIVE_SMS for Nabil, NIC Asia, Global IME, HBL & more'
                      : 'Requires Android Development Build APK (use Paste tab in Expo Go)'}
                </Text>
              </View>
              <Pressable
                onPress={() => void handleRequestSms()}
                style={[
                  styles.statusBtn,
                  {
                    backgroundColor: smsGranted
                      ? colors.gainSoft
                      : colors.primary,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusBtnText,
                    { color: smsGranted ? colors.gain : '#FFFFFF' },
                  ]}
                >
                  {smsGranted ? 'Active' : 'Enable'}
                </Text>
              </Pressable>
            </View>

            <View
              style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
            />

            <View style={styles.permRow}>
              <View
                style={[
                  styles.permIcon,
                  { backgroundColor: colors.accentGoldSoft },
                ]}
              >
                <BellRing size={18} color={colors.accentGold} />
              </View>
              <View style={styles.permInfo}>
                <Text style={[styles.permTitle, { color: colors.text }]}>
                  E-Wallet Notification Listener
                </Text>
                <Text style={[styles.permSub, { color: colors.textMuted }]}>
                  {notifEnabled
                    ? 'Active — capturing eSewa, Khalti, IME Pay & connectIPS alerts'
                    : notifAvailable
                      ? 'Enable PaisaPal in Android Notification Access for eSewa/Khalti push alerts'
                      : 'Requires Android Development Build APK'}
                </Text>
              </View>
              <Pressable
                onPress={handleOpenNotifSettings}
                style={[
                  styles.statusBtn,
                  {
                    backgroundColor: notifEnabled
                      ? colors.gainSoft
                      : colors.accentGold,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusBtnText,
                    { color: notifEnabled ? colors.gain : '#FFFFFF' },
                  ]}
                >
                  {notifEnabled ? 'Active' : 'Settings'}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Historical Scan Controls */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
            ]}
          >
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Historical SMS Inbox Scan
            </Text>
            <View style={styles.windowRow}>
              {SCAN_WINDOWS.map((w) => {
                const active = selectedDays === w.days;
                return (
                  <Pressable
                    key={w.label}
                    onPress={() => setSelectedDays(w.days)}
                    style={[
                      styles.windowChip,
                      {
                        backgroundColor: active
                          ? colors.primary
                          : colors.surfaceMuted,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.windowChipText,
                        { color: active ? '#FFFFFF' : colors.textSecondary },
                      ]}
                    >
                      {w.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={handleScanInbox}
              disabled={scanning}
              style={[
                styles.primaryAction,
                {
                  backgroundColor: colors.primary,
                  opacity: scanning ? 0.7 : 1,
                },
              ]}
            >
              {scanning ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <ScanSearch size={18} color="#FFFFFF" />
              )}
              <Text style={styles.primaryActionText}>
                {scanning
                  ? `${scanStageLabel} (${scannedCount})`
                  : 'Scan Bank & E-Wallet Messages'}
              </Text>
            </Pressable>
          </View>

          {/* Last Scan Report */}
          {lastReport && (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.primary,
                },
              ]}
            >
              <View style={styles.reportHead}>
                <CheckCircle2 size={18} color={colors.gain} />
                <Text style={[styles.cardTitle, { color: colors.text }]}>
                  Scan Summary
                </Text>
              </View>
              <Text style={[styles.reportLine, { color: colors.textSecondary }]}>
                • Messages scanned: {lastReport.scanned}
                {lastReport.durationMs !== undefined
                  ? ` (${lastReport.durationMs}ms)`
                  : ''}
              </Text>
              <Text style={[styles.reportLine, { color: colors.gain }]}>
                • New transactions imported: {lastReport.imported}
              </Text>
              <Text style={[styles.reportLine, { color: colors.transfer }]}>
                • Self-transfers paired (Bank ↔ Wallet):{' '}
                {lastReport.transfersPaired}
              </Text>
              <Text style={[styles.reportLine, { color: colors.textSecondary }]}>
                • Duplicates skipped: {lastReport.duplicatesSkipped}
              </Text>
              <Text style={[styles.reportLine, { color: colors.textSecondary }]}>
                • OTPs & sensitive codes blocked: {lastReport.otpIgnored}
              </Text>
              {lastReport.accountsDetected.length > 0 && (
                <Text
                  style={[styles.reportLine, { color: colors.primary }]}
                >
                  • Vaults detected: {lastReport.accountsDetected.join(', ')}
                </Text>
              )}
            </View>
          )}
        </>
      ) : (
        <>
          {/* Quick Nepali Examples */}
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            Try Real Nepali Alert Examples
          </Text>
          <View style={styles.sampleRow}>
            {SAMPLE_MESSAGES.map((sample) => (
              <Pressable
                key={sample.label}
                onPress={() => {
                  setSenderInput(sample.sender);
                  setBodyInput(sample.body);
                  resetRuleTrainerOverrides();
                }}
                style={[
                  styles.sampleChip,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.borderSubtle,
                  },
                ]}
              >
                <Text style={[styles.sampleChipText, { color: colors.primary }]}>
                  {sample.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={[styles.label, { color: colors.textSecondary }]}>
            Sender ID (Optional)
          </Text>
          <TextInput
            value={senderInput}
            onChangeText={setSenderInput}
            placeholder="e.g. NabilBank, eSewa, Khalti, NICASIA"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderSubtle,
                color: colors.text,
              },
            ]}
          />

          <Text style={[styles.label, { color: colors.textSecondary }]}>
            Paste Bank or E-Wallet Message
          </Text>
          <TextInput
            value={bodyInput}
            onChangeText={(text) => {
              setBodyInput(text);
              resetRuleTrainerOverrides();
            }}
            placeholder="Paste any Nepali bank SMS or eSewa/Khalti notification here..."
            placeholderTextColor={colors.textMuted}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            style={[
              styles.textarea,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderSubtle,
                color: colors.text,
              },
            ]}
          />

          {/* Live Parsed Preview */}
          {livePreview && (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor:
                    livePreview.status === 'PARSED'
                      ? colors.primary
                      : colors.warning,
                },
              ]}
            >
              {livePreview.status === 'PARSED' ? (
                <>
                  <View style={styles.previewHeader}>
                    <Text style={[styles.previewTitle, { color: colors.text }]}>
                      {livePreview.candidate.providerName}
                      {livePreview.candidate.maskedAccount
                        ? ` (••${livePreview.candidate.maskedAccount})`
                        : ''}
                    </Text>
                    <View
                      style={[
                        styles.badge,
                        {
                          backgroundColor:
                            livePreview.candidate.type === 'INCOME'
                              ? colors.gainSoft
                              : colors.expenseSoft,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          {
                            color:
                              livePreview.candidate.type === 'INCOME'
                                ? colors.gain
                                : colors.expense,
                          },
                        ]}
                      >
                        {livePreview.candidate.type}
                      </Text>
                    </View>
                  </View>

                  <Text
                    style={[
                      styles.previewAmt,
                      {
                        color:
                          livePreview.candidate.type === 'INCOME'
                            ? colors.gain
                            : colors.expense,
                      },
                    ]}
                  >
                    {formatNpr(livePreview.candidate.amountPaisa, {
                      nepaliDigits,
                    })}
                  </Text>

                  <Text
                    style={[styles.reportLine, { color: colors.textSecondary }]}
                  >
                    Merchant: {livePreview.candidate.merchant}
                  </Text>
                  <Text
                    style={[styles.reportLine, { color: colors.textSecondary }]}
                  >
                    Category:{' '}
                    {livePreview.candidate.categoryId
                      ? (categoriesById.get(livePreview.candidate.categoryId) ??
                        'Other')
                      : 'Transfer'}
                  </Text>
                  <Text
                    style={[styles.reportLine, { color: colors.textSecondary }]}
                  >
                    Date ({calendarMode}):{' '}
                    {formatDateForMode(
                      livePreview.candidate.occurredAt,
                      calendarMode,
                      { nepaliDigits }
                    )}
                  </Text>
                  {livePreview.candidate.availableBalancePaisa !== null && (
                    <Text
                      style={[styles.reportLine, { color: colors.primary }]}
                    >
                      Parsed Available Balance:{' '}
                      {formatNpr(livePreview.candidate.availableBalancePaisa, {
                        nepaliDigits,
                      })}
                    </Text>
                  )}
                  <Text style={[styles.reportLine, { color: colors.textMuted }]}>
                    Provider Match:{' '}
                    {livePreview.candidate.providerCode === 'GENERIC_NP'
                      ? 'Generic Nepali Fallback (Cooperative / Unlisted Bank)'
                      : `Registered (${livePreview.candidate.providerCode})`}
                  </Text>
                  <Text style={[styles.reportLine, { color: colors.textMuted }]}>
                    Matched Rule: {livePreview.candidate.matchedRuleName}
                  </Text>
                  {livePreview.candidate.referenceId && (
                    <Text style={[styles.reportLine, { color: colors.textMuted }]}>
                      Ref ID: {livePreview.candidate.referenceId}
                    </Text>
                  )}
                  <Text style={[styles.reportLine, { color: colors.textMuted }]}>
                    Confidence: {Math.round(livePreview.candidate.confidenceScore * 100)}%
                    {livePreview.candidate.needsReview
                      ? ' • Will queue for review'
                      : ' • High confidence'}
                  </Text>
                </>
              ) : (
                <View style={styles.blockedRow}>
                  <ShieldAlert size={20} color={colors.warning} />
                  <View style={styles.blockedText}>
                    <Text style={[styles.permTitle, { color: colors.text }]}>
                      {livePreview.reason === 'OTP_OR_SENSITIVE'
                        ? 'Blocked: OTP / Security Message'
                        : 'Ignored: Not a Completed Transaction'}
                    </Text>
                    <Text style={[styles.permSub, { color: colors.textMuted }]}>
                      {livePreview.detail}
                    </Text>
                    {livePreview.reason !== 'OTP_OR_SENSITIVE' && (
                      <Pressable
                        onPress={() => router.push('/modals/add-transaction')}
                        style={[
                          styles.manualFallbackBtn,
                          { backgroundColor: colors.primarySoft },
                        ]}
                      >
                        <Text
                          style={[
                            styles.manualFallbackText,
                            { color: colors.primary },
                          ]}
                        >
                          Record Manually Instead →
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              )}
            </View>
          )}

          {/* Train Custom Categorization Rule directly from Pasted SMS */}
          {parsedCandidate && (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderSubtle,
                },
              ]}
            >
              <View style={styles.reportHead}>
                <Sparkles size={17} color={colors.accentGold} />
                <Text style={[styles.cardTitle, { color: colors.text }]}>
                  Train Rule for Future Alerts
                </Text>
              </View>
              <Text style={[styles.permSub, { color: colors.textMuted }]}>
                Teach PaisaPal how to automatically categorize this merchant or
                cooperative in future SMS &amp; push notifications.
              </Text>

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Match Keyword (Merchant or Cooperative Name)
              </Text>
              <TextInput
                value={rulePatternInput}
                onChangeText={setRulePatternOverride}
                placeholder="e.g. New Road Pasal or Sajha Sahakari"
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

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Rule Type
              </Text>
              <View style={styles.windowRow}>
                {(['EXPENSE', 'INCOME', 'TRANSFER'] as const).map((t) => {
                  const active = ruleType === t;
                  return (
                    <Pressable
                      key={t}
                      onPress={() => {
                        setRuleTypeOverride(t);
                        if (t === 'INCOME') setRuleCategoryOverride('cat-other-income');
                        if (t === 'EXPENSE') setRuleCategoryOverride('cat-other-expense');
                      }}
                      style={[
                        styles.windowChip,
                        {
                          backgroundColor: active
                            ? colors.primary
                            : colors.surfaceMuted,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.windowChipText,
                          {
                            color: active ? '#FFFFFF' : colors.textSecondary,
                          },
                        ]}
                      >
                        {t === 'INCOME'
                          ? 'Gain'
                          : t === 'TRANSFER'
                            ? 'Transfer'
                            : 'Expense'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {ruleType !== 'TRANSFER' && (
                <>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    Assign Category
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.catChipRow}
                  >
                    {filteredRuleCategories.map((cat) => {
                      const active = ruleCategoryId === cat.id;
                      return (
                        <Pressable
                          key={cat.id}
                          onPress={() => setRuleCategoryOverride(cat.id)}
                          style={[
                            styles.catChip,
                            {
                              backgroundColor: active
                                ? colors.primary
                                : colors.surfaceMuted,
                              borderColor: active
                                ? colors.primary
                                : colors.borderSubtle,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.catChipText,
                              {
                                color: active
                                  ? '#FFFFFF'
                                  : colors.textSecondary,
                              },
                            ]}
                          >
                            {cat.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </>
              )}

              {ruleSavedBanner && (
                <View
                  style={[
                    styles.savedRulePill,
                    { backgroundColor: colors.gainSoft },
                  ]}
                >
                  <CheckCircle2 size={14} color={colors.gain} />
                  <Text style={[styles.savedRuleText, { color: colors.gain }]}>
                    {ruleSavedBanner}
                  </Text>
                </View>
              )}

              <Pressable
                onPress={handleSaveTrainedRule}
                style={[
                  styles.trainBtn,
                  {
                    backgroundColor: colors.accentGoldSoft,
                    borderColor: colors.accentGold,
                  },
                ]}
              >
                <Sparkles size={15} color={colors.accentGold} />
                <Text
                  style={[styles.trainBtnText, { color: colors.accentGold }]}
                >
                  Save Rule &amp; Re-Test Preview
                </Text>
              </Pressable>
            </View>
          )}

          <Pressable
            onPress={handleImportPasted}
            disabled={livePreview?.status !== 'PARSED'}
            style={[
              styles.primaryAction,
              {
                backgroundColor: colors.primary,
                opacity: livePreview?.status === 'PARSED' ? 1 : 0.45,
              },
            ]}
          >
            <Text style={styles.primaryActionText}>
              Import Parsed Transaction to Vault
            </Text>
          </Pressable>
        </>
      )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    padding: SPACING.lg,
    paddingBottom: 40,
    gap: 12,
  },
  privacyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
  },
  privacyTextWrap: { flex: 1, gap: 2 },
  privacyTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  privacyDesc: { color: '#D1FAE5', fontSize: 12, lineHeight: 17 },
  tabTrack: {
    flexDirection: 'row',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  tabBtnText: { fontSize: 13, fontWeight: '700' },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  permIcon: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permInfo: { flex: 1, gap: 2 },
  permTitle: { fontSize: 14, fontWeight: '700' },
  permSub: { fontSize: 11, lineHeight: 15 },
  statusBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  statusBtnText: { fontSize: 12, fontWeight: '700' },
  divider: { height: 1 },
  windowRow: { flexDirection: 'row', gap: 8 },
  windowChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  windowChipText: { fontSize: 12, fontWeight: '700' },
  primaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.lg,
  },
  primaryActionText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  reportHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reportLine: { fontSize: 13, lineHeight: 19 },
  label: { fontSize: 12, fontWeight: '700', marginTop: 4 },
  sampleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sampleChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  sampleChipText: { fontSize: 12, fontWeight: '700' },
  input: {
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  textarea: {
    minHeight: 104,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
    fontSize: 14,
    lineHeight: 20,
  },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewTitle: { fontSize: 15, fontWeight: '800' },
  previewAmt: { fontSize: 22, fontWeight: '800' },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  badgeText: { fontSize: 11, fontWeight: '800' },
  blockedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  blockedText: { flex: 1, gap: 4 },
  disclosureCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 4,
  },
  disclosureTitle: { fontSize: 13, fontWeight: '800' },
  disclosureBody: { fontSize: 12, lineHeight: 17 },
  settingsHelperBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  settingsHelperText: { flex: 1, fontSize: 11, fontWeight: '700', lineHeight: 15 },
  manualFallbackBtn: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
  },
  manualFallbackText: { fontSize: 12, fontWeight: '700' },
  catChipRow: { gap: 8, paddingVertical: 2 },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  catChipText: { fontSize: 12, fontWeight: '700' },
  savedRulePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  savedRuleText: { flex: 1, fontSize: 12, fontWeight: '700' },
  trainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  trainBtnText: { fontSize: 13, fontWeight: '800' },
});

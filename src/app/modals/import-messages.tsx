import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import {
  BellRing,
  CheckCircle2,
  ClipboardPaste,
  MessageSquareText,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react-native';
import { AndroidNotificationListener } from '@modules/android-notification-listener';
import { AndroidSmsReader } from '@modules/android-sms-reader';
import { getCategories, getMerchantRules } from '@/db/repository';
import { formatDateForMode } from '@/features/calendar/bsCalendar';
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
    label: 'OTP Test',
    sender: 'NICASIA',
    body: 'Your OTP for eSewa fund transfer is 482910. Valid for 5 mins. Do not share with anyone.',
  },
] as const;

export default function ImportMessagesModal() {
  const { colors } = usePaisaPalTheme();
  const calendarMode = usePaisaPalStore((s) => s.calendarMode);
  const nepaliDigits = usePaisaPalStore((s) => s.nepaliDigits);
  const bumpRevision = usePaisaPalStore((s) => s.bumpRevision);

  const [tab, setTab] = useState<'AUTO' | 'PASTE'>('AUTO');
  const [selectedDays, setSelectedDays] = useState<number | null>(90);
  const [scanning, setScanning] = useState(false);
  const [scannedCount, setScannedCount] = useState(0);
  const [lastReport, setLastReport] = useState<IngestReport | null>(null);
  const [permTick, setPermTick] = useState(0);

  // Paste tab state
  const [senderInput, setSenderInput] = useState('');
  const [bodyInput, setBodyInput] = useState('');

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

  const categoriesById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of getCategories()) map.set(c.id, c.name);
    return map;
  }, []);

  const customRules = useMemo(() => getMerchantRules(), []);

  const livePreview = useMemo(() => {
    if (!bodyInput.trim()) return null;
    return parseFinancialMessage(
      {
        id: 'preview',
        sender: senderInput.trim() || 'Pasted',
        body: bodyInput.trim(),
        receivedAt: Date.now(),
        source: 'IMPORT',
      },
      customRules
    );
  }, [senderInput, bodyInput, customRules]);

  const handleRequestSms = async () => {
    const ok = await AndroidSmsReader.requestPermissionsAsync();
    setPermTick((t) => t + 1);
    if (!ok) {
      Alert.alert(
        'Permission Needed',
        'Enable SMS permission in Android settings to scan Nepali bank messages locally, or use the Paste SMS tab.'
      );
    } else {
      AndroidSmsReader.startListening();
    }
  };

  const handleOpenNotifSettings = () => {
    const opened = AndroidNotificationListener.openSettings();
    if (!opened) {
      Alert.alert(
        'Android Dev Build Required',
        'Notification Listener runs inside an Android Development Build / APK. Use the Paste SMS tab to test any Nepali bank or e-wallet alert right now.'
      );
    }
  };

  const handleScanInbox = async () => {
    if (!smsAvailable || !smsGranted) {
      Alert.alert(
        'SMS Access Required',
        'Grant SMS permission on an Android Development Build to scan your inbox, or switch to the Paste SMS tab to import messages manually.'
      );
      return;
    }

    setScanning(true);
    setScannedCount(0);
    try {
      const smsReport = await scanHistoricalSmsAsync(selectedDays, (n) =>
        setScannedCount(n)
      );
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
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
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
            Paste & Test SMS
          </Text>
        </Pressable>
      </View>

      {tab === 'AUTO' ? (
        <>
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
                onPress={handleRequestSms}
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
                  ? `Scanning (${scannedCount} messages)...`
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
            onChangeText={setBodyInput}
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
                  </View>
                </View>
              )}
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
  blockedText: { flex: 1, gap: 2 },
});

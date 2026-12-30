import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Lock,
  ShieldCheck,
  Upload,
} from 'lucide-react-native';
import {
  exportVaultSnapshot,
  getAllTransactionsCount,
  getAllTransactionsWithMeta,
  getTransactionsInRange,
  restoreVaultSnapshot,
} from '@/db/repository';
import {
  decryptAndValidateVault,
  inspectEncryptedBackupEnvelope,
  serializeAndEncryptVault,
  type VaultBackupPayload,
  type VaultBackupSummary,
} from '@/features/backup/backupService';
import { buildTransactionsCsv } from '@/features/backup/csvExport';
import {
  getNativeRandomBytes,
  pickBackupTextFileAsync,
  saveAndShareTextFileAsync,
} from '@/features/backup/fileExport';
import {
  formatDateForMode,
  formatDateKey,
  getMonthBoundsUtc,
} from '@/features/calendar/bsCalendar';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING } from '@/theme/theme';

type CsvScope = 'MONTH' | 'ALL';

export default function BackupExportModal() {
  const { colors } = usePaisaPalTheme();
  const insets = useSafeAreaInsets();
  const calendarMode = usePaisaPalStore((s) => s.calendarMode);
  const nepaliDigits = usePaisaPalStore((s) => s.nepaliDigits);
  const activePeriod = usePaisaPalStore((s) => s.activePeriod);
  const revision = usePaisaPalStore((s) => s.revision);
  const reloadPreferences = usePaisaPalStore((s) => s.reloadPreferences);

  const [csvScope, setCsvScope] = useState<CsvScope>('MONTH');
  const [exportingCsv, setExportingCsv] = useState(false);

  // Encrypted backup state
  const [backupPass, setBackupPass] = useState('');
  const [backupPassConfirm, setBackupPassConfirm] = useState('');
  const [creatingBackup, setCreatingBackup] = useState(false);

  // Restore state
  const [pickedFileName, setPickedFileName] = useState<string | null>(null);
  const [restoreRawJson, setRestoreRawJson] = useState('');
  const [showPasteFallback, setShowPasteFallback] = useState(false);
  const [restorePass, setRestorePass] = useState('');
  const [verifyingRestore, setVerifyingRestore] = useState(false);
  const [verifiedPayload, setVerifiedPayload] = useState<{
    payload: VaultBackupPayload;
    summary: VaultBackupSummary;
  } | null>(null);

  const bounds = useMemo(
    () =>
      getMonthBoundsUtc(calendarMode, activePeriod.year, activePeriod.month, {
        nepaliDigits,
      }),
    [calendarMode, activePeriod.year, activePeriod.month, nepaliDigits]
  );

  const monthTxCount = useMemo(() => {
    void revision;
    return getTransactionsInRange(bounds.startMs, bounds.endMs).length;
  }, [bounds.startMs, bounds.endMs, revision]);

  const allTxCount = useMemo(() => {
    void revision;
    return getAllTransactionsCount();
  }, [revision]);

  const handleExportCsv = async () => {
    const txs =
      csvScope === 'MONTH'
        ? getTransactionsInRange(bounds.startMs, bounds.endMs)
        : getAllTransactionsWithMeta();

    if (txs.length === 0) {
      Alert.alert(
        'Nothing to Export',
        csvScope === 'MONTH'
          ? `No transactions found in ${bounds.label}. Switch to "All Time" or add entries first.`
          : 'Your vault has no transactions yet.'
      );
      return;
    }

    setExportingCsv(true);
    try {
      const csv = buildTransactionsCsv(txs, { includeBom: true });
      const dateTag = formatDateKey(Date.now(), 'AD');
      const scopeTag =
        csvScope === 'MONTH'
          ? `${calendarMode.toLowerCase()}-${activePeriod.year}-${String(activePeriod.month).padStart(2, '0')}`
          : 'all-time';
      const filename = `paisapal-${scopeTag}-${dateTag}.csv`;

      const res = await saveAndShareTextFileAsync({
        filename,
        content: csv,
        mimeType: 'text/csv',
        uti: 'public.comma-separated-values-text',
        dialogTitle: 'Export PaisaPal CSV Report',
      });

      if (!res.shared) {
        Alert.alert('CSV Saved', `Saved ${txs.length} transactions to ${filename}`);
      }
    } catch (err) {
      Alert.alert(
        'CSV Export Failed',
        err instanceof Error ? err.message : 'Unable to export CSV file.'
      );
    } finally {
      setExportingCsv(false);
    }
  };

  const handleCreateBackup = async () => {
    const trimmed = backupPass.trim();
    if (trimmed.length < 6) {
      Alert.alert(
        'Passphrase Too Short',
        'Choose a backup passphrase of at least 6 characters.'
      );
      return;
    }
    if (trimmed !== backupPassConfirm.trim()) {
      Alert.alert(
        'Passphrase Mismatch',
        'Your confirmation passphrase does not match.'
      );
      return;
    }

    setCreatingBackup(true);
    try {
      const snapshot = exportVaultSnapshot();
      const encryptedText = serializeAndEncryptVault(snapshot, trimmed, {
        getRandomBytes: getNativeRandomBytes,
      });

      const dateTag = formatDateKey(Date.now(), 'AD');
      const filename = `paisapal-backup-${dateTag}.paisapal.json`;

      const res = await saveAndShareTextFileAsync({
        filename,
        content: encryptedText,
        mimeType: 'application/json',
        uti: 'public.json',
        dialogTitle: 'Save Encrypted PaisaPal Backup',
      });

      setBackupPass('');
      setBackupPassConfirm('');

      if (!res.shared) {
        Alert.alert(
          'Encrypted Backup Ready',
          `Saved ${filename} (${snapshot.transactions.length} transactions). Keep your passphrase safe — backups cannot be decrypted without it.`
        );
      }
    } catch (err) {
      Alert.alert(
        'Backup Failed',
        err instanceof Error ? err.message : 'Unable to create encrypted backup.'
      );
    } finally {
      setCreatingBackup(false);
    }
  };

  const handlePickBackupFile = async () => {
    try {
      const picked = await pickBackupTextFileAsync();
      if (picked.canceled) return;
      inspectEncryptedBackupEnvelope(picked.content);
      setPickedFileName(picked.name);
      setRestoreRawJson(picked.content);
      setVerifiedPayload(null);
    } catch (err) {
      Alert.alert(
        'Invalid Backup File',
        err instanceof Error
          ? err.message
          : 'Select a valid .paisapal.json encrypted backup file.'
      );
    }
  };

  const handleVerifyBackup = () => {
    if (!restoreRawJson.trim()) {
      Alert.alert(
        'No Backup Selected',
        'Pick an encrypted .paisapal.json file or paste its JSON contents first.'
      );
      return;
    }
    if (!restorePass.trim()) {
      Alert.alert('Passphrase Required', 'Enter the passphrase used to encrypt this backup.');
      return;
    }

    setVerifyingRestore(true);
    try {
      const result = decryptAndValidateVault(restoreRawJson, restorePass);
      setVerifiedPayload(result);
    } catch (err) {
      setVerifiedPayload(null);
      Alert.alert(
        'Decryption Failed',
        err instanceof Error
          ? err.message
          : 'Could not decrypt this backup. Check your passphrase.'
      );
    } finally {
      setVerifyingRestore(false);
    }
  };

  const handleConfirmRestore = () => {
    if (!verifiedPayload) return;
    const { payload, summary } = verifiedPayload;

    Alert.alert(
      'Replace Local Vault?',
      `This will replace all current local data with:\n• ${summary.accountCount} accounts\n• ${summary.transactionCount} transactions\n• ${summary.budgetCount} budgets\n• ${summary.merchantRuleCount} custom merchant rules\n\nThis runs atomically offline.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore Vault',
          style: 'destructive',
          onPress: () => {
            try {
              restoreVaultSnapshot(payload);
              reloadPreferences();
              setVerifiedPayload(null);
              setRestoreRawJson('');
              setRestorePass('');
              setPickedFileName(null);
              Alert.alert(
                'Restore Complete',
                `Restored ${summary.transactionCount} transactions across ${summary.accountCount} accounts.`
              );
            } catch (err) {
              Alert.alert(
                'Restore Error',
                err instanceof Error ? err.message : 'Database restore failed.'
              );
            }
          },
        },
      ]
    );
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
      {/* Privacy Banner */}
      <View style={[styles.banner, { backgroundColor: colors.heroBg }]}>
        <ShieldCheck size={22} color="#34D399" />
        <View style={styles.bannerBody}>
          <Text style={styles.bannerTitle}>100% Offline Data Portability</Text>
          <Text style={styles.bannerSub}>
            Export dual-calendar AD &amp; BS spreadsheets or move to a new phone
            with ChaCha20 + HMAC-SHA256 encrypted backups. Zero cloud servers.
          </Text>
        </View>
      </View>

      {/* Section 1: CSV Export */}
      <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
        CSV SPREADSHEET EXPORT (AD + BS DATES)
      </Text>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
        ]}
      >
        <View style={styles.cardHead}>
          <View
            style={[styles.iconPill, { backgroundColor: colors.primarySoft }]}
          >
            <FileSpreadsheet size={18} color={colors.primary} />
          </View>
          <View style={styles.headText}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Export Transactions as CSV
            </Text>
            <Text style={[styles.cardSub, { color: colors.textMuted }]}>
              Includes Date (AD), Date (BS), BS Month, NPT Time, NPR amount,
              merchant, category, account &amp; source
            </Text>
          </View>
        </View>

        <View style={styles.segmentedRow}>
          <Pressable
            onPress={() => setCsvScope('MONTH')}
            style={[
              styles.segBtn,
              {
                backgroundColor:
                  csvScope === 'MONTH' ? colors.primary : colors.surfaceMuted,
              },
            ]}
          >
            <Text
              style={[
                styles.segText,
                {
                  color:
                    csvScope === 'MONTH' ? '#FFFFFF' : colors.textSecondary,
                },
              ]}
            >
              {bounds.shortLabel} ({monthTxCount})
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setCsvScope('ALL')}
            style={[
              styles.segBtn,
              {
                backgroundColor:
                  csvScope === 'ALL' ? colors.primary : colors.surfaceMuted,
              },
            ]}
          >
            <Text
              style={[
                styles.segText,
                {
                  color: csvScope === 'ALL' ? '#FFFFFF' : colors.textSecondary,
                },
              ]}
            >
              All Time ({allTxCount})
            </Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => void handleExportCsv()}
          disabled={exportingCsv}
          style={[
            styles.primaryBtn,
            { backgroundColor: colors.primary, opacity: exportingCsv ? 0.6 : 1 },
          ]}
        >
          {exportingCsv ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Download size={17} color="#FFFFFF" />
          )}
          <Text style={styles.primaryBtnText}>
            {exportingCsv ? 'Building CSV...' : 'Export & Share CSV'}
          </Text>
        </Pressable>
      </View>

      {/* Section 2: Create Encrypted Backup */}
      <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
        ENCRYPTED LOCAL BACKUP
      </Text>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
        ]}
      >
        <View style={styles.cardHead}>
          <View
            style={[
              styles.iconPill,
              { backgroundColor: colors.accentGoldSoft },
            ]}
          >
            <Lock size={18} color={colors.accentGold} />
          </View>
          <View style={styles.headText}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Create Encrypted Vault File
            </Text>
            <Text style={[styles.cardSub, { color: colors.textMuted }]}>
              Encrypted with PBKDF2-HMAC-SHA256 + ChaCha20 + HMAC integrity tag.
              Never loses accounts, budgets, or merchant rules.
            </Text>
          </View>
        </View>

        <TextInput
          value={backupPass}
          onChangeText={setBackupPass}
          secureTextEntry
          placeholder="Backup passphrase (min 6 chars)"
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

        <TextInput
          value={backupPassConfirm}
          onChangeText={setBackupPassConfirm}
          secureTextEntry
          placeholder="Confirm backup passphrase"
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

        <Pressable
          onPress={() => void handleCreateBackup()}
          disabled={creatingBackup}
          style={[
            styles.primaryBtn,
            {
              backgroundColor: colors.accentGold,
              opacity: creatingBackup ? 0.6 : 1,
            },
          ]}
        >
          {creatingBackup ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Upload size={17} color="#FFFFFF" />
          )}
          <Text style={styles.primaryBtnText}>
            {creatingBackup ? 'Encrypting Vault...' : 'Encrypt & Share Backup'}
          </Text>
        </Pressable>
      </View>

      {/* Section 3: Restore Encrypted Backup */}
      <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
        RESTORE FROM BACKUP
      </Text>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
        ]}
      >
        <View style={styles.btnRow}>
          <Pressable
            onPress={() => void handlePickBackupFile()}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: colors.surfaceMuted,
                borderColor: colors.border,
              },
            ]}
          >
            <FolderOpen size={16} color={colors.primary} />
            <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
              Pick .paisapal.json
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setShowPasteFallback((prev) => !prev)}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: colors.surfaceMuted,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.secondaryBtnText, { color: colors.textSecondary }]}>
              {showPasteFallback ? 'Hide Paste Box' : 'Paste JSON'}
            </Text>
          </Pressable>
        </View>

        {pickedFileName && (
          <View
            style={[
              styles.pickedChip,
              { backgroundColor: colors.primarySoft, borderColor: colors.primary },
            ]}
          >
            <CheckCircle2 size={15} color={colors.primary} />
            <Text
              style={[styles.pickedText, { color: colors.primary }]}
              numberOfLines={1}
            >
              Selected: {pickedFileName}
            </Text>
          </View>
        )}

        {showPasteFallback && (
          <TextInput
            value={restoreRawJson}
            onChangeText={(txt) => {
              setRestoreRawJson(txt);
              setVerifiedPayload(null);
            }}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            placeholder="Paste contents of your .paisapal.json backup file here..."
            placeholderTextColor={colors.textMuted}
            style={[
              styles.textarea,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
          />
        )}

        <TextInput
          value={restorePass}
          onChangeText={(txt) => {
            setRestorePass(txt);
            setVerifiedPayload(null);
          }}
          secureTextEntry
          placeholder="Enter backup passphrase to decrypt"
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

        <Pressable
          onPress={handleVerifyBackup}
          disabled={verifyingRestore || !restoreRawJson.trim()}
          style={[
            styles.primaryBtn,
            {
              backgroundColor: colors.primary,
              opacity: verifyingRestore || !restoreRawJson.trim() ? 0.5 : 1,
            },
          ]}
        >
          <Text style={styles.primaryBtnText}>
            {verifyingRestore ? 'Decrypting...' : 'Verify & Preview Backup'}
          </Text>
        </Pressable>

        {verifiedPayload && (
          <View
            style={[
              styles.previewCard,
              {
                backgroundColor: colors.gainSoft,
                borderColor: colors.gain,
              },
            ]}
          >
            <View style={styles.previewHead}>
              <CheckCircle2 size={18} color={colors.gain} />
              <Text style={[styles.previewTitle, { color: colors.text }]}>
                Backup Verified &amp; Decrypted
              </Text>
            </View>
            <Text style={[styles.previewLine, { color: colors.textSecondary }]}>
              • Backup date:{' '}
              {formatDateForMode(
                verifiedPayload.summary.exportedAt,
                calendarMode,
                { nepaliDigits }
              )}
            </Text>
            <Text style={[styles.previewLine, { color: colors.textSecondary }]}>
              • Accounts: {verifiedPayload.summary.accountCount} • Transactions:{' '}
              {verifiedPayload.summary.transactionCount}
            </Text>
            <Text style={[styles.previewLine, { color: colors.textSecondary }]}>
              • Budgets: {verifiedPayload.summary.budgetCount} • Merchant Rules:{' '}
              {verifiedPayload.summary.merchantRuleCount}
            </Text>

            <Pressable
              onPress={handleConfirmRestore}
              style={[
                styles.primaryBtn,
                { backgroundColor: colors.gain, marginTop: 6 },
              ]}
            >
              <Text style={styles.primaryBtnText}>Restore Vault Now</Text>
            </Pressable>
          </View>
        )}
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
    gap: 12,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
  },
  bannerBody: { flex: 1, gap: 2 },
  bannerTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  bannerSub: { color: '#D1FAE5', fontSize: 12, lineHeight: 17 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginTop: 6,
    marginLeft: 4,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 12,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconPill: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headText: { flex: 1, gap: 2 },
  cardTitle: { fontSize: 14, fontWeight: '800' },
  cardSub: { fontSize: 12, lineHeight: 16 },
  segmentedRow: { flexDirection: 'row', gap: 8 },
  segBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  segText: { fontSize: 12, fontWeight: '700' },
  input: {
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  textarea: {
    minHeight: 92,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
    fontSize: 12,
    lineHeight: 17,
  },
  btnRow: { flexDirection: 'row', gap: 8 },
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
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  secondaryBtnText: { fontSize: 12, fontWeight: '700' },
  pickedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  pickedText: { flex: 1, fontSize: 12, fontWeight: '700' },
  previewCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 6,
  },
  previewHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  previewTitle: { fontSize: 14, fontWeight: '800' },
  previewLine: { fontSize: 12, lineHeight: 17 },
});

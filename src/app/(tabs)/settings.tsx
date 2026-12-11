import React, { useMemo } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BellRing,
  Calendar,
  ChevronRight,
  Database,
  FileArchive,
  Fingerprint,
  ListChecks,
  MessageSquareText,
  Moon,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import { PaisaPalLogo } from '@/components/PaisaPalLogo';
import {
  clearAllUserData,
  getMerchantRules,
  getReviewQueueCount,
  seedSampleNepaliData,
} from '@/db/repository';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING, type ThemeMode } from '@/theme/theme';

export default function SettingsScreen() {
  const { colors } = usePaisaPalTheme();
  const calendarMode = usePaisaPalStore((s) => s.calendarMode);
  const setCalendarMode = usePaisaPalStore((s) => s.setCalendarMode);
  const nepaliDigits = usePaisaPalStore((s) => s.nepaliDigits);
  const setNepaliDigits = usePaisaPalStore((s) => s.setNepaliDigits);
  const atmToCashTransfer = usePaisaPalStore((s) => s.atmToCashTransfer);
  const setAtmToCashTransfer = usePaisaPalStore((s) => s.setAtmToCashTransfer);
  const themeMode = usePaisaPalStore((s) => s.themeMode);
  const setThemeMode = usePaisaPalStore((s) => s.setThemeMode);
  const appLockEnabled = usePaisaPalStore((s) => s.appLockEnabled);
  const biometricEnabled = usePaisaPalStore((s) => s.biometricEnabled);
  const revision = usePaisaPalStore((s) => s.revision);
  const bumpRevision = usePaisaPalStore((s) => s.bumpRevision);

  const reviewCount = useMemo(() => {
    void revision;
    return getReviewQueueCount();
  }, [revision]);

  const ruleCount = useMemo(() => {
    void revision;
    return getMerchantRules().length;
  }, [revision]);

  const handleLoadDemo = () => {
    Alert.alert(
      'Load Sample Nepali Data?',
      'This replaces current data with anonymized Nabil Bank, eSewa, Khalti, and Cash sample entries for previewing dashboards and budgets.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Load Demo',
          onPress: () => {
            seedSampleNepaliData();
            bumpRevision();
            Alert.alert('Done', 'Sample Nepali transactions loaded locally.');
          },
        },
      ]
    );
  };

  const handleClearAll = () => {
    Alert.alert(
      'Clear All Local Data?',
      'All accounts, transactions, and budgets on this device will be permanently removed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear Data',
          style: 'destructive',
          onPress: () => {
            clearAllUserData();
            bumpRevision();
            Alert.alert('Cleared', 'Local SQLite vault has been reset.');
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.background }]}
      edges={['top']}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.screenTitle, { color: colors.text }]}>
          Settings
        </Text>

        {/* Brand & Offline Guarantee Banner */}
        <View
          style={[
            styles.brandCard,
            { backgroundColor: colors.heroBg },
          ]}
        >
          <PaisaPalLogo size={52} />
          <View style={styles.brandInfo}>
            <Text style={styles.brandTitle}>PaisaPal</Text>
            <Text style={styles.brandSub}>
              100% Offline Nepali Personal Finance Vault
            </Text>
            <View style={styles.privacyPill}>
              <ShieldCheck size={13} color="#34D399" />
              <Text style={styles.privacyText}>
                Zero servers • All data stays on your device
              </Text>
            </View>
          </View>
        </View>

        {/* Calendar & Locale */}
        <Text style={[styles.groupTitle, { color: colors.textMuted }]}>
          CALENDAR & DISPLAY
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
          ]}
        >
          <View style={styles.rowHeader}>
            <View style={styles.rowLeft}>
              <Calendar size={18} color={colors.primary} />
              <View>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  Calendar Mode
                </Text>
                <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                  Applies to dashboards, dates & monthly budgets
                </Text>
              </View>
            </View>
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
                    {mode === 'BS'
                      ? 'Bikram Sambat (BS)'
                      : 'Gregorian (AD)'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View
            style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
          />

          <View style={styles.switchRow}>
            <View style={styles.switchTextWrap}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Nepali Numerals & Script
              </Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                Display amounts as रु १,२५,००० & BS months in Devanagari
              </Text>
            </View>
            <Switch
              value={nepaliDigits}
              onValueChange={setNepaliDigits}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View
            style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
          />

          <View style={styles.rowHeader}>
            <View style={styles.rowLeft}>
              <Moon size={18} color={colors.primary} />
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Appearance
              </Text>
            </View>
          </View>
          <View style={styles.segmentedRow}>
            {(['system', 'light', 'dark'] as ThemeMode[]).map((mode) => {
              const active = themeMode === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => setThemeMode(mode)}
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
                    {mode[0].toUpperCase() + mode.slice(1)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Android Auto-Parsing & Smart Hygiene */}
        <Text style={[styles.groupTitle, { color: colors.textMuted }]}>
          BANK SMS & E-WALLET PARSER
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
          ]}
        >
          <Pressable
            onPress={() => router.push('/modals/import-messages')}
            style={styles.phaseRow}
          >
            <View
              style={[
                styles.iconPill,
                { backgroundColor: colors.primarySoft },
              ]}
            >
              <MessageSquareText size={18} color={colors.primary} />
            </View>
            <View style={styles.phaseText}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                SMS & E-Wallet Sync Center
              </Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                Grant Android SMS / Notification permissions, scan inbox, or
                paste Nepali alerts to test
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </Pressable>

          <View
            style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
          />

          <Pressable
            onPress={() => router.push('/modals/review-queue')}
            style={styles.phaseRow}
          >
            <View
              style={[
                styles.iconPill,
                { backgroundColor: colors.accentGoldSoft },
              ]}
            >
              <ListChecks size={18} color={colors.accentGold} />
            </View>
            <View style={styles.phaseText}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Review Queue & Merchant Rules
              </Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                {reviewCount} pending review • {ruleCount} trained merchant{' '}
                {ruleCount === 1 ? 'rule' : 'rules'}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </Pressable>

          <View
            style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
          />

          <View style={styles.switchRow}>
            <View style={styles.rowLeft}>
              <BellRing size={18} color={colors.primary} />
              <View style={styles.switchTextWrap}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  ATM Withdrawal → Cash Wallet
                </Text>
                <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                  Treat parsed ATM withdrawals as a Bank → Cash transfer so
                  manual cash logs don&apos;t double-count
                </Text>
              </View>
            </View>
            <Switch
              value={atmToCashTransfer}
              onValueChange={setAtmToCashTransfer}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {/* Security & Offline Backup */}
        <Text style={[styles.groupTitle, { color: colors.textMuted }]}>
          SECURITY &amp; OFFLINE BACKUP
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
          ]}
        >
          <Pressable
            onPress={() => router.push('/modals/security-lock')}
            style={styles.phaseRow}
          >
            <View
              style={[
                styles.iconPill,
                {
                  backgroundColor: appLockEnabled
                    ? colors.gainSoft
                    : colors.primarySoft,
                },
              ]}
            >
              <Fingerprint
                size={18}
                color={appLockEnabled ? colors.gain : colors.primary}
              />
            </View>
            <View style={styles.phaseText}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                App Lock (PIN &amp; Biometrics)
              </Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                {appLockEnabled
                  ? biometricEnabled
                    ? 'Active • Protected with PIN + Biometrics'
                    : 'Active • Protected with 4–6 digit PIN'
                  : 'Off • Lock your offline vault with PIN & Fingerprint / Face ID'}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </Pressable>

          <View
            style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
          />

          <Pressable
            onPress={() => router.push('/modals/backup-export')}
            style={styles.phaseRow}
          >
            <View
              style={[
                styles.iconPill,
                { backgroundColor: colors.accentGoldSoft },
              ]}
            >
              <FileArchive size={18} color={colors.accentGold} />
            </View>
            <View style={styles.phaseText}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                CSV Export &amp; Encrypted Backup
              </Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                Export AD + BS spreadsheets or create/restore encrypted vault
                backups offline
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </Pressable>
        </View>

        {/* Local Vault Tools */}
        <Text style={[styles.groupTitle, { color: colors.textMuted }]}>
          LOCAL VAULT DATA
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
          ]}
        >
          <Pressable onPress={handleLoadDemo} style={styles.actionRow}>
            <View style={styles.rowLeft}>
              <Sparkles size={18} color={colors.accentGold} />
              <View>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  Load Sample Nepali Data
                </Text>
                <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                  Populate Nabil, eSewa, Khalti & realistic expenses to test UI
                </Text>
              </View>
            </View>
          </Pressable>

          <View
            style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
          />

          <Pressable onPress={handleClearAll} style={styles.actionRow}>
            <View style={styles.rowLeft}>
              <Trash2 size={18} color={colors.expense} />
              <View>
                <Text style={[styles.rowTitle, { color: colors.expense }]}>
                  Reset Local Database
                </Text>
                <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                  Clear all local accounts, transactions & budgets
                </Text>
              </View>
            </View>
          </Pressable>
        </View>

        <View style={styles.footerNote}>
          <Database size={13} color={colors.textMuted} />
          <Text style={[styles.footerText, { color: colors.textMuted }]}>
            PaisaPal v1.0.0 • Local SQLite Engine (expo-sqlite)
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    padding: SPACING.lg,
    paddingBottom: 40,
    gap: 12,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  brandCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: SPACING.lg,
    borderRadius: RADIUS.xl,
  },
  brandInfo: {
    flex: 1,
    gap: 3,
  },
  brandTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
  },
  brandSub: {
    color: '#D1FAE5',
    fontSize: 12,
  },
  privacyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  privacyText: {
    color: '#A7F3D0',
    fontSize: 11,
    fontWeight: '600',
  },
  groupTitle: {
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
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  rowSub: {
    fontSize: 12,
    marginTop: 1,
    lineHeight: 16,
  },
  segmentedRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },
  segBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  divider: {
    height: 1,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchTextWrap: {
    flex: 1,
  },
  phaseRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconPill: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phaseText: {
    flex: 1,
  },
  actionRow: {
    paddingVertical: 4,
  },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 8,
  },
  footerText: {
    fontSize: 11,
    fontWeight: '600',
  },
});

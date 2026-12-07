import React, { useMemo } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Landmark,
  ScanSearch,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
} from 'lucide-react-native';
import {
  CalendarModeToggle,
  MonthPeriodBar,
} from '@/components/CalendarToggle';
import { PaisaPalLogo } from '@/components/PaisaPalLogo';
import { TransactionRow } from '@/components/TransactionRow';
import {
  deleteTransaction,
  getAccounts,
  getReviewQueueCount,
  getTransactionsInRange,
  seedSampleNepaliData,
} from '@/db/repository';
import type { TransactionWithMeta } from '@/db/types';
import { getMonthBoundsUtc } from '@/features/calendar/bsCalendar';
import {
  computeCashflowSummary,
  computeCategoryBreakdown,
} from '@/features/finance/analytics';
import { formatNpr } from '@/features/finance/currency';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING } from '@/theme/theme';

export default function DashboardScreen() {
  const { colors } = usePaisaPalTheme();
  const calendarMode = usePaisaPalStore((s) => s.calendarMode);
  const nepaliDigits = usePaisaPalStore((s) => s.nepaliDigits);
  const activePeriod = usePaisaPalStore((s) => s.activePeriod);
  const revision = usePaisaPalStore((s) => s.revision);
  const bumpRevision = usePaisaPalStore((s) => s.bumpRevision);

  const bounds = useMemo(
    () =>
      getMonthBoundsUtc(calendarMode, activePeriod.year, activePeriod.month, {
        nepaliDigits,
      }),
    [calendarMode, activePeriod.year, activePeriod.month, nepaliDigits]
  );

  const accounts = useMemo(() => {
    void revision;
    return getAccounts();
  }, [revision]);

  const transactions = useMemo(() => {
    void revision;
    return getTransactionsInRange(bounds.startMs, bounds.endMs);
  }, [bounds.startMs, bounds.endMs, revision]);

  const summary = useMemo(
    () => computeCashflowSummary(transactions),
    [transactions]
  );

  const expenseBreakdown = useMemo(
    () => computeCategoryBreakdown(transactions, 'EXPENSE').slice(0, 5),
    [transactions]
  );

  const totalNetBalancePaisa = useMemo(
    () => accounts.reduce((acc, item) => acc + item.balancePaisa, 0),
    [accounts]
  );

  const reviewCount = useMemo(() => {
    void revision;
    return getReviewQueueCount();
  }, [revision]);

  const maxFlow = Math.max(
    summary.totalGainPaisa,
    summary.totalExpenditurePaisa,
    1
  );
  const gainBarPct = Math.round((summary.totalGainPaisa / maxFlow) * 100);
  const expenseBarPct = Math.round(
    (summary.totalExpenditurePaisa / maxFlow) * 100
  );

  const handleLoadDemo = () => {
    seedSampleNepaliData();
    bumpRevision();
  };

  const handleInspectTx = (tx: TransactionWithMeta) => {
    Alert.alert(
      tx.merchant,
      `${tx.type} • ${formatNpr(tx.amountPaisa, { nepaliDigits })}\nAccount: ${tx.accountName}${tx.note ? `\nNote: ${tx.note}` : ''}`,
      [
        { text: 'Close', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteTransaction(tx.id);
            bumpRevision();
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
        {/* Top Brand Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <PaisaPalLogo size={38} />
            <View>
              <View style={styles.titleLine}>
                <Text style={[styles.brandName, { color: colors.text }]}>
                  PaisaPal
                </Text>
              </View>
              <View style={styles.offlineBadgeRow}>
                <ShieldCheck size={12} color={colors.accentMint} />
                <Text style={[styles.offlineSub, { color: colors.textMuted }]}>
                  100% Offline Vault
                </Text>
              </View>
            </View>
          </View>
          <CalendarModeToggle />
        </View>

        {/* Active AD / BS Month Switcher */}
        <MonthPeriodBar />

        {/* Hero Cashflow Summary Card */}
        <View style={[styles.heroCard, { backgroundColor: colors.heroBg }]}>
          <View style={styles.heroTopRow}>
            <View>
              <Text style={[styles.heroLabel, { color: colors.heroTextMuted }]}>
                NET CASHFLOW ({bounds.shortLabel})
              </Text>
              <Text style={[styles.heroNetAmount, { color: colors.heroText }]}>
                {formatNpr(summary.netSavingsPaisa, {
                  showSign: true,
                  trimZeroDecimals: true,
                  nepaliDigits,
                })}
              </Text>
            </View>

            <View style={styles.savingsPill}>
              <Text style={styles.savingsPillText}>
                {summary.totalGainPaisa > 0
                  ? `${summary.savingsRatePct}% saved`
                  : 'No gain yet'}
              </Text>
            </View>
          </View>

          <View style={styles.heroSplitRow}>
            <View style={styles.heroStatBox}>
              <View style={styles.heroStatHeader}>
                <ArrowDownLeft size={15} color="#34D399" />
                <Text style={styles.heroStatLabel}>Total Gain</Text>
              </View>
              <Text style={styles.heroStatValue}>
                {formatNpr(summary.totalGainPaisa, {
                  trimZeroDecimals: true,
                  nepaliDigits,
                })}
              </Text>
            </View>

            <View style={styles.heroDivider} />

            <View style={styles.heroStatBox}>
              <View style={styles.heroStatHeader}>
                <ArrowUpRight size={15} color="#FCA5A5" />
                <Text style={styles.heroStatLabel}>Expenditure</Text>
              </View>
              <Text style={styles.heroStatValue}>
                {formatNpr(summary.totalExpenditurePaisa, {
                  trimZeroDecimals: true,
                  nepaliDigits,
                })}
              </Text>
            </View>
          </View>

          {summary.totalTransferPaisa > 0 && (
            <Text style={styles.transferFoot}>
              {formatNpr(summary.totalTransferPaisa, {
                trimZeroDecimals: true,
                nepaliDigits,
              })}{' '}
              in self-transfers excluded from spend & gain
            </Text>
          )}
        </View>

        {/* Quick Actions */}
        <View style={styles.quickRow}>
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/modals/add-transaction',
                params: { initialType: 'EXPENSE' },
              })
            }
            style={[
              styles.quickBtn,
              { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
            ]}
          >
            <View
              style={[styles.quickIconWrap, { backgroundColor: colors.expenseSoft }]}
            >
              <ArrowUpRight size={18} color={colors.expense} />
            </View>
            <Text style={[styles.quickLabel, { color: colors.text }]}>
              Expense
            </Text>
          </Pressable>

          <Pressable
            onPress={() =>
              router.push({
                pathname: '/modals/add-transaction',
                params: { initialType: 'INCOME' },
              })
            }
            style={[
              styles.quickBtn,
              { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
            ]}
          >
            <View
              style={[styles.quickIconWrap, { backgroundColor: colors.gainSoft }]}
            >
              <ArrowDownLeft size={18} color={colors.gain} />
            </View>
            <Text style={[styles.quickLabel, { color: colors.text }]}>Gain</Text>
          </Pressable>

          <Pressable
            onPress={() =>
              router.push({
                pathname: '/modals/add-transaction',
                params: { initialType: 'TRANSFER' },
              })
            }
            style={[
              styles.quickBtn,
              { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
            ]}
          >
            <View
              style={[
                styles.quickIconWrap,
                { backgroundColor: colors.transferSoft },
              ]}
            >
              <ArrowLeftRight size={18} color={colors.transfer} />
            </View>
            <Text style={[styles.quickLabel, { color: colors.text }]}>
              Transfer
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/modals/import-messages')}
            style={[
              styles.quickBtn,
              { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
            ]}
          >
            <View
              style={[
                styles.quickIconWrap,
                { backgroundColor: colors.accentGoldSoft },
              ]}
            >
              <ScanSearch size={18} color={colors.accentGold} />
            </View>
            <Text style={[styles.quickLabel, { color: colors.text }]}>
              SMS Sync
            </Text>
          </Pressable>
        </View>

        {/* Review Queue Banner */}
        {reviewCount > 0 && (
          <Pressable
            onPress={() => router.push('/modals/review-queue')}
            style={[
              styles.reviewBanner,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warning,
              },
            ]}
          >
            <AlertCircle size={18} color={colors.warning} />
            <Text style={[styles.reviewBannerText, { color: colors.text }]}>
              {reviewCount}{' '}
              {reviewCount === 1
                ? 'parsed alert needs review'
                : 'parsed alerts need review'}
            </Text>
            <Text style={[styles.reviewBannerAction, { color: colors.warning }]}>
              Review →
            </Text>
          </Pressable>
        )}

        {/* Accounts & E-Wallets Strip */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Accounts & Wallets
          </Text>
          <Text style={[styles.sectionMeta, { color: colors.textSecondary }]}>
            Total:{' '}
            {formatNpr(totalNetBalancePaisa, {
              trimZeroDecimals: true,
              nepaliDigits,
            })}
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.accountsStrip}
        >
          {accounts.map((acc) => {
            const AccIcon =
              acc.type === 'BANK'
                ? Landmark
                : acc.type === 'EWALLET'
                  ? Smartphone
                  : Wallet;
            return (
              <Pressable
                key={acc.id}
                onPress={() => router.push('/(tabs)/budgets')}
                style={[
                  styles.accountCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.borderSubtle,
                  },
                ]}
              >
                <View style={styles.accCardTop}>
                  <View
                    style={[
                      styles.accBadge,
                      { backgroundColor: `${acc.color}1C` },
                    ]}
                  >
                    <AccIcon size={16} color={acc.color} />
                  </View>
                  <Text
                    style={[styles.accTypeTag, { color: colors.textMuted }]}
                  >
                    {acc.type === 'EWALLET' ? 'Wallet' : acc.type}
                  </Text>
                </View>
                <Text
                  style={[styles.accName, { color: colors.text }]}
                  numberOfLines={1}
                >
                  {acc.name}
                </Text>
                <Text
                  style={[styles.accBalance, { color: colors.text }]}
                  numberOfLines={1}
                >
                  {formatNpr(acc.balancePaisa, {
                    trimZeroDecimals: true,
                    nepaliDigits,
                  })}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Gain vs Expenditure Visual Comparison */}
        {(summary.totalGainPaisa > 0 || summary.totalExpenditurePaisa > 0) && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Gain vs. Expenditure
            </Text>

            <View style={styles.barGroup}>
              <View style={styles.barLabelRow}>
                <Text style={[styles.barLabel, { color: colors.textSecondary }]}>
                  Gain (Income)
                </Text>
                <Text style={[styles.barValue, { color: colors.gain }]}>
                  {formatNpr(summary.totalGainPaisa, {
                    trimZeroDecimals: true,
                    nepaliDigits,
                  })}
                </Text>
              </View>
              <View
                style={[
                  styles.barTrack,
                  { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${Math.max(gainBarPct, 2)}%`,
                      backgroundColor: colors.gain,
                    },
                  ]}
                />
              </View>
            </View>

            <View style={styles.barGroup}>
              <View style={styles.barLabelRow}>
                <Text style={[styles.barLabel, { color: colors.textSecondary }]}>
                  Expenditure
                </Text>
                <Text style={[styles.barValue, { color: colors.expense }]}>
                  {formatNpr(summary.totalExpenditurePaisa, {
                    trimZeroDecimals: true,
                    nepaliDigits,
                  })}
                </Text>
              </View>
              <View
                style={[
                  styles.barTrack,
                  { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${Math.max(expenseBarPct, 2)}%`,
                      backgroundColor: colors.expense,
                    },
                  ]}
                />
              </View>
            </View>
          </View>
        )}

        {/* Top Spending Categories */}
        {expenseBreakdown.length > 0 && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Top Expenditure Categories
            </Text>
            <View style={styles.catList}>
              {expenseBreakdown.map((item) => (
                <View key={item.categoryId} style={styles.catRow}>
                  <View style={styles.catLabelRow}>
                    <View style={styles.catDotWrap}>
                      <View
                        style={[
                          styles.catDot,
                          { backgroundColor: item.color },
                        ]}
                      />
                      <Text
                        style={[styles.catName, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {item.categoryName}
                      </Text>
                    </View>
                    <Text style={[styles.catAmt, { color: colors.text }]}>
                      {formatNpr(item.totalPaisa, {
                        trimZeroDecimals: true,
                        nepaliDigits,
                      })}{' '}
                      <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                        ({item.percentage}%)
                      </Text>
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.catBarTrack,
                      { backgroundColor: colors.surfaceMuted },
                    ]}
                  >
                    <View
                      style={[
                        styles.catBarFill,
                        {
                          width: `${Math.max(item.percentage, 3)}%`,
                          backgroundColor: item.color,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Recent Activity or Empty State */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Activity in {bounds.shortLabel}
          </Text>
          {transactions.length > 0 && (
            <Pressable onPress={() => router.push('/(tabs)/transactions')}>
              <Text style={[styles.seeAll, { color: colors.primary }]}>
                See all ({transactions.length})
              </Text>
            </Pressable>
          )}
        </View>

        {transactions.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderSubtle,
              },
            ]}
          >
            <Sparkles size={28} color={colors.accentGold} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              No entries in {bounds.label}
            </Text>
            <Text style={[styles.emptyDesc, { color: colors.textSecondary }]}>
              Record your first expense or gain manually, or load anonymized
              Nepali bank & eSewa demo data to preview your analytics.
            </Text>
            <View style={styles.emptyActions}>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/modals/add-transaction',
                    params: { initialType: 'EXPENSE' },
                  })
                }
                style={[
                  styles.primaryBtn,
                  { backgroundColor: colors.primary },
                ]}
              >
                <Text style={styles.primaryBtnText}>+ Add Entry</Text>
              </Pressable>
              <Pressable
                onPress={handleLoadDemo}
                style={[
                  styles.secondaryBtn,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  style={[styles.secondaryBtnText, { color: colors.text }]}
                >
                  Load Nepali Demo
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.txList}>
            {transactions.slice(0, 6).map((tx) => (
              <TransactionRow key={tx.id} tx={tx} onPress={handleInspectTx} />
            ))}
          </View>
        )}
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
    paddingBottom: 36,
    gap: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  brandName: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  offlineBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  offlineSub: {
    fontSize: 11,
    fontWeight: '600',
  },
  heroCard: {
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.lg,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  heroNetAmount: {
    fontSize: 28,
    fontWeight: '800',
    marginTop: 4,
    letterSpacing: -0.5,
  },
  savingsPill: {
    backgroundColor: 'rgba(251, 191, 36, 0.2)',
    borderColor: 'rgba(251, 191, 36, 0.45)',
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  savingsPillText: {
    color: '#FDE68A',
    fontSize: 11,
    fontWeight: '700',
  },
  heroSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: RADIUS.lg,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  heroStatBox: {
    flex: 1,
    gap: 4,
  },
  heroStatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  heroStatLabel: {
    color: '#D1FAE5',
    fontSize: 12,
    fontWeight: '600',
  },
  heroStatValue: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  heroDivider: {
    width: 1,
    height: 34,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    marginHorizontal: 12,
  },
  transferFoot: {
    color: '#A7F3D0',
    fontSize: 11,
    textAlign: 'center',
    opacity: 0.9,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 10,
  },
  quickBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: 6,
  },
  quickIconWrap: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  reviewBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  reviewBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  reviewBannerAction: {
    fontSize: 12,
    fontWeight: '800',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  sectionMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  seeAll: {
    fontSize: 13,
    fontWeight: '700',
  },
  accountsStrip: {
    gap: 10,
    paddingRight: 8,
  },
  accountCard: {
    width: 152,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 13,
    gap: 6,
  },
  accCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  accBadge: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accTypeTag: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  accName: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  accBalance: {
    fontSize: 15,
    fontWeight: '800',
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  barGroup: {
    gap: 6,
  },
  barLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  barLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  barValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  barTrack: {
    height: 10,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: RADIUS.full,
  },
  catList: {
    gap: 12,
  },
  catRow: {
    gap: 5,
  },
  catLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  catDotWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  catDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  catName: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  catAmt: {
    fontSize: 13,
    fontWeight: '700',
  },
  catBarTrack: {
    height: 7,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  catBarFill: {
    height: '100%',
    borderRadius: RADIUS.full,
  },
  txList: {
    gap: 8,
  },
  emptyCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: SPACING.xxl,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptyDesc: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  emptyActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  primaryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});

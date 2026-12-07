import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Landmark,
  Plus,
  Smartphone,
  Trash2,
  Wallet,
} from 'lucide-react-native';
import {
  CalendarModeToggle,
  MonthPeriodBar,
} from '@/components/CalendarToggle';
import { CategoryIcon } from '@/components/CategoryIcon';
import {
  deleteAccount,
  deleteBudget,
  getAccounts,
  getBudgetsWithSpent,
  getCategories,
  upsertBudget,
} from '@/db/repository';
import type { AccountRecord, BudgetStatus } from '@/db/types';
import { getMonthBoundsUtc } from '@/features/calendar/bsCalendar';
import { formatNpr, parseAmountToPaisa } from '@/features/finance/currency';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING } from '@/theme/theme';

export default function BudgetsScreen() {
  const { colors } = usePaisaPalTheme();
  const calendarMode = usePaisaPalStore((s) => s.calendarMode);
  const nepaliDigits = usePaisaPalStore((s) => s.nepaliDigits);
  const activePeriod = usePaisaPalStore((s) => s.activePeriod);
  const revision = usePaisaPalStore((s) => s.revision);
  const bumpRevision = usePaisaPalStore((s) => s.bumpRevision);

  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [selectedCatId, setSelectedCatId] = useState('cat-food');
  const [budgetAmountInput, setBudgetAmountInput] = useState('');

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

  const expenseCategories = useMemo(() => {
    void revision;
    return getCategories('EXPENSE');
  }, [revision]);

  const budgets = useMemo(() => {
    void revision;
    return getBudgetsWithSpent(
      calendarMode,
      activePeriod.year,
      activePeriod.month
    );
  }, [calendarMode, activePeriod.year, activePeriod.month, revision]);

  const totalNetBalancePaisa = useMemo(
    () => accounts.reduce((sum, a) => sum + a.balancePaisa, 0),
    [accounts]
  );

  const handleSaveBudget = () => {
    const paisa = parseAmountToPaisa(budgetAmountInput);
    if (!paisa || paisa <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a positive NPR budget limit.');
      return;
    }
    upsertBudget(selectedCatId, paisa, calendarMode);
    setBudgetAmountInput('');
    setBudgetModalOpen(false);
    bumpRevision();
  };

  const handleDeleteAccount = (acc: AccountRecord) => {
    if (accounts.length <= 1) {
      Alert.alert('Cannot Remove', 'Keep at least one active account.');
      return;
    }
    Alert.alert(
      `Remove ${acc.name}?`,
      'Deleting this account also removes transactions linked to it.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteAccount(acc.id);
            bumpRevision();
          },
        },
      ]
    );
  };

  const handleDeleteBudget = (b: BudgetStatus) => {
    Alert.alert(`Remove ${b.categoryName} budget?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          deleteBudget(b.id);
          bumpRevision();
        },
      },
    ]);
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
        <View style={styles.header}>
          <Text style={[styles.screenTitle, { color: colors.text }]}>
            Vaults & Budgets
          </Text>
          <CalendarModeToggle />
        </View>

        {/* Total Balance Card */}
        <View style={[styles.netCard, { backgroundColor: colors.heroBg }]}>
          <Text style={[styles.netLabel, { color: colors.heroTextMuted }]}>
            COMBINED NET BALANCE
          </Text>
          <Text style={[styles.netAmount, { color: colors.heroText }]}>
            {formatNpr(totalNetBalancePaisa, {
              trimZeroDecimals: true,
              nepaliDigits,
            })}
          </Text>
          <Text style={[styles.netSub, { color: colors.heroTextMuted }]}>
            Across {accounts.length} active{' '}
            {accounts.length === 1 ? 'vault' : 'vaults'} (Banks, E-Wallets &
            Cash)
          </Text>
        </View>

        {/* Accounts List */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Your Banks & E-Wallets
          </Text>
          <Pressable
            onPress={() => router.push('/modals/add-account')}
            style={[styles.inlineBtn, { backgroundColor: colors.primarySoft }]}
          >
            <Plus size={14} color={colors.primary} />
            <Text style={[styles.inlineBtnText, { color: colors.primary }]}>
              Add Vault
            </Text>
          </Pressable>
        </View>

        <View style={styles.listGap}>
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
                onLongPress={() => handleDeleteAccount(acc)}
                style={[
                  styles.accRow,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.borderSubtle,
                  },
                ]}
              >
                <View
                  style={[
                    styles.accIconBox,
                    { backgroundColor: `${acc.color}1C` },
                  ]}
                >
                  <AccIcon size={20} color={acc.color} />
                </View>

                <View style={styles.accInfo}>
                  <Text style={[styles.accName, { color: colors.text }]}>
                    {acc.name}
                  </Text>
                  <Text style={[styles.accMeta, { color: colors.textMuted }]}>
                    {acc.type === 'EWALLET' ? 'E-Wallet' : acc.type}
                    {acc.maskedNumber ? ` • •••• ${acc.maskedNumber}` : ''}
                  </Text>
                </View>

                <Text style={[styles.accBal, { color: colors.text }]}>
                  {formatNpr(acc.balancePaisa, {
                    trimZeroDecimals: true,
                    nepaliDigits,
                  })}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Monthly Budgets Header */}
        <View style={[styles.sectionHeader, { marginTop: 10 }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Monthly Budgets ({bounds.shortLabel})
          </Text>
          <Pressable
            onPress={() => setBudgetModalOpen(true)}
            style={[styles.inlineBtn, { backgroundColor: colors.accentGoldSoft }]}
          >
            <Plus size={14} color={colors.accentGold} />
            <Text style={[styles.inlineBtnText, { color: colors.accentGold }]}>
              Set Budget
            </Text>
          </Pressable>
        </View>

        <MonthPeriodBar />

        {budgets.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              No category budgets yet. Set monthly spending limits synced to
              your {calendarMode === 'BS' ? 'Bikram Sambat' : 'Gregorian'}{' '}
              month.
            </Text>
          </View>
        ) : (
          <View style={styles.listGap}>
            {budgets.map((b) => {
              const barColor =
                b.usedPct >= 100
                  ? colors.expense
                  : b.usedPct >= b.alertThresholdPct
                    ? colors.warning
                    : colors.gain;
              const clampedPct = Math.min(b.usedPct, 100);
              return (
                <View
                  key={b.id}
                  style={[
                    styles.budgetCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.borderSubtle,
                    },
                  ]}
                >
                  <View style={styles.budgetTop}>
                    <View style={styles.budgetTitleRow}>
                      <CategoryIcon
                        icon={b.categoryIcon}
                        color={b.categoryColor}
                        size={16}
                        containerSize={34}
                      />
                      <View>
                        <Text
                          style={[styles.budgetCat, { color: colors.text }]}
                        >
                          {b.categoryName}
                        </Text>
                        <Text
                          style={[
                            styles.budgetSub,
                            { color: colors.textMuted },
                          ]}
                        >
                          {b.remainingPaisa >= 0
                            ? `${formatNpr(b.remainingPaisa, { trimZeroDecimals: true, nepaliDigits })} left`
                            : `Over by ${formatNpr(Math.abs(b.remainingPaisa), { trimZeroDecimals: true, nepaliDigits })}`}
                        </Text>
                      </View>
                    </View>

                    <Pressable
                      onPress={() => handleDeleteBudget(b)}
                      hitSlop={8}
                    >
                      <Trash2 size={16} color={colors.textMuted} />
                    </Pressable>
                  </View>

                  <View
                    style={[
                      styles.progressTrack,
                      { backgroundColor: colors.surfaceMuted },
                    ]}
                  >
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.max(clampedPct, 2)}%`,
                          backgroundColor: barColor,
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.budgetFoot}>
                    <Text style={[styles.budgetSpent, { color: barColor }]}>
                      {formatNpr(b.spentPaisa, {
                        trimZeroDecimals: true,
                        nepaliDigits,
                      })}{' '}
                      ({b.usedPct}%)
                    </Text>
                    <Text
                      style={[
                        styles.budgetLimit,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Limit:{' '}
                      {formatNpr(b.amountPaisa, {
                        trimZeroDecimals: true,
                        nepaliDigits,
                      })}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Set Budget Modal */}
      <Modal
        visible={budgetModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setBudgetModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Set Monthly Budget ({calendarMode})
            </Text>

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Category
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.catPickRow}
            >
              {expenseCategories.map((cat) => {
                const active = selectedCatId === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setSelectedCatId(cat.id)}
                    style={[
                      styles.catPickChip,
                      {
                        backgroundColor: active
                          ? colors.primary
                          : colors.surfaceMuted,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.catPickText,
                        { color: active ? '#FFFFFF' : colors.text },
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Monthly Limit (NPR)
            </Text>
            <TextInput
              value={budgetAmountInput}
              onChangeText={setBudgetAmountInput}
              placeholder="e.g. 10,000"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              style={[
                styles.input,
                {
                  backgroundColor: colors.surfaceMuted,
                  color: colors.text,
                  borderColor: colors.border,
                },
              ]}
            />

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setBudgetModalOpen(false)}
                style={[
                  styles.modalBtn,
                  { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <Text style={[styles.modalBtnText, { color: colors.text }]}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSaveBudget}
                style={[styles.modalBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.modalBtnText, { color: '#FFFFFF' }]}>
                  Save Budget
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
    gap: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  netCard: {
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: 4,
  },
  netLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  netAmount: {
    fontSize: 28,
    fontWeight: '800',
  },
  netSub: {
    fontSize: 12,
    marginTop: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  inlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  inlineBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  listGap: {
    gap: 10,
  },
  accRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: 12,
  },
  accIconBox: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accInfo: {
    flex: 1,
    gap: 2,
  },
  accName: {
    fontSize: 15,
    fontWeight: '700',
  },
  accMeta: {
    fontSize: 12,
  },
  accBal: {
    fontSize: 15,
    fontWeight: '800',
  },
  emptyCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  budgetCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  budgetTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  budgetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  budgetCat: {
    fontSize: 14,
    fontWeight: '700',
  },
  budgetSub: {
    fontSize: 12,
  },
  progressTrack: {
    height: 9,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: RADIUS.full,
  },
  budgetFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  budgetSpent: {
    fontSize: 12,
    fontWeight: '700',
  },
  budgetLimit: {
    fontSize: 12,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderTopWidth: 1,
    padding: SPACING.xl,
    gap: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  catPickRow: {
    gap: 8,
    paddingVertical: 4,
  },
  catPickChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  catPickText: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    height: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 16,
    fontWeight: '700',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  modalBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 13,
    borderRadius: RADIUS.md,
  },
  modalBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});

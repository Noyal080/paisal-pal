import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ChevronRight,
  Landmark,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
  Wallet,
  X,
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
  updateAccount,
  upsertBudget,
} from '@/db/repository';
import type { AccountRecord, BudgetStatus } from '@/db/types';
import { getMonthBoundsUtc } from '@/features/calendar/bsCalendar';
import { computeBudgetAlerts } from '@/features/finance/analytics';
import {
  formatNpr,
  paisaToNpr,
  parseAmountToPaisa,
} from '@/features/finance/currency';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING } from '@/theme/theme';

const THRESHOLD_PRESETS = [70, 80, 90, 95] as const;

export default function BudgetsScreen() {
  const { colors } = usePaisaPalTheme();
  const calendarMode = usePaisaPalStore((s) => s.calendarMode);
  const nepaliDigits = usePaisaPalStore((s) => s.nepaliDigits);
  const activePeriod = usePaisaPalStore((s) => s.activePeriod);
  const revision = usePaisaPalStore((s) => s.revision);
  const bumpRevision = usePaisaPalStore((s) => s.bumpRevision);

  // Budget create/edit modal state
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [selectedCatId, setSelectedCatId] = useState('cat-food');
  const [budgetAmountInput, setBudgetAmountInput] = useState('');
  const [alertThresholdPct, setAlertThresholdPct] = useState<number>(80);

  // Account edit modal state
  const [editingAccount, setEditingAccount] = useState<AccountRecord | null>(
    null
  );
  const [accNameInput, setAccNameInput] = useState('');
  const [accBalanceInput, setAccBalanceInput] = useState('');
  const [accMaskedInput, setAccMaskedInput] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const bounds = useMemo(
    () =>
      getMonthBoundsUtc(calendarMode, activePeriod.year, activePeriod.month, {
        nepaliDigits,
      }),
    [calendarMode, activePeriod.year, activePeriod.month, nepaliDigits]
  );

  const allAccounts = useMemo(() => {
    void revision;
    return getAccounts(true);
  }, [revision]);

  const accounts = useMemo(
    () => allAccounts.filter((a) => !a.isArchived),
    [allAccounts]
  );

  const archivedAccounts = useMemo(
    () => allAccounts.filter((a) => a.isArchived),
    [allAccounts]
  );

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

  const budgetAlerts = useMemo(() => computeBudgetAlerts(budgets), [budgets]);

  const totalNetBalancePaisa = useMemo(
    () => accounts.reduce((sum, a) => sum + a.balancePaisa, 0),
    [accounts]
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    const startedAt = Date.now();
    bumpRevision();
    const elapsed = Date.now() - startedAt;
    if (elapsed < 220) {
      await new Promise((resolve) => setTimeout(resolve, 220 - elapsed));
    }
    setRefreshing(false);
  }, [bumpRevision]);

  const openNewBudgetModal = () => {
    setSelectedCatId(expenseCategories[0]?.id ?? 'cat-food');
    setBudgetAmountInput('');
    setAlertThresholdPct(80);
    setBudgetModalOpen(true);
  };

  const openEditBudgetModal = (b: BudgetStatus) => {
    setSelectedCatId(b.categoryId);
    const npr = paisaToNpr(b.amountPaisa);
    setBudgetAmountInput(Number.isInteger(npr) ? String(npr) : npr.toFixed(2));
    setAlertThresholdPct(b.alertThresholdPct);
    setBudgetModalOpen(true);
  };

  const handleSaveBudget = () => {
    const paisa = parseAmountToPaisa(budgetAmountInput);
    if (!paisa || paisa <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a positive NPR budget limit.');
      return;
    }
    upsertBudget(selectedCatId, paisa, calendarMode, alertThresholdPct);
    setBudgetAmountInput('');
    setBudgetModalOpen(false);
    bumpRevision();
  };

  const openEditAccountModal = (acc: AccountRecord) => {
    setEditingAccount(acc);
    setAccNameInput(acc.name);
    const npr = paisaToNpr(acc.balancePaisa);
    setAccBalanceInput(Number.isInteger(npr) ? String(npr) : npr.toFixed(2));
    setAccMaskedInput(acc.maskedNumber ?? '');
  };

  const handleSaveAccount = () => {
    if (!editingAccount) return;
    const trimmedName = accNameInput.trim();
    if (!trimmedName) {
      Alert.alert('Missing Name', 'Please enter a vault name.');
      return;
    }
    const parsedBalance = parseAmountToPaisa(accBalanceInput);
    if (parsedBalance === null) {
      Alert.alert('Invalid Balance', 'Enter a valid NPR balance amount.');
      return;
    }
    updateAccount(editingAccount.id, {
      name: trimmedName,
      balancePaisa: parsedBalance,
      maskedNumber: accMaskedInput.trim() || null,
    });
    setEditingAccount(null);
    bumpRevision();
  };

  const handleToggleArchiveAccount = (acc: AccountRecord) => {
    if (!acc.isArchived && accounts.length <= 1) {
      Alert.alert('Cannot Archive', 'Keep at least one active vault.');
      return;
    }
    updateAccount(acc.id, { isArchived: !acc.isArchived });
    setEditingAccount(null);
    bumpRevision();
  };

  const handleDeleteAccount = (acc: AccountRecord) => {
    if (!acc.isArchived && accounts.length <= 1) {
      Alert.alert('Cannot Remove', 'Keep at least one active account.');
      return;
    }
    Alert.alert(
      `Remove ${acc.name}?`,
      'Deleting this account also removes transactions linked to it. Consider archiving instead to preserve history.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteAccount(acc.id);
            setEditingAccount(null);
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
        alwaysBounceVertical
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        <View style={styles.header}>
          <Text style={[styles.screenTitle, { color: colors.text }]}>
            Vaults &amp; Budgets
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
            {accounts.length === 1 ? 'vault' : 'vaults'} (Banks, E-Wallets &amp;
            Cash)
          </Text>
        </View>

        {/* Accounts List */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Your Banks &amp; E-Wallets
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
                onPress={() => openEditAccountModal(acc)}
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

                <View style={styles.accRight}>
                  <Text style={[styles.accBal, { color: colors.text }]}>
                    {formatNpr(acc.balancePaisa, {
                      trimZeroDecimals: true,
                      nepaliDigits,
                    })}
                  </Text>
                  <ChevronRight size={15} color={colors.textMuted} />
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Archived Vaults Toggle */}
        {archivedAccounts.length > 0 && (
          <View style={styles.archivedWrap}>
            <Pressable
              onPress={() => setShowArchived((prev) => !prev)}
              style={styles.archivedToggle}
            >
              <Archive size={14} color={colors.textMuted} />
              <Text
                style={[styles.archivedToggleText, { color: colors.textMuted }]}
              >
                {showArchived ? 'Hide' : 'Show'} archived vaults (
                {archivedAccounts.length})
              </Text>
            </Pressable>

            {showArchived && (
              <View style={styles.listGap}>
                {archivedAccounts.map((acc) => (
                  <View
                    key={acc.id}
                    style={[
                      styles.accRow,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.borderSubtle,
                        opacity: 0.85,
                      },
                    ]}
                  >
                    <View style={styles.accInfo}>
                      <Text style={[styles.accName, { color: colors.text }]}>
                        {acc.name}
                      </Text>
                      <Text
                        style={[styles.accMeta, { color: colors.textMuted }]}
                      >
                        Archived •{' '}
                        {formatNpr(acc.balancePaisa, {
                          trimZeroDecimals: true,
                          nepaliDigits,
                        })}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => handleToggleArchiveAccount(acc)}
                      style={[
                        styles.restoreBtn,
                        { backgroundColor: colors.primarySoft },
                      ]}
                    >
                      <ArchiveRestore size={14} color={colors.primary} />
                      <Text
                        style={[
                          styles.restoreBtnText,
                          { color: colors.primary },
                        ]}
                      >
                        Restore
                      </Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Monthly Budgets Header */}
        <View style={[styles.sectionHeader, { marginTop: 10 }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Monthly Budgets ({bounds.shortLabel})
          </Text>
          <Pressable
            onPress={openNewBudgetModal}
            style={[styles.inlineBtn, { backgroundColor: colors.accentGoldSoft }]}
          >
            <Plus size={14} color={colors.accentGold} />
            <Text style={[styles.inlineBtnText, { color: colors.accentGold }]}>
              Set Budget
            </Text>
          </Pressable>
        </View>

        <MonthPeriodBar />

        {/* Budget Threshold Alerts Card */}
        {budgetAlerts.totalAlerts > 0 && (
          <View
            style={[
              styles.alertCard,
              {
                backgroundColor:
                  budgetAlerts.exceeded.length > 0
                    ? colors.expenseSoft
                    : colors.warningSoft,
                borderColor:
                  budgetAlerts.exceeded.length > 0
                    ? colors.expense
                    : colors.warning,
              },
            ]}
          >
            <View style={styles.alertHeader}>
              <AlertTriangle
                size={16}
                color={
                  budgetAlerts.exceeded.length > 0
                    ? colors.expense
                    : colors.warning
                }
              />
              <Text style={[styles.alertTitle, { color: colors.text }]}>
                {budgetAlerts.exceeded.length > 0
                  ? `${budgetAlerts.exceeded.length} ${budgetAlerts.exceeded.length === 1 ? 'budget exceeded' : 'budgets exceeded'}`
                  : `${budgetAlerts.warning.length} ${budgetAlerts.warning.length === 1 ? 'budget nearing limit' : 'budgets nearing limit'}`}
              </Text>
            </View>
            <View style={styles.alertList}>
              {[...budgetAlerts.exceeded, ...budgetAlerts.warning].map((b) => (
                <Text
                  key={b.id}
                  style={[styles.alertItem, { color: colors.textSecondary }]}
                >
                  • {b.categoryName}: {b.usedPct}% used (
                  {b.remainingPaisa >= 0
                    ? `${formatNpr(b.remainingPaisa, { trimZeroDecimals: true, nepaliDigits })} left`
                    : `over by ${formatNpr(Math.abs(b.remainingPaisa), { trimZeroDecimals: true, nepaliDigits })}`}
                  )
                </Text>
              ))}
            </View>
          </View>
        )}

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
              const isExceeded = b.usedPct >= 100;
              const isWarning = !isExceeded && b.usedPct >= b.alertThresholdPct;
              const barColor = isExceeded
                ? colors.expense
                : isWarning
                  ? colors.warning
                  : colors.gain;
              const statusBg = isExceeded
                ? colors.expenseSoft
                : isWarning
                  ? colors.warningSoft
                  : colors.gainSoft;
              const statusLabel = isExceeded
                ? 'Over limit'
                : isWarning
                  ? `≥${b.alertThresholdPct}% alert`
                  : 'On track';
              const clampedPct = Math.min(b.usedPct, 100);
              return (
                <Pressable
                  key={b.id}
                  onPress={() => openEditBudgetModal(b)}
                  style={[
                    styles.budgetCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: isExceeded
                        ? colors.expense
                        : isWarning
                          ? colors.warning
                          : colors.borderSubtle,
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
                      <View style={styles.budgetMetaCol}>
                        <View style={styles.budgetNameRow}>
                          <Text
                            style={[styles.budgetCat, { color: colors.text }]}
                            numberOfLines={1}
                          >
                            {b.categoryName}
                          </Text>
                          <View
                            style={[
                              styles.statusPill,
                              { backgroundColor: statusBg },
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusPillText,
                                { color: barColor },
                              ]}
                            >
                              {statusLabel}
                            </Text>
                          </View>
                        </View>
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

                    <View style={styles.budgetActions}>
                      <Pressable
                        onPress={() => openEditBudgetModal(b)}
                        hitSlop={8}
                        accessibilityLabel={`Edit ${b.categoryName} budget`}
                      >
                        <Pencil size={15} color={colors.textMuted} />
                      </Pressable>
                      <Pressable
                        onPress={() => handleDeleteBudget(b)}
                        hitSlop={8}
                        accessibilityLabel={`Delete ${b.categoryName} budget`}
                      >
                        <Trash2 size={15} color={colors.textMuted} />
                      </Pressable>
                    </View>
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
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Set / Edit Budget Modal */}
      <Modal
        visible={budgetModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setBudgetModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Set Monthly Budget ({calendarMode})
              </Text>
              <Pressable onPress={() => setBudgetModalOpen(false)} hitSlop={8}>
                <X size={19} color={colors.textMuted} />
              </Pressable>
            </View>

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

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Alert Threshold
            </Text>
            <View style={styles.thresholdRow}>
              {THRESHOLD_PRESETS.map((pct) => {
                const active = alertThresholdPct === pct;
                return (
                  <Pressable
                    key={pct}
                    onPress={() => setAlertThresholdPct(pct)}
                    style={[
                      styles.thresholdChip,
                      {
                        backgroundColor: active
                          ? colors.warningSoft
                          : colors.surfaceMuted,
                        borderColor: active
                          ? colors.warning
                          : colors.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.thresholdText,
                        { color: active ? colors.warning : colors.textSecondary },
                      ]}
                    >
                      {pct}%
                    </Text>
                  </Pressable>
                );
              })}
            </View>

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
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit Vault Modal (Rename, Adjust Balance, Archive, Delete) */}
      <Modal
        visible={editingAccount !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingAccount(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          {editingAccount && (
            <View
              style={[
                styles.modalSheet,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.modalHeader}>
                <View>
                  <Text style={[styles.modalTitle, { color: colors.text }]}>
                    Manage Vault
                  </Text>
                  <Text style={[styles.modalSub, { color: colors.textMuted }]}>
                    {editingAccount.type === 'EWALLET'
                      ? 'E-Wallet'
                      : editingAccount.type}{' '}
                    • {editingAccount.providerCode}
                  </Text>
                </View>
                <Pressable onPress={() => setEditingAccount(null)} hitSlop={8}>
                  <X size={19} color={colors.textMuted} />
                </Pressable>
              </View>

              <Text
                style={[styles.fieldLabel, { color: colors.textSecondary }]}
              >
                Vault Name
              </Text>
              <TextInput
                value={accNameInput}
                onChangeText={setAccNameInput}
                placeholder="e.g. Nabil Bank Salary"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surfaceMuted,
                    color: colors.text,
                    borderColor: colors.border,
                  },
                ]}
              />

              <Text
                style={[styles.fieldLabel, { color: colors.textSecondary }]}
              >
                Current Balance (NPR)
              </Text>
              <TextInput
                value={accBalanceInput}
                onChangeText={setAccBalanceInput}
                placeholder="0"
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

              <Text
                style={[styles.fieldLabel, { color: colors.textSecondary }]}
              >
                Masked Account / Mobile Suffix (Optional)
              </Text>
              <TextInput
                value={accMaskedInput}
                onChangeText={setAccMaskedInput}
                placeholder="e.g. 4821"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surfaceMuted,
                    color: colors.text,
                    borderColor: colors.border,
                  },
                ]}
              />

              <View style={styles.vaultSecondaryRow}>
                <Pressable
                  onPress={() => handleToggleArchiveAccount(editingAccount)}
                  style={[
                    styles.vaultSecondaryBtn,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.borderSubtle,
                    },
                  ]}
                >
                  <Archive size={15} color={colors.textSecondary} />
                  <Text
                    style={[
                      styles.vaultSecondaryText,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Archive Vault
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => handleDeleteAccount(editingAccount)}
                  style={[
                    styles.vaultSecondaryBtn,
                    {
                      backgroundColor: colors.expenseSoft,
                      borderColor: colors.expense,
                    },
                  ]}
                >
                  <Trash2 size={15} color={colors.expense} />
                  <Text
                    style={[
                      styles.vaultSecondaryText,
                      { color: colors.expense },
                    ]}
                  >
                    Delete
                  </Text>
                </Pressable>
              </View>

              <View style={styles.modalActions}>
                <Pressable
                  onPress={() => setEditingAccount(null)}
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
                  onPress={handleSaveAccount}
                  style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={[styles.modalBtnText, { color: '#FFFFFF' }]}>
                    Save Vault
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </KeyboardAvoidingView>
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
    paddingBottom: 36,
    gap: 12,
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
    letterSpacing: -0.5,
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
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  inlineBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  listGap: {
    gap: 8,
  },
  accRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 13,
  },
  accIconBox: {
    width: 40,
    height: 40,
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
  accRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  accBal: {
    fontSize: 15,
    fontWeight: '800',
  },
  archivedWrap: {
    gap: 8,
  },
  archivedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingVertical: 2,
  },
  archivedToggleText: {
    fontSize: 12,
    fontWeight: '600',
  },
  restoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  restoreBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  alertCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  alertTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  alertList: {
    gap: 2,
    paddingLeft: 2,
  },
  alertItem: {
    fontSize: 12,
    fontWeight: '600',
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
    gap: 8,
  },
  budgetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  budgetMetaCol: {
    flex: 1,
    gap: 2,
  },
  budgetNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  budgetCat: {
    fontSize: 14,
    fontWeight: '700',
  },
  statusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  budgetSub: {
    fontSize: 12,
  },
  budgetActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
    alignItems: 'center',
  },
  budgetSpent: {
    fontSize: 13,
    fontWeight: '700',
  },
  budgetLimit: {
    fontSize: 12,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderWidth: 1,
    padding: SPACING.xl,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  modalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  catPickRow: {
    gap: 8,
  },
  catPickChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  catPickText: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    fontWeight: '600',
  },
  thresholdRow: {
    flexDirection: 'row',
    gap: 8,
  },
  thresholdChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  thresholdText: {
    fontSize: 13,
    fontWeight: '700',
  },
  vaultSecondaryRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  vaultSecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  vaultSecondaryText: {
    fontSize: 13,
    fontWeight: '700',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  modalBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: RADIUS.md,
  },
  modalBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});

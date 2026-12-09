import React, { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertCircle,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react-native';
import {
  CalendarModeToggle,
  MonthPeriodBar,
} from '@/components/CalendarToggle';
import { TransactionEditModal } from '@/components/TransactionEditModal';
import { TransactionRow } from '@/components/TransactionRow';
import {
  getAccounts,
  getCategories,
  getReviewQueueCount,
  getTransactionsInRange,
} from '@/db/repository';
import type { TransactionWithMeta } from '@/db/types';
import {
  formatDateForMode,
  formatDateKey,
  getMonthBoundsUtc,
} from '@/features/calendar/bsCalendar';
import {
  computeCashflowSummary,
  type TransactionSource,
  type TransactionType,
} from '@/features/finance/analytics';
import { formatNpr } from '@/features/finance/currency';
import { drainBufferedNotifications } from '@/features/parser/useAutoIngest';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING } from '@/theme/theme';

const TYPE_FILTERS: { key: TransactionType | 'ALL'; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'EXPENSE', label: 'Expenditure' },
  { key: 'INCOME', label: 'Gain' },
  { key: 'TRANSFER', label: 'Transfers' },
];

const SOURCE_FILTERS: { key: TransactionSource | 'ALL'; label: string }[] = [
  { key: 'ALL', label: 'All Sources' },
  { key: 'SMS', label: 'SMS' },
  { key: 'NOTIFICATION', label: 'Push' },
  { key: 'MANUAL', label: 'Manual' },
  { key: 'IMPORT', label: 'Import' },
];

export default function TransactionsScreen() {
  const { colors } = usePaisaPalTheme();
  const params = useLocalSearchParams<{ search?: string }>();
  const calendarMode = usePaisaPalStore((s) => s.calendarMode);
  const nepaliDigits = usePaisaPalStore((s) => s.nepaliDigits);
  const activePeriod = usePaisaPalStore((s) => s.activePeriod);
  const revision = usePaisaPalStore((s) => s.revision);
  const bumpRevision = usePaisaPalStore((s) => s.bumpRevision);

  const [typeFilter, setTypeFilter] = useState<TransactionType | 'ALL'>('ALL');
  const [accountFilter, setAccountFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<TransactionSource | 'ALL'>(
    'ALL'
  );
  const paramSearch =
    typeof params.search === 'string' ? params.search.trim() : '';
  const [search, setSearch] = useState(paramSearch);
  const [lastParamSearch, setLastParamSearch] = useState(paramSearch);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionWithMeta | null>(null);

  if (paramSearch !== lastParamSearch) {
    setLastParamSearch(paramSearch);
    if (paramSearch.length > 0) {
      setSearch(paramSearch);
    }
  }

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

  const categories = useMemo(() => {
    void revision;
    if (typeFilter === 'EXPENSE' || typeFilter === 'INCOME') {
      return getCategories(typeFilter);
    }
    return getCategories();
  }, [typeFilter, revision]);

  const reviewCount = useMemo(() => {
    void revision;
    return getReviewQueueCount();
  }, [revision]);

  const transactions = useMemo(() => {
    void revision;
    return getTransactionsInRange(bounds.startMs, bounds.endMs, {
      type: typeFilter,
      accountId: accountFilter,
      categoryId: categoryFilter,
      source: sourceFilter,
      search,
    });
  }, [
    bounds.startMs,
    bounds.endMs,
    typeFilter,
    accountFilter,
    categoryFilter,
    sourceFilter,
    search,
    revision,
  ]);

  const filteredSummary = useMemo(
    () => computeCashflowSummary(transactions),
    [transactions]
  );

  const activeAdvancedFilterCount =
    (accountFilter !== 'ALL' ? 1 : 0) +
    (categoryFilter !== 'ALL' ? 1 : 0) +
    (sourceFilter !== 'ALL' ? 1 : 0);

  const hasAnyFilter =
    typeFilter !== 'ALL' ||
    activeAdvancedFilterCount > 0 ||
    search.trim().length > 0;

  const clearAllFilters = () => {
    setTypeFilter('ALL');
    setAccountFilter('ALL');
    setCategoryFilter('ALL');
    setSourceFilter('ALL');
    setSearch('');
  };

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    const startedAt = Date.now();
    try {
      drainBufferedNotifications();
      bumpRevision();
    } finally {
      const elapsed = Date.now() - startedAt;
      if (elapsed < 220) {
        await new Promise((resolve) => setTimeout(resolve, 220 - elapsed));
      }
      setRefreshing(false);
    }
  }, [bumpRevision]);

  const groupedSections = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        primaryLabel: string;
        secondaryLabel: string;
        items: TransactionWithMeta[];
      }
    >();

    for (const tx of transactions) {
      const key = formatDateKey(tx.occurredAt, calendarMode);
      const existing = map.get(key);
      if (existing) {
        existing.items.push(tx);
      } else {
        const otherMode = calendarMode === 'BS' ? 'AD' : 'BS';
        map.set(key, {
          key,
          primaryLabel: formatDateForMode(tx.occurredAt, calendarMode, {
            nepaliDigits,
          }),
          secondaryLabel: formatDateForMode(tx.occurredAt, otherMode, {
            compact: true,
            nepaliDigits,
          }),
          items: [tx],
        });
      }
    }

    return Array.from(map.values());
  }, [transactions, calendarMode, nepaliDigits]);

  const handleInspectTx = (tx: TransactionWithMeta) => {
    setEditingTx(tx);
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.background }]}
      edges={['top']}
    >
      <View style={styles.container}>
        <View style={styles.topHeader}>
          <View style={styles.titleCluster}>
            <Text style={[styles.screenTitle, { color: colors.text }]}>
              Ledger
            </Text>
            {reviewCount > 0 && (
              <Pressable
                onPress={() => router.push('/modals/review-queue')}
                style={[
                  styles.reviewPill,
                  {
                    backgroundColor: colors.warningSoft,
                    borderColor: colors.warning,
                  },
                ]}
              >
                <AlertCircle size={12} color={colors.warning} />
                <Text
                  style={[styles.reviewPillText, { color: colors.warning }]}
                >
                  {reviewCount} Review
                </Text>
              </Pressable>
            )}
          </View>
          <CalendarModeToggle />
        </View>

        <MonthPeriodBar />

        {/* Search + Filter Toggle Row */}
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
            ]}
          >
            <Search size={16} color={colors.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search merchant, bank, note..."
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, { color: colors.text }]}
            />
            {search.length > 0 && (
              <Pressable onPress={() => setSearch('')} hitSlop={8}>
                <X size={16} color={colors.textMuted} />
              </Pressable>
            )}
          </View>

          <Pressable
            onPress={() => setFiltersOpen((prev) => !prev)}
            style={[
              styles.filterToggleBtn,
              {
                backgroundColor:
                  filtersOpen || activeAdvancedFilterCount > 0
                    ? colors.primarySoft
                    : colors.surface,
                borderColor:
                  filtersOpen || activeAdvancedFilterCount > 0
                    ? colors.primary
                    : colors.borderSubtle,
              },
            ]}
            accessibilityLabel="Toggle advanced filters"
          >
            <SlidersHorizontal
              size={16}
              color={
                filtersOpen || activeAdvancedFilterCount > 0
                  ? colors.primary
                  : colors.textSecondary
              }
            />
            {activeAdvancedFilterCount > 0 && (
              <View
                style={[styles.filterBadge, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.filterBadgeText}>
                  {activeAdvancedFilterCount}
                </Text>
              </View>
            )}
          </Pressable>
        </View>

        {/* Type Filter Pills */}
        <View style={styles.filterRow}>
          {TYPE_FILTERS.map((item) => {
            const active = typeFilter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => {
                  setTypeFilter(item.key);
                  if (item.key === 'TRANSFER') {
                    setCategoryFilter('ALL');
                  }
                }}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.borderSubtle,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? '#FFFFFF' : colors.textSecondary },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Expandable Advanced Filters (Account, Category, Source) */}
        {filtersOpen && (
          <View
            style={[
              styles.filterDrawer,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderSubtle,
              },
            ]}
          >
            {/* Account Filter */}
            <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>
              ACCOUNT
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipStrip}
            >
              <Pressable
                onPress={() => setAccountFilter('ALL')}
                style={[
                  styles.accChip,
                  {
                    backgroundColor:
                      accountFilter === 'ALL'
                        ? colors.primarySoft
                        : colors.surfaceMuted,
                    borderColor:
                      accountFilter === 'ALL'
                        ? colors.primary
                        : colors.borderSubtle,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.accChipText,
                    {
                      color:
                        accountFilter === 'ALL'
                          ? colors.primary
                          : colors.textSecondary,
                    },
                  ]}
                >
                  All Accounts
                </Text>
              </Pressable>
              {accounts.map((acc) => {
                const active = accountFilter === acc.id;
                return (
                  <Pressable
                    key={acc.id}
                    onPress={() => setAccountFilter(acc.id)}
                    style={[
                      styles.accChip,
                      {
                        backgroundColor: active
                          ? colors.primarySoft
                          : colors.surfaceMuted,
                        borderColor: active
                          ? colors.primary
                          : colors.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.accChipText,
                        {
                          color: active ? colors.primary : colors.textSecondary,
                        },
                      ]}
                    >
                      {acc.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Category Filter */}
            {typeFilter !== 'TRANSFER' && (
              <>
                <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>
                  CATEGORY
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipStrip}
                >
                  <Pressable
                    onPress={() => setCategoryFilter('ALL')}
                    style={[
                      styles.accChip,
                      {
                        backgroundColor:
                          categoryFilter === 'ALL'
                            ? colors.primarySoft
                            : colors.surfaceMuted,
                        borderColor:
                          categoryFilter === 'ALL'
                            ? colors.primary
                            : colors.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.accChipText,
                        {
                          color:
                            categoryFilter === 'ALL'
                              ? colors.primary
                              : colors.textSecondary,
                        },
                      ]}
                    >
                      All Categories
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setCategoryFilter('UNCATEGORIZED')}
                    style={[
                      styles.accChip,
                      {
                        backgroundColor:
                          categoryFilter === 'UNCATEGORIZED'
                            ? colors.warningSoft
                            : colors.surfaceMuted,
                        borderColor:
                          categoryFilter === 'UNCATEGORIZED'
                            ? colors.warning
                            : colors.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.accChipText,
                        {
                          color:
                            categoryFilter === 'UNCATEGORIZED'
                              ? colors.warning
                              : colors.textSecondary,
                        },
                      ]}
                    >
                      Uncategorized
                    </Text>
                  </Pressable>
                  {categories.map((cat) => {
                    const active = categoryFilter === cat.id;
                    return (
                      <Pressable
                        key={cat.id}
                        onPress={() => setCategoryFilter(cat.id)}
                        style={[
                          styles.accChip,
                          {
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surfaceMuted,
                            borderColor: active
                              ? colors.primary
                              : colors.borderSubtle,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.catDot,
                            { backgroundColor: cat.color },
                          ]}
                        />
                        <Text
                          style={[
                            styles.accChipText,
                            {
                              color: active
                                ? colors.primary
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

            {/* Source Filter */}
            <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>
              SOURCE
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipStrip}
            >
              {SOURCE_FILTERS.map((src) => {
                const active = sourceFilter === src.key;
                return (
                  <Pressable
                    key={src.key}
                    onPress={() => setSourceFilter(src.key)}
                    style={[
                      styles.accChip,
                      {
                        backgroundColor: active
                          ? colors.primarySoft
                          : colors.surfaceMuted,
                        borderColor: active
                          ? colors.primary
                          : colors.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.accChipText,
                        {
                          color: active ? colors.primary : colors.textSecondary,
                        },
                      ]}
                    >
                      {src.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Filtered Totals Bar */}
        <View style={styles.summaryBar}>
          <Text style={[styles.summaryCount, { color: colors.textMuted }]}>
            {transactions.length}{' '}
            {transactions.length === 1 ? 'entry' : 'entries'}
          </Text>
          <View style={styles.summaryTotals}>
            {filteredSummary.totalGainPaisa > 0 && (
              <Text style={[styles.summaryVal, { color: colors.gain }]}>
                +
                {formatNpr(filteredSummary.totalGainPaisa, {
                  compact: true,
                  trimZeroDecimals: true,
                  nepaliDigits,
                })}
              </Text>
            )}
            {filteredSummary.totalExpenditurePaisa > 0 && (
              <Text style={[styles.summaryVal, { color: colors.expense }]}>
                -
                {formatNpr(filteredSummary.totalExpenditurePaisa, {
                  compact: true,
                  trimZeroDecimals: true,
                  nepaliDigits,
                })}
              </Text>
            )}
            {hasAnyFilter && (
              <Pressable onPress={clearAllFilters} hitSlop={6}>
                <Text style={[styles.clearText, { color: colors.primary }]}>
                  Clear
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Grouped Transaction Feed */}
        <ScrollView
          style={styles.listScroll}
          contentContainerStyle={styles.listContent}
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
          {groupedSections.length === 0 ? (
            <View
              style={[
                styles.emptyState,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                No matching transactions in {bounds.label}.
              </Text>
              {hasAnyFilter && (
                <Pressable
                  onPress={clearAllFilters}
                  style={[
                    styles.resetBtn,
                    { backgroundColor: colors.primarySoft },
                  ]}
                >
                  <Text style={[styles.resetBtnText, { color: colors.primary }]}>
                    Reset Filters
                  </Text>
                </Pressable>
              )}
            </View>
          ) : (
            groupedSections.map((section) => (
              <View key={section.key} style={styles.dayGroup}>
                <View style={styles.dayHeader}>
                  <Text
                    style={[styles.dayPrimary, { color: colors.textSecondary }]}
                  >
                    {section.primaryLabel}
                  </Text>
                  <Text
                    style={[styles.daySecondary, { color: colors.textMuted }]}
                  >
                    {section.secondaryLabel}
                  </Text>
                </View>
                <View style={styles.dayItems}>
                  {section.items.map((tx) => (
                    <TransactionRow
                      key={tx.id}
                      tx={tx}
                      showDate={false}
                      onPress={handleInspectTx}
                    />
                  ))}
                </View>
              </View>
            ))
          )}
        </ScrollView>

        {/* Floating Add Entry Button */}
        <Pressable
          onPress={() => router.push('/modals/add-transaction')}
          style={[styles.fab, { backgroundColor: colors.primary }]}
          accessibilityLabel="Add transaction"
        >
          <Plus size={24} color="#FFFFFF" />
        </Pressable>
      </View>

      <TransactionEditModal
        transaction={editingTx}
        visible={editingTx !== null}
        onClose={() => setEditingTx(null)}
        onSaved={bumpRevision}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    gap: 10,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  reviewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  reviewPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  filterToggleBtn: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  filterDrawer: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  drawerLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  chipStrip: {
    gap: 6,
    alignItems: 'center',
  },
  accChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  catDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  accChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  summaryCount: {
    fontSize: 12,
    fontWeight: '600',
  },
  summaryTotals: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  summaryVal: {
    fontSize: 12,
    fontWeight: '700',
  },
  clearText: {
    fontSize: 12,
    fontWeight: '700',
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 92,
    gap: 16,
  },
  dayGroup: {
    gap: 8,
  },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  dayPrimary: {
    fontSize: 13,
    fontWeight: '700',
  },
  daySecondary: {
    fontSize: 11,
    fontWeight: '600',
  },
  dayItems: {
    gap: 8,
  },
  emptyState: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
    marginTop: 8,
    gap: 12,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
  },
  resetBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  resetBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
});

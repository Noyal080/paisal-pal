import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Plus, Search, X } from 'lucide-react-native';
import {
  CalendarModeToggle,
  MonthPeriodBar,
} from '@/components/CalendarToggle';
import { TransactionRow } from '@/components/TransactionRow';
import {
  deleteTransaction,
  getAccounts,
  getTransactionsInRange,
} from '@/db/repository';
import type { TransactionWithMeta } from '@/db/types';
import {
  formatDateForMode,
  formatDateKey,
  getDualDateSummary,
  getMonthBoundsUtc,
} from '@/features/calendar/bsCalendar';
import type { TransactionType } from '@/features/finance/analytics';
import { formatNpr } from '@/features/finance/currency';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING } from '@/theme/theme';

const TYPE_FILTERS: { key: TransactionType | 'ALL'; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'EXPENSE', label: 'Expenditure' },
  { key: 'INCOME', label: 'Gain' },
  { key: 'TRANSFER', label: 'Transfers' },
];

export default function TransactionsScreen() {
  const { colors } = usePaisaPalTheme();
  const calendarMode = usePaisaPalStore((s) => s.calendarMode);
  const nepaliDigits = usePaisaPalStore((s) => s.nepaliDigits);
  const activePeriod = usePaisaPalStore((s) => s.activePeriod);
  const revision = usePaisaPalStore((s) => s.revision);
  const bumpRevision = usePaisaPalStore((s) => s.bumpRevision);

  const [typeFilter, setTypeFilter] = useState<TransactionType | 'ALL'>('ALL');
  const [accountFilter, setAccountFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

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
    return getTransactionsInRange(bounds.startMs, bounds.endMs, {
      type: typeFilter,
      accountId: accountFilter,
      search,
    });
  }, [bounds.startMs, bounds.endMs, typeFilter, accountFilter, search, revision]);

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
    const dual = getDualDateSummary(tx.occurredAt, nepaliDigits);
    Alert.alert(
      tx.merchant,
      [
        `Type: ${tx.type}`,
        `Amount: ${formatNpr(tx.amountPaisa, { nepaliDigits })}`,
        `Account: ${tx.accountName}${tx.transferToAccountName ? ` → ${tx.transferToAccountName}` : ''}`,
        `Date (BS): ${dual.bs}`,
        `Date (AD): ${dual.ad}`,
        `Source: ${tx.source}`,
        tx.note ? `Note: ${tx.note}` : null,
      ]
        .filter(Boolean)
        .join('\n'),
      [
        { text: 'Close', style: 'cancel' },
        {
          text: 'Delete Entry',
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
      <View style={styles.container}>
        <View style={styles.topHeader}>
          <Text style={[styles.screenTitle, { color: colors.text }]}>
            Ledger
          </Text>
          <CalendarModeToggle />
        </View>

        <MonthPeriodBar />

        {/* Search Input */}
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

        {/* Type Filter Pills */}
        <View style={styles.filterRow}>
          {TYPE_FILTERS.map((item) => {
            const active = typeFilter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setTypeFilter(item.key)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active
                      ? colors.primary
                      : colors.surface,
                    borderColor: active
                      ? colors.primary
                      : colors.borderSubtle,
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

        {/* Account Filter Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.accFilterScroll}
          contentContainerStyle={styles.accFilterContent}
        >
          <Pressable
            onPress={() => setAccountFilter('ALL')}
            style={[
              styles.accChip,
              {
                backgroundColor:
                  accountFilter === 'ALL' ? colors.primarySoft : colors.surface,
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
                      : colors.surface,
                    borderColor: active ? colors.primary : colors.borderSubtle,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.accChipText,
                    { color: active ? colors.primary : colors.textSecondary },
                  ]}
                >
                  {acc.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Grouped Transaction Feed */}
        <ScrollView
          style={styles.listScroll}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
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
                  <Text style={[styles.daySecondary, { color: colors.textMuted }]}>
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
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  searchBox: {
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
  accFilterScroll: {
    maxHeight: 36,
  },
  accFilterContent: {
    gap: 8,
    alignItems: 'center',
  },
  accChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  accChipText: {
    fontSize: 12,
    fontWeight: '600',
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
  },
  emptyText: {
    fontSize: 14,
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

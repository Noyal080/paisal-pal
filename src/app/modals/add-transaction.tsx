import React, { useMemo, useState } from 'react';
import {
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
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategoryIcon } from '@/components/CategoryIcon';
import {
  createTransaction,
  getAccounts,
  getCategories,
} from '@/db/repository';
import {
  formatDateForMode,
  getDualDateSummary,
} from '@/features/calendar/bsCalendar';
import type { TransactionType } from '@/features/finance/analytics';
import { parseAmountToPaisa } from '@/features/finance/currency';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING } from '@/theme/theme';

const DAY_OFFSETS = [
  { label: 'Today', daysAgo: 0 },
  { label: 'Yesterday', daysAgo: 1 },
  { label: '2 days ago', daysAgo: 2 },
  { label: '1 week ago', daysAgo: 7 },
] as const;

export default function AddTransactionModal() {
  const params = useLocalSearchParams<{ initialType?: string }>();
  const { colors } = usePaisaPalTheme();
  const insets = useSafeAreaInsets();
  const calendarMode = usePaisaPalStore((s) => s.calendarMode);
  const nepaliDigits = usePaisaPalStore((s) => s.nepaliDigits);
  const bumpRevision = usePaisaPalStore((s) => s.bumpRevision);

  const initialType: TransactionType =
    params.initialType === 'INCOME' || params.initialType === 'TRANSFER'
      ? params.initialType
      : 'EXPENSE';

  const accounts = useMemo(() => getAccounts(), []);
  const expenseCategories = useMemo(() => getCategories('EXPENSE'), []);
  const incomeCategories = useMemo(() => getCategories('INCOME'), []);

  const [txType, setTxType] = useState<TransactionType>(initialType);
  const [amountInput, setAmountInput] = useState('');
  const [merchant, setMerchant] = useState('');
  const [note, setNote] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [transferToAccountId, setTransferToAccountId] = useState(
    accounts[1]?.id ?? accounts[0]?.id ?? ''
  );
  const [categoryId, setCategoryId] = useState(
    initialType === 'INCOME'
      ? (incomeCategories[0]?.id ?? '')
      : (expenseCategories[0]?.id ?? '')
  );
  const [daysAgo, setDaysAgo] = useState(0);
  const [openedAtMs] = useState(() => Date.now());

  const activeCategories =
    txType === 'INCOME' ? incomeCategories : expenseCategories;

  const occurredAt = useMemo(
    () => openedAtMs - daysAgo * 24 * 60 * 60 * 1000,
    [openedAtMs, daysAgo]
  );
  const dualDate = useMemo(
    () => getDualDateSummary(occurredAt, nepaliDigits),
    [occurredAt, nepaliDigits]
  );

  const handleTypeChange = (nextType: TransactionType) => {
    setTxType(nextType);
    if (nextType === 'INCOME') {
      setCategoryId(incomeCategories[0]?.id ?? '');
    } else if (nextType === 'EXPENSE') {
      setCategoryId(expenseCategories[0]?.id ?? '');
    }
  };

  const handleSave = () => {
    const amountPaisa = parseAmountToPaisa(amountInput);
    if (!amountPaisa || amountPaisa <= 0) {
      Alert.alert('Enter Amount', 'Please enter a valid positive NPR amount.');
      return;
    }

    if (!accountId) {
      Alert.alert('Select Account', 'Please create or select an account first.');
      return;
    }

    if (txType === 'TRANSFER') {
      if (!transferToAccountId || transferToAccountId === accountId) {
        Alert.alert(
          'Select Destination',
          'Pick a different destination account or add a second bank/wallet first.'
        );
        return;
      }
    }

    const defaultLabel =
      txType === 'TRANSFER'
        ? 'Self Transfer'
        : txType === 'INCOME'
          ? 'Income Entry'
          : 'Expense Entry';

    createTransaction({
      accountId,
      transferToAccountId: txType === 'TRANSFER' ? transferToAccountId : null,
      categoryId: txType === 'TRANSFER' ? null : categoryId || null,
      type: txType,
      amountPaisa,
      occurredAt,
      merchant: merchant.trim() || defaultLabel,
      source: 'MANUAL',
      note: note.trim() || null,
    });

    bumpRevision();
    router.back();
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
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 36 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Type Switcher */}
        <View
          style={[
            styles.typeTrack,
            { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
          ]}
        >
          {(
            [
              { key: 'EXPENSE', label: 'Expenditure', activeColor: colors.expense },
              { key: 'INCOME', label: 'Gain', activeColor: colors.gain },
              { key: 'TRANSFER', label: 'Transfer', activeColor: colors.transfer },
            ] as const
          ).map((item) => {
            const active = txType === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => handleTypeChange(item.key)}
                style={[
                  styles.typeBtn,
                  active && { backgroundColor: item.activeColor },
                ]}
              >
                <Text
                  style={[
                    styles.typeBtnText,
                    { color: active ? '#FFFFFF' : colors.textSecondary },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Amount Box */}
        <View
          style={[
            styles.amountCard,
            { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
          ]}
        >
          <Text style={[styles.currencyTag, { color: colors.textMuted }]}>
            NPR (Rs.)
          </Text>
          <TextInput
            value={amountInput}
            onChangeText={setAmountInput}
            placeholder="0.00"
            placeholderTextColor={colors.textMuted}
            keyboardType="decimal-pad"
            style={[styles.amountInput, { color: colors.text }]}
            autoFocus
          />
        </View>

        {/* Merchant / Title */}
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          {txType === 'TRANSFER'
            ? 'Transfer Label'
            : txType === 'INCOME'
              ? 'Source / Payer'
              : 'Merchant / Description'}
        </Text>
        <TextInput
          value={merchant}
          onChangeText={setMerchant}
          placeholder={
            txType === 'TRANSFER'
              ? 'e.g. Load eSewa from Nabil'
              : txType === 'INCOME'
                ? 'e.g. Monthly Salary, Freelance'
                : 'e.g. Bhatbhateni, Pathao, Chiya'
          }
          placeholderTextColor={colors.textMuted}
          style={[
            styles.textInput,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderSubtle,
              color: colors.text,
            },
          ]}
        />

        {/* Source Account */}
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          {txType === 'TRANSFER' ? 'From Account' : 'Account / Wallet'}
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {accounts.map((acc) => {
            const active = accountId === acc.id;
            return (
              <Pressable
                key={acc.id}
                onPress={() => setAccountId(acc.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.borderSubtle,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? '#FFFFFF' : colors.text },
                  ]}
                >
                  {acc.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Destination Account for Transfer */}
        {txType === 'TRANSFER' && (
          <>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              To Account
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {accounts.map((acc) => {
                const active = transferToAccountId === acc.id;
                return (
                  <Pressable
                    key={acc.id}
                    onPress={() => setTransferToAccountId(acc.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active
                          ? colors.transfer
                          : colors.surface,
                        borderColor: active
                          ? colors.transfer
                          : colors.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? '#FFFFFF' : colors.text },
                      ]}
                    >
                      {acc.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        )}

        {/* Category Picker */}
        {txType !== 'TRANSFER' && (
          <>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Category
            </Text>
            <View style={styles.catGrid}>
              {activeCategories.map((cat) => {
                const active = categoryId === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setCategoryId(cat.id)}
                    style={[
                      styles.catItem,
                      {
                        backgroundColor: active
                          ? colors.primarySoft
                          : colors.surface,
                        borderColor: active
                          ? colors.primary
                          : colors.borderSubtle,
                      },
                    ]}
                  >
                    <CategoryIcon
                      icon={cat.icon}
                      color={cat.color}
                      size={15}
                      containerSize={28}
                    />
                    <Text
                      style={[
                        styles.catItemText,
                        { color: active ? colors.primary : colors.text },
                      ]}
                      numberOfLines={1}
                    >
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        {/* Date Picker with Dual AD & BS Preview */}
        <View style={styles.dateHeader}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            Date ({calendarMode})
          </Text>
          <Text style={[styles.dualDateHint, { color: colors.textMuted }]}>
            {formatDateForMode(occurredAt, calendarMode, {
              compact: true,
              nepaliDigits,
            })}{' '}
            ({calendarMode === 'BS' ? dualDate.ad : dualDate.bs})
          </Text>
        </View>
        <View style={styles.dayRow}>
          {DAY_OFFSETS.map((opt) => {
            const active = daysAgo === opt.daysAgo;
            return (
              <Pressable
                key={opt.daysAgo}
                onPress={() => setDaysAgo(opt.daysAgo)}
                style={[
                  styles.dayChip,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.borderSubtle,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dayChipText,
                    { color: active ? '#FFFFFF' : colors.textSecondary },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Note */}
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          Note (Optional)
        </Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Add details or reference..."
          placeholderTextColor={colors.textMuted}
          style={[
            styles.textInput,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderSubtle,
              color: colors.text,
            },
          ]}
        />

        <Pressable
          onPress={handleSave}
          style={[styles.saveBtn, { backgroundColor: colors.primary }]}
        >
          <Text style={styles.saveBtnText}>Save to Offline Vault</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    padding: SPACING.lg,
    paddingBottom: 40,
    gap: 12,
  },
  typeTrack: {
    flexDirection: 'row',
    borderRadius: RADIUS.lg,
    padding: 4,
    borderWidth: 1,
    gap: 4,
  },
  typeBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  typeBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  amountCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 4,
  },
  currencyTag: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  amountInput: {
    fontSize: 34,
    fontWeight: '800',
    textAlign: 'center',
    minWidth: 180,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  textInput: {
    height: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  chipRow: {
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  catItemText: {
    fontSize: 12,
    fontWeight: '600',
  },
  dateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dualDateHint: {
    fontSize: 11,
    fontWeight: '600',
  },
  dayRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dayChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  dayChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  saveBtn: {
    marginTop: 12,
    paddingVertical: 15,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});

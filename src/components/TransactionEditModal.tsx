import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { BottomSheetModal } from '@/components/BottomSheetModal';
import {
  createMerchantRule,
  deleteTransaction,
  getCategories,
  updateTransaction,
} from '@/db/repository';
import type { TransactionWithMeta } from '@/db/types';
import { getDualDateSummary } from '@/features/calendar/bsCalendar';
import {
  paisaToNpr,
  parseAmountToPaisa,
} from '@/features/finance/currency';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS } from '@/theme/theme';

interface TransactionEditModalProps {
  transaction: TransactionWithMeta | null;
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function TransactionEditModal({
  transaction,
  visible,
  onClose,
  onSaved,
}: TransactionEditModalProps) {
  if (!transaction) {
    return null;
  }

  return (
    <TransactionEditSheet
      key={`${transaction.id}-${transaction.merchant}-${transaction.amountPaisa}-${transaction.categoryId ?? ''}-${transaction.note ?? ''}`}
      transaction={transaction}
      visible={visible}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

interface TransactionEditSheetProps {
  transaction: TransactionWithMeta;
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}

function TransactionEditSheet({
  transaction,
  visible,
  onClose,
  onSaved,
}: TransactionEditSheetProps) {
  const { colors } = usePaisaPalTheme();
  const nepaliDigits = usePaisaPalStore((s) => s.nepaliDigits);

  const initialNpr = paisaToNpr(transaction.amountPaisa);
  const [merchant, setMerchant] = useState(transaction.merchant);
  const [amountInput, setAmountInput] = useState(
    Number.isInteger(initialNpr) ? String(initialNpr) : initialNpr.toFixed(2)
  );
  const [categoryId, setCategoryId] = useState<string | null>(
    transaction.categoryId
  );
  const [note, setNote] = useState(transaction.note ?? '');
  const [rememberRule, setRememberRule] = useState(false);

  const categories = useMemo(() => {
    if (transaction.type === 'TRANSFER') return [];
    return getCategories(transaction.type);
  }, [transaction.type]);

  const dualDate = getDualDateSummary(transaction.occurredAt, nepaliDigits);
  const isTransfer = transaction.type === 'TRANSFER';
  const accountSummary = isTransfer
    ? `${transaction.accountName} → ${transaction.transferToAccountName ?? 'External'}`
    : transaction.accountName;

  const handleSave = () => {
    const trimmedMerchant = merchant.trim();
    if (!trimmedMerchant) {
      Alert.alert('Missing Merchant', 'Please enter a merchant or description.');
      return;
    }

    const parsedAmount = parseAmountToPaisa(amountInput);
    if (parsedAmount === null || parsedAmount <= 0) {
      Alert.alert('Invalid Amount', 'Enter a valid NPR amount greater than 0.');
      return;
    }

    updateTransaction(transaction.id, {
      merchant: trimmedMerchant,
      amountPaisa: parsedAmount,
      categoryId: isTransfer ? null : categoryId,
      note: note.trim() || null,
      needsReview: false,
    });

    if (!isTransfer && rememberRule && categoryId && trimmedMerchant.length >= 2) {
      createMerchantRule(trimmedMerchant, categoryId, transaction.type);
    }

    onSaved();
    onClose();
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete Transaction?',
      `Remove "${transaction.merchant}" and restore its account balance?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteTransaction(transaction.id);
            onSaved();
            onClose();
          },
        },
      ]
    );
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title="Edit Entry"
      subtitle={`${transaction.type} • ${accountSummary} • ${transaction.source}`}
      footer={
        <View style={styles.footerRow}>
          <Pressable
            onPress={handleDelete}
            style={[
              styles.deleteBtn,
              {
                backgroundColor: colors.expenseSoft,
                borderColor: colors.expense,
              },
            ]}
            accessibilityLabel="Delete transaction"
          >
            <Trash2 size={17} color={colors.expense} />
          </Pressable>
          <Pressable
            onPress={onClose}
            style={[
              styles.cancelBtn,
              { backgroundColor: colors.surfaceMuted },
            ]}
          >
            <Text style={[styles.cancelBtnText, { color: colors.text }]}>
              Cancel
            </Text>
          </Pressable>
          <Pressable
            onPress={handleSave}
            style={[styles.saveBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.saveBtnText}>Save Changes</Text>
          </Pressable>
        </View>
      }
    >
      {/* Dual Date Badge */}
      <View
        style={[
          styles.dateBanner,
          {
            backgroundColor: colors.surfaceMuted,
            borderColor: colors.borderSubtle,
          },
        ]}
      >
        <Text style={[styles.dateText, { color: colors.textSecondary }]}>
          BS: {dualDate.bs}
        </Text>
        <Text style={[styles.dateSep, { color: colors.textMuted }]}>•</Text>
        <Text style={[styles.dateText, { color: colors.textSecondary }]}>
          AD: {dualDate.ad}
        </Text>
      </View>

      {/* Merchant */}
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
        Merchant / Description
      </Text>
      <TextInput
        value={merchant}
        onChangeText={setMerchant}
        placeholder="Merchant name"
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

      {/* Amount */}
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
        Amount (NPR)
      </Text>
      <TextInput
        value={amountInput}
        onChangeText={setAmountInput}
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

      {/* Category Picker (for EXPENSE / INCOME) */}
      {!isTransfer && (
        <>
          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
            Category
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catChipRow}
            keyboardShouldPersistTaps="handled"
          >
            {categories.map((cat) => {
              const active = categoryId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setCategoryId(cat.id)}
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
                  <View
                    style={[
                      styles.catDot,
                      {
                        backgroundColor: active ? '#FFFFFF' : cat.color,
                      },
                    ]}
                  />
                  <Text
                    style={[
                      styles.catChipText,
                      { color: active ? '#FFFFFF' : colors.text },
                    ]}
                  >
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View
            style={[
              styles.ruleToggleRow,
              {
                backgroundColor: colors.surfaceMuted,
                borderColor: colors.borderSubtle,
              },
            ]}
          >
            <View style={styles.ruleTextWrap}>
              <Text style={[styles.ruleTitle, { color: colors.text }]}>
                Always categorize this merchant
              </Text>
              <Text style={[styles.ruleSub, { color: colors.textMuted }]}>
                Save local rule for future SMS &amp; e-wallet alerts
              </Text>
            </View>
            <Switch
              value={rememberRule}
              onValueChange={setRememberRule}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
        </>
      )}

      {/* Note */}
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
        Note (Optional)
      </Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="Add a personal note..."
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
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  dateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  dateText: {
    fontSize: 12,
    fontWeight: '600',
  },
  dateSep: {
    fontSize: 12,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '600',
  },
  catChipRow: {
    gap: 8,
    paddingVertical: 2,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  catDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  ruleToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  ruleTextWrap: {
    flex: 1,
    gap: 1,
  },
  ruleTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  ruleSub: {
    fontSize: 11,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deleteBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: {
    paddingHorizontal: 16,
    height: 44,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  saveBtn: {
    flex: 1,
    height: 44,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});

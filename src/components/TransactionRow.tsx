import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { TransactionWithMeta } from '@/db/types';
import { formatDateForMode } from '@/features/calendar/bsCalendar';
import { formatNpr } from '@/features/finance/currency';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING } from '@/theme/theme';
import { CategoryIcon } from './CategoryIcon';

interface TransactionRowProps {
  tx: TransactionWithMeta;
  onPress?: (tx: TransactionWithMeta) => void;
  showDate?: boolean;
}

export function TransactionRow({
  tx,
  onPress,
  showDate = true,
}: TransactionRowProps) {
  const { colors } = usePaisaPalTheme();
  const calendarMode = usePaisaPalStore((s) => s.calendarMode);
  const nepaliDigits = usePaisaPalStore((s) => s.nepaliDigits);

  const isTransfer = tx.type === 'TRANSFER';
  const isIncome = tx.type === 'INCOME';

  const iconKey = isTransfer ? 'transfer' : tx.categoryIcon ?? 'tag';
  const iconColor = isTransfer
    ? colors.transfer
    : tx.categoryColor ?? (isIncome ? colors.gain : colors.primary);

  const amountColor = isTransfer
    ? colors.transfer
    : isIncome
      ? colors.gain
      : colors.expense;

  const signedAmount = isTransfer
    ? formatNpr(tx.amountPaisa, { trimZeroDecimals: true, nepaliDigits })
    : formatNpr(isIncome ? tx.amountPaisa : -tx.amountPaisa, {
        showSign: true,
        trimZeroDecimals: true,
        nepaliDigits,
      });

  const subtitleAccount = isTransfer
    ? `${tx.accountName} → ${tx.transferToAccountName ?? 'External'}`
    : `${tx.categoryName ?? 'Uncategorized'} • ${tx.accountName}`;

  const sourceLabel =
    tx.source === 'SMS'
      ? 'SMS'
      : tx.source === 'NOTIFICATION'
        ? 'Push'
        : tx.source === 'IMPORT'
          ? 'Import'
          : 'Manual';

  return (
    <Pressable
      onPress={() => onPress?.(tx)}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
          borderColor: colors.borderSubtle,
        },
      ]}
    >
      <CategoryIcon icon={iconKey} color={iconColor} />

      <View style={styles.mid}>
        <Text
          style={[styles.merchant, { color: colors.text }]}
          numberOfLines={1}
        >
          {tx.merchant}
        </Text>
        <Text
          style={[styles.subtitle, { color: colors.textSecondary }]}
          numberOfLines={1}
        >
          {subtitleAccount}
        </Text>
      </View>

      <View style={styles.right}>
        <Text style={[styles.amount, { color: amountColor }]}>
          {signedAmount}
        </Text>
        <View style={styles.metaLine}>
          {showDate && (
            <Text style={[styles.dateText, { color: colors.textMuted }]}>
              {formatDateForMode(tx.occurredAt, calendarMode, {
                compact: true,
                includeYear: false,
                nepaliDigits,
              })}
            </Text>
          )}
          <View
            style={[
              styles.sourcePill,
              { backgroundColor: colors.surfaceMuted },
            ]}
          >
            <Text style={[styles.sourceText, { color: colors.textMuted }]}>
              {sourceLabel}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: 12,
  },
  mid: {
    flex: 1,
    gap: 2,
  },
  merchant: {
    fontSize: 15,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 12,
  },
  right: {
    alignItems: 'flex-end',
    gap: 4,
  },
  amount: {
    fontSize: 15,
    fontWeight: '700',
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateText: {
    fontSize: 11,
  },
  sourcePill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.sm,
  },
  sourceText: {
    fontSize: 10,
    fontWeight: '600',
  },
});

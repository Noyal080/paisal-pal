import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MerchantBreakdownItem } from '@/features/finance/analytics';
import { formatNpr } from '@/features/finance/currency';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { RADIUS, SPACING } from '@/theme/theme';

interface TopMerchantsCardProps {
  merchants: MerchantBreakdownItem[];
  nepaliDigits: boolean;
  onPressMerchant?: (merchantName: string) => void;
}

export function TopMerchantsCard({
  merchants,
  nepaliDigits,
  onPressMerchant,
}: TopMerchantsCardProps) {
  const { colors } = usePaisaPalTheme();

  if (merchants.length === 0) {
    return null;
  }

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.borderSubtle,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: colors.text }]}>
          Top Merchants
        </Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          Highest spend this period
        </Text>
      </View>

      <View style={styles.list}>
        {merchants.map((item, idx) => (
          <Pressable
            key={item.merchant}
            onPress={() => onPressMerchant?.(item.merchant)}
            disabled={!onPressMerchant}
            style={styles.row}
          >
            <View
              style={[
                styles.rankBadge,
                { backgroundColor: colors.surfaceMuted },
              ]}
            >
              <Text style={[styles.rankText, { color: colors.textSecondary }]}>
                {idx + 1}
              </Text>
            </View>
            <View style={styles.midCol}>
              <Text
                style={[styles.merchantName, { color: colors.text }]}
                numberOfLines={1}
              >
                {item.merchant}
              </Text>
              <View style={styles.metaRow}>
                <View
                  style={[
                    styles.catDot,
                    { backgroundColor: item.categoryColor },
                  ]}
                />
                <Text
                  style={[styles.metaText, { color: colors.textMuted }]}
                  numberOfLines={1}
                >
                  {item.categoryName} • {item.count}{' '}
                  {item.count === 1 ? 'visit' : 'visits'}
                </Text>
              </View>
            </View>
            <View style={styles.rightCol}>
              <Text style={[styles.amount, { color: colors.text }]}>
                {formatNpr(item.totalPaisa, {
                  trimZeroDecimals: true,
                  nepaliDigits,
                })}
              </Text>
              <Text style={[styles.pctText, { color: colors.textMuted }]}>
                {item.percentage}%
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 11,
  },
  list: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rankBadge: {
    width: 26,
    height: 26,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    fontSize: 11,
    fontWeight: '800',
  },
  midCol: {
    flex: 1,
    gap: 2,
  },
  merchantName: {
    fontSize: 13,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  catDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  metaText: {
    fontSize: 11,
    flex: 1,
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: 1,
  },
  amount: {
    fontSize: 13,
    fontWeight: '700',
  },
  pctText: {
    fontSize: 11,
    fontWeight: '600',
  },
});

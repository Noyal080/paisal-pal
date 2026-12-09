import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Landmark, Smartphone, Wallet } from 'lucide-react-native';
import type {
  AccountType,
  ChannelBreakdownItem,
} from '@/features/finance/analytics';
import { formatNpr } from '@/features/finance/currency';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { RADIUS, SPACING } from '@/theme/theme';

interface ChannelComparisonCardProps {
  channels: ChannelBreakdownItem[];
  nepaliDigits: boolean;
}

export function ChannelComparisonCard({
  channels,
  nepaliDigits,
}: ChannelComparisonCardProps) {
  const { colors } = usePaisaPalTheme();

  if (channels.length === 0) {
    return null;
  }

  const getChannelColor = (channel: AccountType): string => {
    if (channel === 'BANK') return colors.primary;
    if (channel === 'EWALLET') return colors.transfer;
    return colors.accentGold;
  };

  const getChannelSoftBg = (channel: AccountType): string => {
    if (channel === 'BANK') return colors.primarySoft;
    if (channel === 'EWALLET') return colors.transferSoft;
    return colors.accentGoldSoft;
  };

  const totalExpense = channels.reduce((sum, ch) => sum + ch.expensePaisa, 0);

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
          Payment Channels
        </Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          Banks vs. E-Wallets vs. Cash
        </Text>
      </View>

      {/* Proportional Stacked Expenditure Bar */}
      {totalExpense > 0 && (
        <View
          style={[
            styles.stackedBar,
            { backgroundColor: colors.surfaceMuted },
          ]}
        >
          {channels
            .filter((ch) => ch.expensePaisa > 0)
            .map((ch) => (
              <View
                key={ch.channel}
                style={{
                  flex: Math.max(ch.expensePaisa, 1),
                  backgroundColor: getChannelColor(ch.channel),
                  height: '100%',
                }}
              />
            ))}
        </View>
      )}

      {/* Channel Rows */}
      <View style={styles.list}>
        {channels.map((ch) => {
          const Icon =
            ch.channel === 'BANK'
              ? Landmark
              : ch.channel === 'EWALLET'
                ? Smartphone
                : Wallet;
          const tint = getChannelColor(ch.channel);
          const softBg = getChannelSoftBg(ch.channel);
          return (
            <View key={ch.channel} style={styles.row}>
              <View style={[styles.iconWrap, { backgroundColor: softBg }]}>
                <Icon size={16} color={tint} />
              </View>
              <View style={styles.infoCol}>
                <Text style={[styles.channelName, { color: colors.text }]}>
                  {ch.label}
                </Text>
                <Text style={[styles.channelMeta, { color: colors.textMuted }]}>
                  {ch.transactionCount}{' '}
                  {ch.transactionCount === 1 ? 'entry' : 'entries'}
                  {ch.expenseSharePct > 0
                    ? ` • ${ch.expenseSharePct}% of spend`
                    : ''}
                </Text>
              </View>
              <View style={styles.amountsCol}>
                {ch.expensePaisa > 0 && (
                  <Text style={[styles.spendAmt, { color: colors.text }]}>
                    {formatNpr(ch.expensePaisa, {
                      trimZeroDecimals: true,
                      nepaliDigits,
                    })}
                  </Text>
                )}
                {ch.incomePaisa > 0 && (
                  <Text style={[styles.gainAmt, { color: colors.gain }]}>
                    +
                    {formatNpr(ch.incomePaisa, {
                      trimZeroDecimals: true,
                      nepaliDigits,
                    })}{' '}
                    in
                  </Text>
                )}
              </View>
            </View>
          );
        })}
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
  stackedBar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
    gap: 2,
  },
  list: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCol: {
    flex: 1,
    gap: 1,
  },
  channelName: {
    fontSize: 13,
    fontWeight: '700',
  },
  channelMeta: {
    fontSize: 11,
  },
  amountsCol: {
    alignItems: 'flex-end',
    gap: 1,
  },
  spendAmt: {
    fontSize: 13,
    fontWeight: '700',
  },
  gainAmt: {
    fontSize: 11,
    fontWeight: '600',
  },
});

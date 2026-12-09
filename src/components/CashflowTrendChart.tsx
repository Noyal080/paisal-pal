import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';
import type { CalendarMode } from '@/features/calendar/bsCalendar';
import type { MonthlyTrendPoint } from '@/features/finance/analytics';
import { formatNpr } from '@/features/finance/currency';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { RADIUS, SPACING } from '@/theme/theme';

interface CashflowTrendChartProps {
  points: MonthlyTrendPoint[];
  calendarMode: CalendarMode;
  nepaliDigits: boolean;
}

const CHART_WIDTH = 320;
const CHART_HEIGHT = 124;
const TOP_PAD = 10;
const BOTTOM_PAD = 6;
const USABLE_HEIGHT = CHART_HEIGHT - TOP_PAD - BOTTOM_PAD;

export function CashflowTrendChart({
  points,
  calendarMode,
  nepaliDigits,
}: CashflowTrendChartProps) {
  const { colors } = usePaisaPalTheme();
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const activeIndex = useMemo(() => {
    if (points.length === 0) return -1;
    if (selectedIdx !== null && selectedIdx >= 0 && selectedIdx < points.length) {
      return selectedIdx;
    }
    return points.length - 1;
  }, [points.length, selectedIdx]);

  const maxPaisa = useMemo(() => {
    let max = 0;
    for (const pt of points) {
      if (pt.gainPaisa > max) max = pt.gainPaisa;
      if (pt.expensePaisa > max) max = pt.expensePaisa;
    }
    return Math.max(max, 1);
  }, [points]);

  const hasAnyData = useMemo(
    () => points.some((pt) => pt.gainPaisa > 0 || pt.expensePaisa > 0),
    [points]
  );

  if (points.length === 0 || !hasAnyData) {
    return null;
  }

  const activePoint = points[activeIndex] ?? points[points.length - 1];
  const slotWidth = CHART_WIDTH / points.length;
  const barWidth = Math.min(13, Math.max(8, slotWidth * 0.24));
  const barGap = 4;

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
        <View>
          <Text style={[styles.title, { color: colors.text }]}>
            6-Month Trend ({calendarMode})
          </Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            Tap any month to inspect gain &amp; spend
          </Text>
        </View>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View
              style={[styles.legendDot, { backgroundColor: colors.gain }]}
            />
            <Text style={[styles.legendText, { color: colors.textSecondary }]}>
              Gain
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View
              style={[styles.legendDot, { backgroundColor: colors.expense }]}
            />
            <Text style={[styles.legendText, { color: colors.textSecondary }]}>
              Spend
            </Text>
          </View>
        </View>
      </View>

      {/* Selected Month Readout */}
      <View
        style={[
          styles.readoutBar,
          {
            backgroundColor: colors.surfaceMuted,
            borderColor: colors.borderSubtle,
          },
        ]}
      >
        <Text
          style={[styles.readoutMonth, { color: colors.text }]}
          numberOfLines={1}
        >
          {activePoint.shortLabel}
        </Text>
        <View style={styles.readoutMetrics}>
          <Text style={[styles.readoutValue, { color: colors.gain }]}>
            {formatNpr(activePoint.gainPaisa, {
              compact: true,
              trimZeroDecimals: true,
              nepaliDigits,
            })}
          </Text>
          <Text style={[styles.readoutSep, { color: colors.textMuted }]}>
            /
          </Text>
          <Text style={[styles.readoutValue, { color: colors.expense }]}>
            {formatNpr(activePoint.expensePaisa, {
              compact: true,
              trimZeroDecimals: true,
              nepaliDigits,
            })}
          </Text>
          <View
            style={[
              styles.netChip,
              {
                backgroundColor:
                  activePoint.netPaisa >= 0
                    ? colors.gainSoft
                    : colors.expenseSoft,
              },
            ]}
          >
            <Text
              style={[
                styles.netChipText,
                {
                  color:
                    activePoint.netPaisa >= 0 ? colors.gain : colors.expense,
                },
              ]}
            >
              {formatNpr(activePoint.netPaisa, {
                compact: true,
                trimZeroDecimals: true,
                nepaliDigits,
              })}
            </Text>
          </View>
        </View>
      </View>

      {/* SVG Grouped Bar Chart + Interactive Column Overlay */}
      <View style={styles.chartWrap}>
        <Svg
          width="100%"
          height={CHART_HEIGHT}
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        >
          {/* Subtle horizontal gridlines */}
          {[0, 0.5, 1].map((frac) => {
            const y = TOP_PAD + USABLE_HEIGHT * frac;
            return (
              <Line
                key={frac}
                x1={0}
                y1={y}
                x2={CHART_WIDTH}
                y2={y}
                stroke={colors.borderSubtle}
                strokeWidth={1}
                strokeDasharray={frac === 1 ? undefined : '3 3'}
              />
            );
          })}

          {points.map((pt, idx) => {
            const isSelected = idx === activeIndex;
            const slotX = idx * slotWidth;
            const centerX = slotX + slotWidth / 2;
            const gainHeight =
              pt.gainPaisa > 0
                ? Math.max(4, (pt.gainPaisa / maxPaisa) * USABLE_HEIGHT)
                : 2;
            const expenseHeight =
              pt.expensePaisa > 0
                ? Math.max(4, (pt.expensePaisa / maxPaisa) * USABLE_HEIGHT)
                : 2;
            const baseLineY = TOP_PAD + USABLE_HEIGHT;

            return (
              <React.Fragment key={`${pt.year}-${pt.month}`}>
                {isSelected && (
                  <Rect
                    x={slotX + 3}
                    y={2}
                    width={slotWidth - 6}
                    height={CHART_HEIGHT - 4}
                    rx={8}
                    fill={colors.primarySoft}
                    opacity={0.75}
                  />
                )}
                <Rect
                  x={centerX - barWidth - barGap / 2}
                  y={baseLineY - gainHeight}
                  width={barWidth}
                  height={gainHeight}
                  rx={3.5}
                  fill={colors.gain}
                  opacity={pt.gainPaisa > 0 ? (isSelected ? 1 : 0.78) : 0.2}
                />
                <Rect
                  x={centerX + barGap / 2}
                  y={baseLineY - expenseHeight}
                  width={barWidth}
                  height={expenseHeight}
                  rx={3.5}
                  fill={colors.expense}
                  opacity={pt.expensePaisa > 0 ? (isSelected ? 1 : 0.78) : 0.2}
                />
              </React.Fragment>
            );
          })}
        </Svg>

        {/* Full-height transparent tap columns over SVG */}
        <View style={styles.touchLayer}>
          {points.map((pt, idx) => (
            <Pressable
              key={`${pt.year}-${pt.month}-hit`}
              style={styles.touchCol}
              onPress={() => setSelectedIdx(idx)}
              accessibilityRole="button"
              accessibilityLabel={`Inspect ${pt.label}`}
            />
          ))}
        </View>
      </View>

      {/* X-Axis Labels */}
      <View style={styles.axisRow}>
        {points.map((pt, idx) => {
          const isSelected = idx === activeIndex;
          return (
            <Pressable
              key={`${pt.year}-${pt.month}-label`}
              onPress={() => setSelectedIdx(idx)}
              style={styles.axisItem}
            >
              <Text
                style={[
                  styles.axisText,
                  {
                    color: isSelected ? colors.primary : colors.textMuted,
                    fontWeight: isSelected ? '800' : '600',
                  },
                ]}
                numberOfLines={1}
              >
                {pt.axisLabel}
              </Text>
            </Pressable>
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
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 2,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
  },
  readoutBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 8,
  },
  readoutMonth: {
    fontSize: 12,
    fontWeight: '700',
  },
  readoutMetrics: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  readoutValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  readoutSep: {
    fontSize: 11,
  },
  netChip: {
    borderRadius: RADIUS.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 2,
  },
  netChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
  chartWrap: {
    position: 'relative',
    height: CHART_HEIGHT,
  },
  touchLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
  },
  touchCol: {
    flex: 1,
  },
  axisRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  axisItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 2,
  },
  axisText: {
    fontSize: 11,
  },
});

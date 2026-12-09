import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import type { CategoryBreakdownItem } from '@/features/finance/analytics';
import { formatNpr } from '@/features/finance/currency';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { RADIUS, SPACING } from '@/theme/theme';

interface CategoryDonutChartProps {
  items: CategoryBreakdownItem[];
  totalPaisa: number;
  nepaliDigits: boolean;
  title?: string;
}

const DONUT_SIZE = 148;
const STROKE_WIDTH = 22;
const CENTER = DONUT_SIZE / 2;
const RADIUS_PX = (DONUT_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS_PX;

export function CategoryDonutChart({
  items,
  totalPaisa,
  nepaliDigits,
  title = 'Expenditure Breakdown',
}: CategoryDonutChartProps) {
  const { colors } = usePaisaPalTheme();
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null
  );

  // Show top 5 categories and fold any remainder into "Other" so the ring always totals 100%
  const displaySlices = useMemo(() => {
    if (items.length <= 5) return items;
    const top = items.slice(0, 5);
    const rest = items.slice(5);
    const otherTotal = rest.reduce((acc, item) => acc + item.totalPaisa, 0);
    const otherCount = rest.reduce((acc, item) => acc + item.count, 0);
    const otherPct =
      totalPaisa > 0 ? Math.round((otherTotal / totalPaisa) * 1000) / 10 : 0;

    return [
      ...top,
      {
        categoryId: '__other__',
        categoryName: `Other (${rest.length})`,
        color: colors.textMuted,
        icon: 'tag',
        totalPaisa: otherTotal,
        percentage: otherPct,
        count: otherCount,
      },
    ];
  }, [items, totalPaisa, colors.textMuted]);

  const segments = useMemo(() => {
    const safeTotal = Math.max(totalPaisa, 1);
    const result: (CategoryBreakdownItem & {
      strokeLength: number;
      startOffset: number;
    })[] = [];
    let cumulativeFraction = 0;

    for (const item of displaySlices) {
      const fraction = item.totalPaisa / safeTotal;
      const strokeLength = Math.max(fraction * CIRCUMFERENCE, 2);
      const startOffset = CIRCUMFERENCE * (1 - cumulativeFraction);
      cumulativeFraction += fraction;
      result.push({
        ...item,
        strokeLength,
        startOffset,
      });
    }

    return result;
  }, [displaySlices, totalPaisa]);

  if (items.length === 0 || totalPaisa <= 0) {
    return null;
  }

  const selectedItem =
    displaySlices.find((s) => s.categoryId === selectedCategoryId) ?? null;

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
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.hint, { color: colors.textMuted }]}>
          Tap category to focus
        </Text>
      </View>

      {/* Interactive SVG Donut */}
      <View style={styles.donutContainer}>
        <View style={styles.donutWrap}>
          <Svg width={DONUT_SIZE} height={DONUT_SIZE}>
            {/* Track circle */}
            <Circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS_PX}
              stroke={colors.surfaceMuted}
              strokeWidth={STROKE_WIDTH}
              fill="none"
            />
            {segments.map((seg) => {
              const isSelected =
                selectedItem === null ||
                selectedItem.categoryId === seg.categoryId;
              const gap = segments.length > 1 ? 2.5 : 0;
              const visibleArc = Math.max(seg.strokeLength - gap, 1.5);
              return (
                <Circle
                  key={seg.categoryId}
                  cx={CENTER}
                  cy={CENTER}
                  r={RADIUS_PX}
                  stroke={seg.color}
                  strokeWidth={
                    selectedItem?.categoryId === seg.categoryId
                      ? STROKE_WIDTH + 3
                      : STROKE_WIDTH
                  }
                  strokeDasharray={`${visibleArc} ${CIRCUMFERENCE - visibleArc}`}
                  strokeDashoffset={seg.startOffset}
                  strokeLinecap="butt"
                  fill="none"
                  rotation={-90}
                  origin={`${CENTER}, ${CENTER}`}
                  opacity={isSelected ? 1 : 0.28}
                />
              );
            })}
          </Svg>

          {/* Donut Center Label */}
          <Pressable
            style={styles.donutCenter}
            onPress={() => setSelectedCategoryId(null)}
          >
            <Text
              style={[styles.centerLabel, { color: colors.textMuted }]}
              numberOfLines={1}
            >
              {selectedItem ? selectedItem.categoryName : 'Total Spend'}
            </Text>
            <Text
              style={[styles.centerValue, { color: colors.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatNpr(
                selectedItem ? selectedItem.totalPaisa : totalPaisa,
                {
                  compact: true,
                  trimZeroDecimals: true,
                  nepaliDigits,
                }
              )}
            </Text>
            {selectedItem && (
              <Text
                style={[styles.centerPct, { color: selectedItem.color }]}
                numberOfLines={1}
              >
                {selectedItem.percentage}%
              </Text>
            )}
          </Pressable>
        </View>
      </View>

      {/* Interactive Category Legend & Bars */}
      <View style={styles.catList}>
        {displaySlices.map((item) => {
          const isFocused = selectedItem?.categoryId === item.categoryId;
          const isDimmed = selectedItem !== null && !isFocused;
          return (
            <Pressable
              key={item.categoryId}
              onPress={() =>
                setSelectedCategoryId((prev) =>
                  prev === item.categoryId ? null : item.categoryId
                )
              }
              style={[
                styles.catRow,
                isFocused && {
                  backgroundColor: colors.surfaceMuted,
                  borderRadius: RADIUS.md,
                  paddingHorizontal: 8,
                  paddingVertical: 6,
                  marginHorizontal: -8,
                },
                isDimmed && { opacity: 0.55 },
              ]}
            >
              <View style={styles.catLabelRow}>
                <View style={styles.catDotWrap}>
                  <View
                    style={[styles.catDot, { backgroundColor: item.color }]}
                  />
                  <Text
                    style={[styles.catName, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {item.categoryName}
                  </Text>
                </View>
                <Text style={[styles.catAmt, { color: colors.text }]}>
                  {formatNpr(item.totalPaisa, {
                    trimZeroDecimals: true,
                    nepaliDigits,
                  })}{' '}
                  <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                    ({item.percentage}%)
                  </Text>
                </Text>
              </View>
              <View
                style={[
                  styles.catBarTrack,
                  { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <View
                  style={[
                    styles.catBarFill,
                    {
                      width: `${Math.max(item.percentage, 3)}%`,
                      backgroundColor: item.color,
                    },
                  ]}
                />
              </View>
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
  hint: {
    fontSize: 11,
  },
  donutContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  donutWrap: {
    width: DONUT_SIZE,
    height: DONUT_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenter: {
    position: 'absolute',
    width: DONUT_SIZE - STROKE_WIDTH * 2 - 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  centerLabel: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
  },
  centerValue: {
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  centerPct: {
    fontSize: 11,
    fontWeight: '800',
  },
  catList: {
    gap: 10,
  },
  catRow: {
    gap: 5,
  },
  catLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  catDotWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  catDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  catName: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  catAmt: {
    fontSize: 13,
    fontWeight: '700',
  },
  catBarTrack: {
    height: 7,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  catBarFill: {
    height: '100%',
    borderRadius: RADIUS.full,
  },
});

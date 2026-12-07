import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { getMonthBoundsUtc } from '@/features/calendar/bsCalendar';
import { usePaisaPalTheme } from '@/hooks/usePaisaPalTheme';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { RADIUS, SPACING } from '@/theme/theme';

export function CalendarModeToggle() {
  const { colors } = usePaisaPalTheme();
  const calendarMode = usePaisaPalStore((s) => s.calendarMode);
  const setCalendarMode = usePaisaPalStore((s) => s.setCalendarMode);

  return (
    <View
      style={[
        styles.toggleTrack,
        { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
      ]}
    >
      {(['BS', 'AD'] as const).map((mode) => {
        const active = calendarMode === mode;
        return (
          <Pressable
            key={mode}
            onPress={() => setCalendarMode(mode)}
            style={[
              styles.togglePill,
              active && { backgroundColor: colors.primary },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Switch to ${mode} calendar`}
          >
            <Text
              style={[
                styles.toggleText,
                { color: active ? '#FFFFFF' : colors.textSecondary },
              ]}
            >
              {mode}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function MonthPeriodBar() {
  const { colors } = usePaisaPalTheme();
  const calendarMode = usePaisaPalStore((s) => s.calendarMode);
  const nepaliDigits = usePaisaPalStore((s) => s.nepaliDigits);
  const activePeriod = usePaisaPalStore((s) => s.activePeriod);
  const shiftActiveMonth = usePaisaPalStore((s) => s.shiftActiveMonth);
  const resetToCurrentMonth = usePaisaPalStore((s) => s.resetToCurrentMonth);

  const bounds = getMonthBoundsUtc(
    calendarMode,
    activePeriod.year,
    activePeriod.month,
    { nepaliDigits }
  );

  return (
    <View
      style={[
        styles.monthBar,
        { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
      ]}
    >
      <Pressable
        onPress={() => shiftActiveMonth(-1)}
        style={styles.navBtn}
        hitSlop={8}
        accessibilityLabel="Previous month"
      >
        <ChevronLeft size={20} color={colors.text} />
      </Pressable>

      <Pressable onPress={resetToCurrentMonth} style={styles.monthLabelWrap}>
        <Text style={[styles.monthLabel, { color: colors.text }]}>
          {bounds.label}
        </Text>
        <Text style={[styles.monthSub, { color: colors.textMuted }]}>
          {calendarMode === 'BS' ? 'Bikram Sambat' : 'Gregorian'} • Tap for today
        </Text>
      </Pressable>

      <Pressable
        onPress={() => shiftActiveMonth(1)}
        style={styles.navBtn}
        hitSlop={8}
        accessibilityLabel="Next month"
      >
        <ChevronRight size={20} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  toggleTrack: {
    flexDirection: 'row',
    borderRadius: RADIUS.full,
    padding: 3,
    borderWidth: 1,
  },
  togglePill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 8,
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabelWrap: {
    alignItems: 'center',
    flex: 1,
  },
  monthLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  monthSub: {
    fontSize: 11,
    marginTop: 1,
  },
});

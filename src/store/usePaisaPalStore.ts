import { create } from 'zustand';
import { initializeDatabase } from '@/db/database';
import { getPreference, setPreference } from '@/db/repository';
import {
  adDateToUtcTimestamp,
  bsDateToUtcTimestamp,
  getCurrentPeriod,
  shiftMonthPeriod,
  timestampToAd,
  timestampToBs,
  type CalendarMode,
  type MonthPeriod,
} from '@/features/calendar/bsCalendar';
import {
  readLockPreferencesSync,
  type LockSettingsSnapshot,
  type LockTimeoutSeconds,
} from '@/features/security/appLockService';
import type { ThemeMode } from '@/theme/theme';

interface PaisaPalState {
  isReady: boolean;
  calendarMode: CalendarMode;
  nepaliDigits: boolean;
  atmToCashTransfer: boolean;
  themeMode: ThemeMode;
  activePeriod: MonthPeriod;
  revision: number;

  // Phase 4: Local Biometric / PIN App Lock state
  appLockEnabled: boolean;
  biometricEnabled: boolean;
  lockTimeoutSec: LockTimeoutSeconds;
  pinLength: number;
  isLocked: boolean;

  // Onboarding & runtime Android permission sync
  onboardingCompleted: boolean;
  permissionsTick: number;

  initApp: () => void;
  reloadPreferences: () => void;
  setCalendarMode: (mode: CalendarMode) => void;
  toggleCalendarMode: () => void;
  setNepaliDigits: (enabled: boolean) => void;
  setAtmToCashTransfer: (enabled: boolean) => void;
  setThemeMode: (mode: ThemeMode) => void;
  shiftActiveMonth: (delta: number) => void;
  resetToCurrentMonth: () => void;
  bumpRevision: () => void;
  completeOnboarding: () => void;
  notifyPermissionsChanged: () => void;

  applyLockSettings: (snapshot: LockSettingsSnapshot) => void;
  lockApp: () => void;
  unlockApp: () => void;
}

export const usePaisaPalStore = create<PaisaPalState>((set, get) => ({
  isReady: false,
  calendarMode: 'BS',
  nepaliDigits: false,
  atmToCashTransfer: true,
  themeMode: 'system',
  activePeriod: getCurrentPeriod('BS'),
  revision: 0,

  appLockEnabled: false,
  biometricEnabled: false,
  lockTimeoutSec: 0,
  pinLength: 4,
  isLocked: false,
  onboardingCompleted: true,
  permissionsTick: 0,

  initApp: () => {
    if (get().isReady) return;
    initializeDatabase();

    const savedCal = getPreference('calendar_mode');
    const calendarMode: CalendarMode = savedCal === 'AD' ? 'AD' : 'BS';

    const savedDigits = getPreference('nepali_digits');
    const nepaliDigits = savedDigits === '1';

    const savedAtm = getPreference('atm_to_cash_transfer');
    const atmToCashTransfer = savedAtm !== '0';

    const savedTheme = getPreference('theme_mode');
    const themeMode: ThemeMode =
      savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : 'system';

    const onboardingCompleted = getPreference('onboarding_completed') === '1';

    const lockPrefs = readLockPreferencesSync();

    set({
      isReady: true,
      calendarMode,
      nepaliDigits,
      atmToCashTransfer,
      themeMode,
      activePeriod: getCurrentPeriod(calendarMode),
      appLockEnabled: lockPrefs.enabled,
      biometricEnabled: lockPrefs.biometricEnabled,
      lockTimeoutSec: lockPrefs.timeoutSec,
      pinLength: lockPrefs.pinLength,
      isLocked: lockPrefs.enabled,
      onboardingCompleted,
      revision: get().revision + 1,
    });
  },

  reloadPreferences: () => {
    const savedCal = getPreference('calendar_mode');
    const calendarMode: CalendarMode = savedCal === 'AD' ? 'AD' : 'BS';
    const nepaliDigits = getPreference('nepali_digits') === '1';
    const atmToCashTransfer = getPreference('atm_to_cash_transfer') !== '0';
    const savedTheme = getPreference('theme_mode');
    const themeMode: ThemeMode =
      savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : 'system';
    const lockPrefs = readLockPreferencesSync();

    set((state) => ({
      calendarMode,
      nepaliDigits,
      atmToCashTransfer,
      themeMode,
      appLockEnabled: lockPrefs.enabled,
      biometricEnabled: lockPrefs.biometricEnabled,
      lockTimeoutSec: lockPrefs.timeoutSec,
      pinLength: lockPrefs.pinLength,
      revision: state.revision + 1,
    }));
  },

  setCalendarMode: (nextMode) => {
    const { calendarMode: prevMode, activePeriod } = get();
    if (prevMode === nextMode) return;

    // Anchor around the middle of the currently viewed month so switching AD <-> BS lands on the corresponding month
    let anchorMs: number;
    try {
      anchorMs =
        prevMode === 'BS'
          ? bsDateToUtcTimestamp({
              year: activePeriod.year,
              month: activePeriod.month,
              day: 15,
            })
          : adDateToUtcTimestamp({
              year: activePeriod.year,
              month: activePeriod.month,
              day: 15,
            });
    } catch {
      anchorMs = Date.now();
    }

    const mapped =
      nextMode === 'BS' ? timestampToBs(anchorMs) : timestampToAd(anchorMs);

    setPreference('calendar_mode', nextMode);
    set({
      calendarMode: nextMode,
      activePeriod: { year: mapped.year, month: mapped.month },
    });
  },

  toggleCalendarMode: () => {
    const next = get().calendarMode === 'BS' ? 'AD' : 'BS';
    get().setCalendarMode(next);
  },

  setNepaliDigits: (enabled) => {
    setPreference('nepali_digits', enabled ? '1' : '0');
    set({ nepaliDigits: enabled });
  },

  setAtmToCashTransfer: (enabled) => {
    setPreference('atm_to_cash_transfer', enabled ? '1' : '0');
    set({ atmToCashTransfer: enabled });
  },

  setThemeMode: (mode) => {
    setPreference('theme_mode', mode);
    set({ themeMode: mode });
  },

  shiftActiveMonth: (delta) => {
    const { activePeriod, calendarMode } = get();
    set({
      activePeriod: shiftMonthPeriod(activePeriod, delta, calendarMode),
    });
  },

  resetToCurrentMonth: () => {
    set({ activePeriod: getCurrentPeriod(get().calendarMode) });
  },

  bumpRevision: () => {
    set((state) => ({ revision: state.revision + 1 }));
  },

  completeOnboarding: () => {
    setPreference('onboarding_completed', '1');
    set({ onboardingCompleted: true });
  },

  notifyPermissionsChanged: () => {
    set((state) => ({ permissionsTick: state.permissionsTick + 1 }));
  },

  applyLockSettings: (snapshot) => {
    set({
      appLockEnabled: snapshot.enabled,
      biometricEnabled: snapshot.biometricEnabled,
      lockTimeoutSec: snapshot.timeoutSec,
      pinLength: snapshot.pinLength,
      isLocked: snapshot.enabled ? get().isLocked : false,
    });
  },

  lockApp: () => {
    if (get().appLockEnabled) {
      set({ isLocked: true });
    }
  },

  unlockApp: () => {
    set({ isLocked: false });
  },
}));

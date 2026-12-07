export type ThemeMode = 'light' | 'dark' | 'system';

export interface PaisaPalColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  borderSubtle: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  accentGold: string;
  accentGoldSoft: string;
  accentMint: string;
  gain: string;
  gainSoft: string;
  expense: string;
  expenseSoft: string;
  transfer: string;
  transferSoft: string;
  warning: string;
  warningSoft: string;
  heroBg: string;
  heroBgSecondary: string;
  heroLossBg: string;
  heroText: string;
  heroTextMuted: string;
  heroLossTextMuted: string;
  tabBarBg: string;
  tabBarBorder: string;
  tabBarActive: string;
  tabBarInactive: string;
  tabBarActiveBg: string;
  tabBarActiveBorder: string;
  shadow: string;
}

export const LIGHT_COLORS: PaisaPalColors = {
  background: '#F3F7F6',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#EAF1EF',
  border: '#D7E4E0',
  borderSubtle: '#E7F0ED',
  text: '#0C211C',
  textSecondary: '#3E5751',
  textMuted: '#6E8780',
  primary: '#0F766E',
  primaryDark: '#064E3B',
  primarySoft: '#E2F5F0',
  accentGold: '#D97706',
  accentGoldSoft: '#FEF3C7',
  accentMint: '#10B981',
  gain: '#059669',
  gainSoft: '#DCFCE7',
  expense: '#DC2626',
  expenseSoft: '#FEE2E2',
  transfer: '#2563EB',
  transferSoft: '#DBEAFE',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  heroBg: '#064E3B',
  heroBgSecondary: '#0F766E',
  heroLossBg: '#7F1D1D',
  heroText: '#FFFFFF',
  heroTextMuted: '#A7F3D0',
  heroLossTextMuted: '#FECACA',
  tabBarBg: '#FFFFFF',
  tabBarBorder: '#DFEBE7',
  tabBarActive: '#0F766E',
  tabBarInactive: '#6E8780',
  tabBarActiveBg: '#E2F5F0',
  tabBarActiveBorder: '#B8E6DB',
  shadow: 'rgba(6, 78, 59, 0.08)',
};

export const DARK_COLORS: PaisaPalColors = {
  background: '#071411',
  surface: '#0E201C',
  surfaceElevated: '#132A25',
  surfaceMuted: '#162F2A',
  border: '#1F3F38',
  borderSubtle: '#17302B',
  text: '#ECFDF5',
  textSecondary: '#A7C4BC',
  textMuted: '#6F938A',
  primary: '#14B8A6',
  primaryDark: '#0F766E',
  primarySoft: '#0E3631',
  accentGold: '#F59E0B',
  accentGoldSoft: '#3B2809',
  accentMint: '#34D399',
  gain: '#34D399',
  gainSoft: '#0B3527',
  expense: '#F87171',
  expenseSoft: '#3D1517',
  transfer: '#60A5FA',
  transferSoft: '#132B4C',
  warning: '#FBBF24',
  warningSoft: '#3B2B0A',
  heroBg: '#09382C',
  heroBgSecondary: '#0F5C53',
  heroLossBg: '#58131A',
  heroText: '#FFFFFF',
  heroTextMuted: '#A7F3D0',
  heroLossTextMuted: '#FECACA',
  tabBarBg: '#0B1A17',
  tabBarBorder: '#18332D',
  tabBarActive: '#2DD4BF',
  tabBarInactive: '#5E736E',
  tabBarActiveBg: 'rgba(45, 212, 191, 0.18)',
  tabBarActiveBorder: 'rgba(45, 212, 191, 0.42)',
  shadow: 'rgba(0, 0, 0, 0.35)',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  full: 999,
} as const;

export function getThemeColors(scheme: 'light' | 'dark'): PaisaPalColors {
  return scheme === 'dark' ? DARK_COLORS : LIGHT_COLORS;
}

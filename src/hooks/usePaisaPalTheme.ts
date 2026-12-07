import { useColorScheme } from 'react-native';
import { usePaisaPalStore } from '@/store/usePaisaPalStore';
import { getThemeColors, type PaisaPalColors } from '@/theme/theme';

export function usePaisaPalTheme(): {
  colors: PaisaPalColors;
  scheme: 'light' | 'dark';
  isDark: boolean;
} {
  const systemScheme = useColorScheme();
  const themeMode = usePaisaPalStore((s) => s.themeMode);

  const scheme: 'light' | 'dark' =
    themeMode === 'system'
      ? systemScheme === 'dark'
        ? 'dark'
        : 'light'
      : themeMode;

  return {
    colors: getThemeColors(scheme),
    scheme,
    isDark: scheme === 'dark',
  };
}

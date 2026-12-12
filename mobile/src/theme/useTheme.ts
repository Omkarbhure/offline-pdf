import { useColorScheme } from 'react-native';
import { useAppStore } from '../store/useAppStore';
import { resolveThemePalette, ThemePalette } from './colors';

export function useTheme(): ThemePalette {
  const preference = useAppStore((state) => state.themePreference);
  const systemScheme = useColorScheme();
  return resolveThemePalette(preference, systemScheme);
}

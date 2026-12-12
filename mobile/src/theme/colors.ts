import { useColorScheme } from 'react-native';
import { ThemePreference } from '../types/models';

export interface ThemePalette {
  mode: 'light' | 'dark';
  background: string;
  surface: string;
  surfaceBorder: string;
  textPrimary: string;
  textSecondary: string;
  primary: string;
  primaryPressed: string;
  selectionTint: string;
  success: string;
  successPressed: string;
  danger: string;
  dangerTint: string;
  badgeSurface: string;
  tabBarBackground: string;
}

/**
 * 60-30-10 Design System Tokens (Trust Blue + Emerald Green)
 * Light Mode: 60% #F8FAFC, 30% #FFFFFF, 10% #2563EB / #10B981
 */
export const LIGHT_PALETTE: ThemePalette = {
  mode: 'light',
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceBorder: '#E2E8F0',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  primary: '#2563EB',
  primaryPressed: '#1D4ED8',
  selectionTint: '#EFF6FF',
  success: '#10B981',
  successPressed: '#059669',
  danger: '#DC2626',
  dangerTint: '#FEF2F2',
  badgeSurface: '#ECFDF5',
  tabBarBackground: '#FFFFFF',
};

/**
 * Dark Mode: 60% #0B0F19, 30% #161B26, 10% #2563EB / #10B981
 */
export const DARK_PALETTE: ThemePalette = {
  mode: 'dark',
  background: '#0B0F19',
  surface: '#161B26',
  surfaceBorder: '#2D3748',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  primary: '#2563EB',
  primaryPressed: '#1D4ED8',
  selectionTint: '#1E293B',
  success: '#10B981',
  successPressed: '#059669',
  danger: '#F87171',
  dangerTint: '#2A161B',
  badgeSurface: '#064E3B',
  tabBarBackground: '#161B26',
};

export function resolveThemePalette(
  preference: ThemePreference,
  systemScheme: ReturnType<typeof useColorScheme>,
): ThemePalette {
  if (preference === 'light') {
    return LIGHT_PALETTE;
  }
  if (preference === 'dark') {
    return DARK_PALETTE;
  }
  return systemScheme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}

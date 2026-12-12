import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import { useTheme } from '../theme/useTheme';

/**
 * Displays an explicit on-device privacy badge confirming zero network access.
 */
export function OfflineBadge() {
  const theme = useTheme();

  return (
    <View
      accessibilityRole="text"
      accessibilityLabel="Offline and Private: all processing happens locally"
      style={[
        styles.badge,
        {
          backgroundColor: theme.badgeSurface,
          borderColor: theme.success,
        },
      ]}
    >
      <ShieldCheck size={14} color={theme.success} strokeWidth={2.2} />
      <Text style={[styles.label, { color: theme.success }]}>Offline & Private</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});

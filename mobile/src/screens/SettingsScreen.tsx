import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EyeOff, FileText, ShieldCheck, Trash2, X } from 'lucide-react-native';
import {
  PRIVACY_POLICY_EFFECTIVE_DATE,
  PRIVACY_POLICY_SECTIONS,
} from '../constants/privacyPolicyHtml';
import { clearAllHistory, setHistorySavingEnabled } from '../services/historyService';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/useTheme';
import { ThemePreference } from '../types/models';
import { cleanupTempPaths } from '../utils/tempCache';

const THEME_OPTIONS: { id: ThemePreference; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

/**
 * Settings Screen:
 * Manages Light/Dark/System theme and offline privacy policy verification.
 */
export function SettingsScreen() {
  const theme = useTheme();
  const themePreference = useAppStore((state) => state.themePreference);
  const setThemePreference = useAppStore((state) => state.setThemePreference);
  const history = useAppStore((state) => state.history);
  const clearHistoryStore = useAppStore((state) => state.clearHistory);
  const dontSaveHistory = useAppStore((state) => state.dontSaveHistory);
  const setDontSaveHistory = useAppStore((state) => state.setDontSaveHistory);

  const [privacyModalVisible, setPrivacyModalVisible] = useState(false);

  const handleToggleDontSaveHistory = (value: boolean) => {
    setDontSaveHistory(value);
    setHistorySavingEnabled(!value).catch(() => {});
  };

  const handleClearHistory = () => {
    Alert.alert(
      'Clear History?',
      'Deletes all saved conversion records from SQLite and removes internal output copies.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear History',
          style: 'destructive',
          onPress: () => {
            const outputPaths = history.map((item) => item.outputPath);
            clearAllHistory()
              .then(() => {
                clearHistoryStore();
                return cleanupTempPaths(outputPaths);
              })
              .then(() => {
                Alert.alert('History Cleared', 'All saved local conversion records have been removed.');
              })
              .catch(() => {
                Alert.alert('Error', 'Unable to clear history.');
              });
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safeArea, { backgroundColor: theme.background }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={[styles.screenTitle, { color: theme.textPrimary }]}>Settings</Text>

        {/* Privacy Verification Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.badgeSurface, borderColor: theme.success },
          ]}
        >
          <View style={styles.rowGap}>
            <ShieldCheck size={20} color={theme.success} />
            <View style={styles.flexOne}>
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                Offline Verified (0 Network Permissions)
              </Text>
              <Text style={[styles.cardDesc, { color: theme.textSecondary }]}>
                INTERNET permission is stripped at manifest merge time.
              </Text>
            </View>
          </View>
          <Pressable
            onPress={() => setPrivacyModalVisible(true)}
            accessibilityRole="button"
            style={[
              styles.actionRow,
              { backgroundColor: theme.surface, borderColor: theme.success },
            ]}
          >
            <FileText size={18} color={theme.success} />
            <Text style={[styles.actionRowText, { color: theme.textPrimary }]}>
              Read Offline Privacy Policy
            </Text>
          </Pressable>
        </View>

        {/* Theme Switcher */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
          ]}
        >
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Appearance</Text>
          <View style={styles.segmentedRow}>
            {THEME_OPTIONS.map((option) => {
              const active = themePreference === option.id;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => setThemePreference(option.id)}
                  style={[
                    styles.segmentBtn,
                    {
                      backgroundColor: active ? theme.primary : theme.background,
                      borderColor: active ? theme.primary : theme.surfaceBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      active ? styles.segmentTextActive : { color: theme.textPrimary },
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Conversion History Privacy Controls */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
          ]}
        >
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
            History Privacy
          </Text>

          <View style={styles.switchRow}>
            <View style={styles.switchLabelWrap}>
              <EyeOff size={18} color={theme.primary} />
              <View style={styles.flexOne}>
                <Text style={[styles.actionRowText, { color: theme.textPrimary }]}>
                  Don&apos;t save history
                </Text>
                <Text style={[styles.cardDesc, { color: theme.textSecondary }]}>
                  Skip recording filenames and output paths in local SQLite.
                </Text>
              </View>
            </View>
            <Switch
              value={dontSaveHistory}
              onValueChange={handleToggleDontSaveHistory}
              accessibilityLabel="Don't save history"
              trackColor={{ false: theme.surfaceBorder, true: theme.primary }}
            />
          </View>

          <Pressable
            onPress={handleClearHistory}
            accessibilityRole="button"
            style={[
              styles.actionRow,
              { backgroundColor: theme.dangerTint, borderColor: theme.danger },
            ]}
          >
            <Trash2 size={18} color={theme.danger} />
            <Text style={[styles.actionRowText, { color: theme.danger }]}>
              Clear History ({history.length})
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Embedded Offline Privacy Policy Modal */}
      <Modal
        visible={privacyModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setPrivacyModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <View>
                <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
                  Privacy Policy
                </Text>
                <Text style={[styles.modalDate, { color: theme.textSecondary }]}>
                  Effective {PRIVACY_POLICY_EFFECTIVE_DATE} · Stored Offline
                </Text>
              </View>
              <Pressable
                onPress={() => setPrivacyModalVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close privacy policy"
                style={styles.modalCloseBtn}
              >
                <X size={20} color={theme.textSecondary} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody}>
              {PRIVACY_POLICY_SECTIONS.map((section) => (
                <View key={section.heading} style={styles.policySection}>
                  <Text style={[styles.policyHeading, { color: theme.primary }]}>
                    {section.heading}
                  </Text>
                  <Text style={[styles.policyText, { color: theme.textPrimary }]}>
                    {section.body}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 28 },
  screenTitle: { fontSize: 22, fontWeight: '800', marginBottom: 4 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flexOne: { flex: 1 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  cardDesc: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  segmentedRow: { flexDirection: 'row', gap: 8 },
  segmentBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: { fontSize: 14, fontWeight: '700' },
  segmentTextActive: { color: '#FFFFFF' },
  actionRow: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  actionRowText: { flex: 1, fontSize: 14, fontWeight: '600' },
  switchRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchLabelWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '85%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  modalDate: { fontSize: 12, marginTop: 2 },
  modalCloseBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: { gap: 14, paddingBottom: 20 },
  policySection: { gap: 4 },
  policyHeading: { fontSize: 14, fontWeight: '700' },
  policyText: { fontSize: 14, lineHeight: 20 },
});

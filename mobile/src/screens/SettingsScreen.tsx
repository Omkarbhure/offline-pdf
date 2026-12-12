import React, { useEffect, useState } from 'react';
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
import DocumentPicker from 'react-native-document-picker';
import RNFS from 'react-native-fs';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FileText, FolderOpen, RefreshCw, ShieldCheck, Trash2, X } from 'lucide-react-native';
import {
  PRIVACY_POLICY_EFFECTIVE_DATE,
  PRIVACY_POLICY_SECTIONS,
} from '../constants/privacyPolicyHtml';
import {
  loadFolderWatcherConfig,
  pickWatchedFolder,
  runFolderWatchSweep,
  setFolderWatchActive,
} from '../services/batch/folderWatcherService';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/useTheme';
import { FolderWatchPreset, ThemePreference } from '../types/models';
import { formatBytes } from '../utils/formatters';
import { TEMP_JOBS_DIR, TEMP_PICKER_DIR, cleanupTempPaths } from '../utils/tempCache';

const THEME_OPTIONS: { id: ThemePreference; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

const WATCH_PRESETS: { id: FolderWatchPreset; label: string }[] = [
  { id: 'COMPRESS_PDF', label: 'Auto Compress PDFs' },
  { id: 'PDF_TO_IMAGES', label: 'Auto PDF → JPG' },
  { id: 'IMAGES_TO_PDF', label: 'Auto Images → PDF' },
];

/**
 * Settings Screen (Screen 7 of 7):
 * Manages Light/Dark/System theme, default save folder, temp cache purge,
 * privacy verification, and the offline Auto-Convert Folder Watcher toggle.
 */
export function SettingsScreen() {
  const theme = useTheme();
  const themePreference = useAppStore((state) => state.themePreference);
  const setThemePreference = useAppStore((state) => state.setThemePreference);
  const defaultOutputDir = useAppStore((state) => state.defaultOutputDir);
  const setDefaultOutputDir = useAppStore((state) => state.setDefaultOutputDir);
  const folderWatchEnabled = useAppStore((state) => state.folderWatchEnabled);
  const watchedFolderUri = useAppStore((state) => state.watchedFolderUri);
  const watchedFolderName = useAppStore((state) => state.watchedFolderName);
  const folderWatchPreset = useAppStore((state) => state.folderWatchPreset);
  const setFolderWatchEnabled = useAppStore((state) => state.setFolderWatchEnabled);
  const setWatchedFolder = useAppStore((state) => state.setWatchedFolder);
  const setFolderWatchPreset = useAppStore((state) => state.setFolderWatchPreset);
  const prependHistoryItem = useAppStore((state) => state.prependHistoryItem);

  const [sweeping, setSweeping] = useState(false);
  const [privacyModalVisible, setPrivacyModalVisible] = useState(false);

  useEffect(() => {
    loadFolderWatcherConfig()
      .then((cfg) => {
        setFolderWatchEnabled(cfg.enabled);
        if (cfg.folderUri) {
          setWatchedFolder(cfg.folderUri, cfg.folderName);
        }
        setFolderWatchPreset(cfg.preset);
      })
      .catch(() => {});
  }, [setFolderWatchEnabled, setFolderWatchPreset, setWatchedFolder]);

  const handleToggleFolderWatch = async (nextValue: boolean) => {
    if (nextValue && !watchedFolderUri) {
      const picked = await pickWatchedFolder();
      if (!picked) {
        return;
      }
      setWatchedFolder(picked.uri, picked.name);
      await setFolderWatchActive(true, picked.uri, picked.name, folderWatchPreset);
      setFolderWatchEnabled(true);
      return;
    }

    await setFolderWatchActive(nextValue, watchedFolderUri, watchedFolderName, folderWatchPreset);
    setFolderWatchEnabled(nextValue);
  };

  const handlePickWatchFolder = async () => {
    const picked = await pickWatchedFolder();
    if (!picked) {
      return;
    }
    setWatchedFolder(picked.uri, picked.name);
    await setFolderWatchActive(folderWatchEnabled, picked.uri, picked.name, folderWatchPreset);
  };

  const handleSweepNow = async () => {
    setSweeping(true);
    const controller = new AbortController();
    try {
      const res = await runFolderWatchSweep(controller.signal);
      res.newHistoryItems.forEach((item) => prependHistoryItem(item));
      Alert.alert(
        'Folder Sweep Complete',
        res.processedCount > 0
          ? `Converted ${res.processedCount} new file(s) offline.`
          : 'No new unprocessed files found.',
      );
    } finally {
      setSweeping(false);
    }
  };

  const handleSelectDefaultOutputDir = async () => {
    try {
      const dir = await DocumentPicker.pickDirectory();
      if (dir?.uri) {
        setDefaultOutputDir(dir.uri);
      }
    } catch (error) {
      if (!DocumentPicker.isCancel(error)) {
        Alert.alert('Directory Error', 'Unable to choose save directory.');
      }
    }
  };

  const handleClearTempCache = async () => {
    let freedBytes = 0;
    for (const dir of [TEMP_PICKER_DIR, TEMP_JOBS_DIR]) {
      if (await RNFS.exists(dir)) {
        const entries = await RNFS.readDir(dir);
        freedBytes += entries.reduce((sum, entry) => sum + (entry.size || 0), 0);
      }
    }
    await cleanupTempPaths([TEMP_PICKER_DIR, TEMP_JOBS_DIR]);
    Alert.alert('Temp Cache Cleared', `Freed ${formatBytes(freedBytes)} of temporary files.`);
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

        {/* Auto-Convert Folder Watcher (v2 Roadmap) */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
          ]}
        >
          <View style={styles.switchRow}>
            <View style={styles.flexOne}>
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                Auto-Convert Folder Watch
              </Text>
              <Text style={[styles.cardDesc, { color: theme.textSecondary }]}>
                Detect and convert new offline files via WorkManager / BGAppRefreshTask
              </Text>
            </View>
            <Switch
              value={folderWatchEnabled}
              onValueChange={handleToggleFolderWatch}
              trackColor={{ false: theme.surfaceBorder, true: theme.primary }}
            />
          </View>

          <Pressable
            onPress={handlePickWatchFolder}
            style={[
              styles.actionRow,
              { backgroundColor: theme.background, borderColor: theme.surfaceBorder },
            ]}
          >
            <FolderOpen size={18} color={theme.primary} />
            <Text numberOfLines={1} style={[styles.actionRowText, { color: theme.textPrimary }]}>
              {watchedFolderName ? `Folder: ${watchedFolderName}` : 'Choose Watched Folder'}
            </Text>
          </Pressable>

          <View style={styles.presetRow}>
            {WATCH_PRESETS.map((preset) => {
              const active = folderWatchPreset === preset.id;
              return (
                <Pressable
                  key={preset.id}
                  onPress={async () => {
                    setFolderWatchPreset(preset.id);
                    await setFolderWatchActive(
                      folderWatchEnabled,
                      watchedFolderUri,
                      watchedFolderName,
                      preset.id,
                    );
                  }}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: active ? theme.selectionTint : theme.background,
                      borderColor: active ? theme.primary : theme.surfaceBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.presetText,
                      { color: active ? theme.primary : theme.textSecondary },
                    ]}
                  >
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {folderWatchEnabled && watchedFolderUri !== '' && (
            <Pressable
              onPress={handleSweepNow}
              disabled={sweeping}
              style={[styles.sweepBtn, { backgroundColor: theme.primary }]}
            >
              <RefreshCw size={16} color="#FFFFFF" />
              <Text style={styles.sweepBtnText}>
                {sweeping ? 'Scanning Folder...' : 'Run Offline Sweep Now'}
              </Text>
            </Pressable>
          )}
        </View>

        {/* Storage & Cache */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
          ]}
        >
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Storage</Text>
          <Pressable
            onPress={handleSelectDefaultOutputDir}
            style={[
              styles.actionRow,
              { backgroundColor: theme.background, borderColor: theme.surfaceBorder },
            ]}
          >
            <FolderOpen size={18} color={theme.primary} />
            <Text numberOfLines={1} style={[styles.actionRowText, { color: theme.textPrimary }]}>
              {defaultOutputDir || 'Default: App Documents/outputs'}
            </Text>
          </Pressable>

          <Pressable
            onPress={handleClearTempCache}
            style={[
              styles.actionRow,
              { backgroundColor: theme.dangerTint, borderColor: theme.danger },
            ]}
          >
            <Trash2 size={18} color={theme.danger} />
            <Text style={[styles.actionRowText, { color: theme.danger }]}>
              Clear Temp Cache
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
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
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    minHeight: 40,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  presetText: { fontSize: 12, fontWeight: '700' },
  sweepBtn: {
    minHeight: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  sweepBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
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

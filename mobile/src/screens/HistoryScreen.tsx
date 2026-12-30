import React, { useCallback } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import RNFS from 'react-native-fs';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp, useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Clock, Eye, FileText, Share2, Trash2 } from 'lucide-react-native';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { shareLocalFile } from '../services/file/exportService';
import { clearAllHistory, deleteHistoryItem, getHistoryItems } from '../services/historyService';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/useTheme';
import { HistoryItem } from '../types/models';
import {
  formatBytes,
  formatOperationLabel,
  formatRelativeDate,
} from '../utils/formatters';
import { cleanupTempPaths, normalizeFsPath } from '../utils/tempCache';

type HistoryNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'History'>,
  NativeStackNavigationProp<RootStackParamList>
>;

/**
 * Local Conversion History Screen (Screen 6 of 7):
 * Queries SQLite HistoryItem rows and provides Open, Share, and Delete actions
 * with resilient handling when external files have been removed.
 */
export function HistoryScreen() {
  const theme = useTheme();
  const navigation = useNavigation<HistoryNavigationProp>();

  const history = useAppStore((state) => state.history);
  const dontSaveHistory = useAppStore((state) => state.dontSaveHistory);
  const setHistory = useAppStore((state) => state.setHistory);
  const removeHistoryItemById = useAppStore((state) => state.removeHistoryItemById);
  const clearHistoryStore = useAppStore((state) => state.clearHistory);

  useFocusEffect(
    useCallback(() => {
      getHistoryItems()
        .then(setHistory)
        .catch(() => {});
    }, [setHistory]),
  );

  const handleDelete = async (item: HistoryItem) => {
    await deleteHistoryItem(item.id);
    removeHistoryItemById(item.id);
    await cleanupTempPaths([item.outputPath]);
  };

  const handleClearAllHistory = () => {
    Alert.alert(
      'Clear All History?',
      'Removes all saved history records and deletes their internal output copies.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear History',
          style: 'destructive',
          onPress: () => {
            const pathsToRemove = history.map((entry) => entry.outputPath);
            clearAllHistory()
              .then(() => {
                clearHistoryStore();
                return cleanupTempPaths(pathsToRemove);
              })
              .catch(() => {
                Alert.alert('Error', 'Unable to clear history.');
              });
          },
        },
      ],
    );
  };

  const handleOpen = async (item: HistoryItem) => {
    const cleanPath = normalizeFsPath(item.outputPath);
    const exists = await RNFS.exists(cleanPath);
    if (!exists) {
      Alert.alert(
        'File Not Found',
        'Output file no longer exists on device. Remove this entry from history?',
        [
          { text: 'Keep', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: () => {
              handleDelete(item).catch(() => {});
            },
          },
        ],
      );
      return;
    }

    navigation.navigate('PdfViewer', {
      filePath: item.outputPath,
      title: formatOperationLabel(item.operationType),
    });
  };

  const handleShare = async (item: HistoryItem) => {
    try {
      await shareLocalFile(item.outputPath, formatOperationLabel(item.operationType));
    } catch {
      Alert.alert('File Unavailable', 'Output file no longer exists on device.');
    }
  };

  const renderItem = ({ item }: { item: HistoryItem }) => (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
      ]}
    >
      <View style={styles.cardTop}>
        <View style={[styles.iconBadge, { backgroundColor: theme.selectionTint }]}>
          <FileText size={20} color={theme.primary} />
        </View>
        <View style={styles.metaCol}>
          <Text style={[styles.opTitle, { color: theme.textPrimary }]}>
            {formatOperationLabel(item.operationType)}
          </Text>
          <Text
            numberOfLines={1}
            style={[styles.inputNames, { color: theme.textSecondary }]}
          >
            {item.inputNames.join(', ')}
          </Text>
          <Text style={[styles.statsText, { color: theme.textSecondary }]}>
            {formatBytes(item.outputSizeBytes)} · {formatRelativeDate(item.createdAt)}
          </Text>
        </View>
      </View>

      <View style={styles.actionsRow}>
        <Pressable
          onPress={() => {
            handleOpen(item).catch(() => {});
          }}
          accessibilityRole="button"
          style={[
            styles.actionBtn,
            { backgroundColor: theme.background, borderColor: theme.surfaceBorder },
          ]}
        >
          <Eye size={16} color={theme.primary} />
          <Text style={[styles.actionText, { color: theme.textPrimary }]}>Open</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            handleShare(item).catch(() => {});
          }}
          accessibilityRole="button"
          style={[
            styles.actionBtn,
            { backgroundColor: theme.background, borderColor: theme.surfaceBorder },
          ]}
        >
          <Share2 size={16} color={theme.primary} />
          <Text style={[styles.actionText, { color: theme.textPrimary }]}>Share</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            handleDelete(item).catch(() => {});
          }}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${formatOperationLabel(item.operationType)}`}
          style={[
            styles.deleteBtn,
            { backgroundColor: theme.dangerTint, borderColor: theme.danger },
          ]}
        >
          <Trash2 size={16} color={theme.danger} />
        </Pressable>
      </View>
    </View>
  );

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safeArea, { backgroundColor: theme.background }]}
    >
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.title, { color: theme.textPrimary }]}>
              Conversion History
            </Text>
            <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
              {dontSaveHistory
                ? 'History saving is paused in Settings'
                : 'Stored locally on your device'}
            </Text>
          </View>

          {history.length > 0 && (
            <Pressable
              onPress={handleClearAllHistory}
              accessibilityRole="button"
              accessibilityLabel="Clear History"
              style={[
                styles.clearAllBtn,
                { backgroundColor: theme.dangerTint, borderColor: theme.danger },
              ]}
            >
              <Trash2 size={15} color={theme.danger} />
              <Text style={[styles.clearAllText, { color: theme.danger }]}>
                Clear History
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      {history.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={[styles.emptyIcon, { backgroundColor: theme.selectionTint }]}>
            <Clock size={28} color={theme.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
            No Conversions Yet
          </Text>
          <Text style={[styles.emptyDesc, { color: theme.textSecondary }]}>
            Completed PDFs, images, and OCR exports will appear here for quick offline access.
          </Text>
        </View>
      ) : (
        <FlatList
          data={history}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  clearAllBtn: {
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  clearAllText: { fontSize: 13, fontWeight: '700' },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 13, marginTop: 2 },
  listContent: { padding: 16, gap: 12, paddingBottom: 28 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaCol: { flex: 1, minWidth: 0 },
  opTitle: { fontSize: 15, fontWeight: '700' },
  inputNames: { fontSize: 13, marginTop: 2 },
  statsText: { fontSize: 12, marginTop: 2 },
  actionsRow: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionText: { fontSize: 13, fontWeight: '700' },
  deleteBtn: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 10,
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 17, fontWeight: '700' },
  emptyDesc: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
});

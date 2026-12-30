import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowRight, Clock, FileText } from 'lucide-react-native';
import { OfflineBadge } from '../components/OfflineBadge';
import { ToolCard } from '../components/ToolCard';
import { PDF_TOOLS } from '../constants/tools';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/useTheme';
import { ToolDefinition } from '../types/models';
import { formatBytes, formatOperationLabel } from '../utils/formatters';

type HomeNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Home'>,
  NativeStackNavigationProp<RootStackParamList>
>;

/**
 * Home Screen (Screen 1 of 7):
 * Features a 2-column tool grid for all 7 PDF tools, an "Offline & Private"
 * privacy badge, and quick access to the most recent local conversion.
 */
export function HomeScreen() {
  const theme = useTheme();
  const navigation = useNavigation<HomeNavigationProp>();
  const setActiveTool = useAppStore((state) => state.setActiveTool);
  const history = useAppStore((state) => state.history);

  const latestItem = history[0] ?? null;

  const handleSelectTool = (tool: ToolDefinition) => {
    setActiveTool(tool.id);
    navigation.navigate('FilePicker', { toolId: tool.id });
  };

  // Chunk tools into pairs so odd counts (7 tools) render cleanly in a 2-column grid
  const toolRows: ToolDefinition[][] = [];
  for (let i = 0; i < PDF_TOOLS.length; i += 2) {
    toolRows.push(PDF_TOOLS.slice(i, i + 2));
  }

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safeArea, { backgroundColor: theme.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Brand Header + Offline & Private Badge */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={[styles.logoBox, { backgroundColor: theme.primary }]}>
              <FileText size={20} color="#FFFFFF" strokeWidth={2.2} />
            </View>
            <View style={styles.brandTextWrap}>
              <Text style={[styles.appTitle, { color: theme.textPrimary }]}>
                OfflinePDF
              </Text>
              <Text style={[styles.appSubtitle, { color: theme.textSecondary }]}>
                On-device PDF toolkit
              </Text>
            </View>
          </View>

          <OfflineBadge />
        </View>

        {/* Quick-access banner for most recent output when available */}
        {latestItem && (
          <Pressable
            onPress={() =>
              navigation.navigate('PdfViewer', {
                filePath: latestItem.outputPath,
                title: formatOperationLabel(latestItem.operationType),
              })
            }
            accessibilityRole="button"
            accessibilityLabel="Open most recent conversion"
            style={({ pressed }) => [
              styles.recentCard,
              {
                backgroundColor: pressed ? theme.selectionTint : theme.surface,
                borderColor: theme.surfaceBorder,
              },
            ]}
          >
            <View style={styles.recentLeft}>
              <Clock size={18} color={theme.primary} />
              <View style={styles.recentMeta}>
                <Text
                  numberOfLines={1}
                  style={[styles.recentTitle, { color: theme.textPrimary }]}
                >
                  Recent: {formatOperationLabel(latestItem.operationType)}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.recentSubtitle, { color: theme.textSecondary }]}
                >
                  {latestItem.inputNames.join(', ')} · {formatBytes(latestItem.outputSizeBytes)}
                </Text>
              </View>
            </View>
            <ArrowRight size={18} color={theme.textSecondary} />
          </Pressable>
        )}

        {/* Section Heading */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
            PDF Tools
          </Text>
          <Text style={[styles.sectionHint, { color: theme.textSecondary }]}>
            Pick a tool to start (3 taps or less)
          </Text>
        </View>

        {/* 2-Column Tool Grid */}
        <View style={styles.grid}>
          {toolRows.map((row, rowIndex) => (
            <View key={`row-${rowIndex}`} style={styles.gridRow}>
              {row.map((tool) => (
                <ToolCard key={tool.id} tool={tool} onPress={handleSelectTool} />
              ))}
              {row.length === 1 && <View style={styles.gridSpacer} />}
            </View>
          ))}
        </View>

        <View
          style={[
            styles.limitsNote,
            { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
          ]}
        >
          <Text style={[styles.limitsNoteText, { color: theme.textSecondary }]}>
            Encrypted PDFs open in PDF Viewer only (unprotect before converting). For PDF→DOCX or PDF→XLSX, use the LocalPDF Web app.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 20,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  logoBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTextWrap: {
    flexShrink: 1,
  },
  appTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  appSubtitle: {
    fontSize: 12,
    fontWeight: '500',
  },
  recentCard: {
    minHeight: 56,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 20,
  },
  recentLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  recentMeta: {
    flex: 1,
  },
  recentTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  recentSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  sectionHeader: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  sectionHint: {
    fontSize: 13,
    marginTop: 2,
  },
  grid: {
    gap: 12,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 12,
  },
  gridSpacer: {
    flex: 1,
  },
  limitsNote: {
    marginTop: 16,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  limitsNoteText: {
    fontSize: 12,
    lineHeight: 17,
  },
});

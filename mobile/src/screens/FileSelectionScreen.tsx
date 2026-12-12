import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertCircle, ArrowRight, FilePlus2, FileType, Plus } from 'lucide-react-native';
import { ReorderableFileList } from '../components/ReorderableFileList';
import { getToolById } from '../constants/tools';
import { useFilePicker } from '../hooks/useFilePicker';
import { RootStackParamList } from '../navigation/types';
import { useTheme } from '../theme/useTheme';

type Props = NativeStackScreenProps<RootStackParamList, 'FilePicker'>;

/**
 * File Picker & Selection List Screen (Screen 2 of 7):
 * Wraps Android SAF picking, displays selected file cards with safe truncation
 * and drag-to-reorder controls, and pins "Next: Options" in the thumb zone.
 */
export function FileSelectionScreen({ route, navigation }: Props) {
  const theme = useTheme();
  const { toolId } = route.params;
  const tool = getToolById(toolId);

  const {
    files,
    picking,
    pickerError,
    pickFiles,
    removeFile,
    reorderFiles,
  } = useFilePicker(toolId);

  const minRequired = toolId === 'merge-pdfs' ? 2 : 1;
  const canProceed = files.length >= minRequired;
  const isTextTool = toolId === 'text-to-pdf';

  const handleNext = () => {
    if (!canProceed && !isTextTool) {
      return;
    }
    if (toolId === 'annotate-pdf') {
      navigation.navigate('AnnotatePdf');
      return;
    }
    navigation.navigate('ToolOptions', { toolId });
  };

  return (
    <SafeAreaView
      edges={['bottom']}
      style={[styles.safeArea, { backgroundColor: theme.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Tool Context Banner */}
        <View
          style={[
            styles.headerCard,
            { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
          ]}
        >
          <Text style={[styles.toolTitle, { color: theme.textPrimary }]}>
            {tool.title}
          </Text>
          <Text style={[styles.toolSubtitle, { color: theme.textSecondary }]}>
            {tool.allowMultiple
              ? 'Select multiple files from storage and drag or tap arrows to set their order.'
              : 'Select a file from device storage using Android Storage Access Framework.'}
          </Text>
        </View>

        {pickerError && (
          <View
            accessibilityRole="alert"
            style={[
              styles.errorBanner,
              { backgroundColor: theme.dangerTint, borderColor: theme.danger },
            ]}
          >
            <AlertCircle size={18} color={theme.danger} />
            <Text style={[styles.errorText, { color: theme.danger }]}>
              {pickerError}
            </Text>
          </View>
        )}

        {/* Pick / Add Files Button */}
        <Pressable
          onPress={pickFiles}
          disabled={picking}
          accessibilityRole="button"
          accessibilityLabel={files.length > 0 && tool.allowMultiple ? 'Add more files' : 'Select files'}
          style={({ pressed }) => [
            styles.pickZone,
            {
              backgroundColor: pressed ? theme.selectionTint : theme.surface,
              borderColor: theme.primary,
            },
          ]}
        >
          {picking ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <View style={styles.pickZoneContent}>
              <View style={[styles.pickIconWrap, { backgroundColor: theme.selectionTint }]}>
                {files.length > 0 && tool.allowMultiple ? (
                  <Plus size={22} color={theme.primary} />
                ) : (
                  <FilePlus2 size={22} color={theme.primary} />
                )}
              </View>
              <Text style={[styles.pickTitle, { color: theme.textPrimary }]}>
                {files.length > 0 && tool.allowMultiple
                  ? 'Add More Files'
                  : files.length > 0
                    ? 'Replace Selected File'
                    : 'Tap to Select from Storage'}
              </Text>
              <Text style={[styles.pickHint, { color: theme.textSecondary }]}>
                Files stay local on your device
              </Text>
            </View>
          )}
        </Pressable>

        {isTextTool && files.length === 0 && (
          <Pressable
            onPress={() => navigation.navigate('ToolOptions', { toolId })}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.secondaryAction,
              {
                backgroundColor: pressed ? theme.selectionTint : theme.surface,
                borderColor: theme.surfaceBorder,
              },
            ]}
          >
            <FileType size={18} color={theme.primary} />
            <Text style={[styles.secondaryActionText, { color: theme.textPrimary }]}>
              Type or Paste Plain Text Directly
            </Text>
          </Pressable>
        )}

        {/* Selected Queue */}
        {files.length > 0 && (
          <View style={styles.queueSection}>
            <View style={styles.queueHeader}>
              <Text style={[styles.queueTitle, { color: theme.textPrimary }]}>
                Selected Files ({files.length})
              </Text>
              {tool.supportsReorder && files.length > 1 && (
                <Text style={[styles.queueHint, { color: theme.textSecondary }]}>
                  Drag grip or use arrows
                </Text>
              )}
            </View>

            <ReorderableFileList
              files={files}
              supportsReorder={tool.supportsReorder}
              onRemove={removeFile}
              onReorder={reorderFiles}
            />

            {toolId === 'merge-pdfs' && files.length < 2 && (
              <Text style={[styles.requirementHint, { color: theme.textSecondary }]}>
                Add at least 1 more PDF to merge.
              </Text>
            )}
          </View>
        )}
      </ScrollView>

      {/* Sticky Thumb-Zone Footer */}
      <View
        style={[
          styles.stickyFooter,
          {
            backgroundColor: theme.surface,
            borderTopColor: theme.surfaceBorder,
          },
        ]}
      >
        <Pressable
          onPress={handleNext}
          disabled={!canProceed && !isTextTool}
          accessibilityRole="button"
          accessibilityLabel="Next: Options"
          style={({ pressed }) => [
            styles.primaryButton,
            {
              backgroundColor:
                !canProceed && !isTextTool
                  ? theme.surfaceBorder
                  : pressed
                    ? theme.primaryPressed
                    : theme.primary,
            },
          ]}
        >
          <Text
            style={[
              styles.primaryButtonText,
              !canProceed && !isTextTool
                ? { color: theme.textSecondary }
                : styles.primaryButtonTextActive,
            ]}
          >
            Next: Options
          </Text>
          <ArrowRight
            size={18}
            color={!canProceed && !isTextTool ? theme.textSecondary : '#FFFFFF'}
          />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
    gap: 16,
  },
  headerCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 4,
  },
  toolTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  toolSubtitle: {
    fontSize: 13,
    lineHeight: 19,
  },
  errorBanner: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  pickZone: {
    minHeight: 132,
    borderRadius: 16,
    borderWidth: 2,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  pickZoneContent: {
    alignItems: 'center',
    gap: 6,
  },
  pickIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  pickTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  pickHint: {
    fontSize: 12,
  },
  secondaryAction: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  secondaryActionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  queueSection: {
    gap: 10,
  },
  queueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  queueTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  queueHint: {
    fontSize: 12,
  },
  requirementHint: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 4,
  },
  stickyFooter: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  primaryButton: {
    minHeight: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '700',
  },
  primaryButtonTextActive: {
    color: '#FFFFFF',
  },
});

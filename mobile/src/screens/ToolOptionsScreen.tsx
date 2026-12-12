import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertCircle, Check, Play } from 'lucide-react-native';
import { getToolById } from '../constants/tools';
import { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/useTheme';
import {
  CompressionQuality,
  ImageExportFormat,
  OcrOutputFormat,
  PageSizeOption,
  SplitMode,
} from '../types/models';
import { formatBytes } from '../utils/formatters';

type Props = NativeStackScreenProps<RootStackParamList, 'ToolOptions'>;

interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  description: string;
}

const PAGE_SIZE_OPTIONS: ChoiceOption<PageSizeOption>[] = [
  { value: 'A4', label: 'A4', description: 'Standard 210 × 297 mm' },
  { value: 'Letter', label: 'Letter', description: 'US 8.5 × 11 in' },
  { value: 'Fit', label: 'Fit to Image', description: 'Match original dimensions' },
];

const COMPRESSION_OPTIONS: ChoiceOption<CompressionQuality>[] = [
  { value: 'low', label: 'Low Compression', description: '80% JPEG quality · Best clarity' },
  { value: 'medium', label: 'Medium Compression', description: '60% JPEG quality · Balanced size' },
  { value: 'high', label: 'High Compression', description: '35% JPEG quality · Smallest file' },
];

const SPLIT_MODE_OPTIONS: ChoiceOption<SplitMode>[] = [
  { value: 'range', label: 'Page Range', description: 'Extract specific pages (e.g. 1-3, 5)' },
  { value: 'all-pages', label: 'All Pages', description: 'Save every page as a separate PDF' },
];

const IMAGE_FORMAT_OPTIONS: ChoiceOption<ImageExportFormat>[] = [
  { value: 'png', label: 'PNG', description: 'Lossless crisp graphics & text' },
  { value: 'jpg', label: 'JPG', description: 'Smaller files for photos' },
];

const OCR_FORMAT_OPTIONS: ChoiceOption<OcrOutputFormat>[] = [
  { value: 'txt', label: 'Plain Text (.txt)', description: 'Editable extracted text file' },
  { value: 'searchable-pdf', label: 'Searchable PDF', description: 'Embeds selectable OCR text layer' },
];

/**
 * Tool Options Screen (Screen 3 of 7):
 * Dynamically renders configuration controls for the active tool and pins
 * "Start Conversion" in the sticky bottom thumb zone for <= 3-tap completion.
 */
export function ToolOptionsScreen({ route, navigation }: Props) {
  const theme = useTheme();
  const { toolId } = route.params;
  const tool = getToolById(toolId);

  const selectedFiles = useAppStore((state) => state.selectedFiles);
  const toolOptions = useAppStore((state) => state.toolOptions);
  const updateToolOptions = useAppStore((state) => state.updateToolOptions);

  const [validationError, setValidationError] = useState<string | null>(null);

  const renderChoiceGroup = <T extends string>(
    title: string,
    options: ChoiceOption<T>[],
    selectedValue: T,
    onSelect: (value: T) => void,
  ) => (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>{title}</Text>
      <View style={styles.optionList}>
        {options.map((option) => {
          const isSelected = option.value === selectedValue;
          return (
            <Pressable
              key={option.value}
              onPress={() => {
                setValidationError(null);
                onSelect(option.value);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: isSelected }}
              style={({ pressed }) => [
                styles.optionCard,
                {
                  backgroundColor: isSelected || pressed ? theme.selectionTint : theme.surface,
                  borderColor: isSelected ? theme.primary : theme.surfaceBorder,
                },
              ]}
            >
              <View style={styles.optionTextCol}>
                <Text style={[styles.optionLabel, { color: theme.textPrimary }]}>
                  {option.label}
                </Text>
                <Text style={[styles.optionDesc, { color: theme.textSecondary }]}>
                  {option.description}
                </Text>
              </View>
              <View
                style={[
                  styles.radioRing,
                  {
                    borderColor: isSelected ? theme.primary : theme.surfaceBorder,
                  },
                  isSelected ? { backgroundColor: theme.primary } : styles.radioRingUnselected,
                ]}
              >
                {isSelected && <Check size={14} color="#FFFFFF" strokeWidth={2.5} />}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const handleStartConversion = () => {
    setValidationError(null);

    if (toolId === 'split-pdf' && toolOptions.splitMode === 'range') {
      const cleaned = toolOptions.splitRange.trim();
      if (!cleaned || !/^\d+(\s*-\s*\d+)?(\s*,\s*\d+(\s*-\s*\d+)?)*$/.test(cleaned)) {
        setValidationError('Enter a valid page range such as "1-3, 5".');
        return;
      }
    }

    if (toolId === 'text-to-pdf' && !toolOptions.plainTextContent.trim()) {
      setValidationError('Enter some text or pick a .txt file to convert.');
      return;
    }

    navigation.navigate('ProgressResult', { toolId });
  };

  const totalInputBytes = selectedFiles.reduce((sum, file) => sum + file.sizeBytes, 0);

  return (
    <SafeAreaView
      edges={['bottom']}
      style={[styles.safeArea, { backgroundColor: theme.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Summary Banner */}
        <View
          style={[
            styles.summaryCard,
            { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
          ]}
        >
          <Text style={[styles.summaryTitle, { color: theme.textPrimary }]}>
            {tool.title}
          </Text>
          <Text style={[styles.summaryMeta, { color: theme.textSecondary }]}>
            {selectedFiles.length > 0
              ? `${selectedFiles.length} file${selectedFiles.length > 1 ? 's' : ''} · ${formatBytes(totalInputBytes)}`
              : 'Direct plain text input'}
          </Text>
        </View>

        {validationError && (
          <View
            accessibilityRole="alert"
            style={[
              styles.errorBanner,
              { backgroundColor: theme.dangerTint, borderColor: theme.danger },
            ]}
          >
            <AlertCircle size={18} color={theme.danger} />
            <Text style={[styles.errorText, { color: theme.danger }]}>
              {validationError}
            </Text>
          </View>
        )}

        {/* Tool-specific controls */}
        {toolId === 'images-to-pdf' &&
          renderChoiceGroup(
            'Page Size',
            PAGE_SIZE_OPTIONS,
            toolOptions.pageSize,
            (pageSize) => updateToolOptions({ pageSize }),
          )}

        {toolId === 'text-to-pdf' && (
          <>
            {renderChoiceGroup(
              'Page Size',
              PAGE_SIZE_OPTIONS.filter((opt) => opt.value !== 'Fit'),
              toolOptions.pageSize === 'Fit' ? 'A4' : toolOptions.pageSize,
              (pageSize) => updateToolOptions({ pageSize }),
            )}

            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                Document Title
              </Text>
              <TextInput
                value={toolOptions.plainTextTitle}
                onChangeText={(plainTextTitle) => updateToolOptions({ plainTextTitle })}
                placeholder="Document title"
                placeholderTextColor={theme.textSecondary}
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.surfaceBorder,
                    color: theme.textPrimary,
                  },
                ]}
              />

              <Text style={[styles.sectionTitle, styles.topGap, { color: theme.textPrimary }]}>
                Text Content
              </Text>
              <TextInput
                value={toolOptions.plainTextContent}
                onChangeText={(plainTextContent) => {
                  setValidationError(null);
                  updateToolOptions({ plainTextContent });
                }}
                placeholder="Type or paste plain text to convert into a PDF..."
                placeholderTextColor={theme.textSecondary}
                multiline
                textAlignVertical="top"
                style={[
                  styles.textArea,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.surfaceBorder,
                    color: theme.textPrimary,
                  },
                ]}
              />
            </View>
          </>
        )}

        {toolId === 'merge-pdfs' && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
              Merge Order Confirmation
            </Text>
            <View
              style={[
                styles.orderSummaryCard,
                { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
              ]}
            >
              {selectedFiles.map((file, index) => (
                <Text
                  key={file.id}
                  numberOfLines={1}
                  style={[styles.orderRowText, { color: theme.textPrimary }]}
                >
                  {index + 1}. {file.name}
                </Text>
              ))}
            </View>
          </View>
        )}

        {toolId === 'split-pdf' && (
          <>
            {renderChoiceGroup(
              'Split Mode',
              SPLIT_MODE_OPTIONS,
              toolOptions.splitMode,
              (splitMode) => updateToolOptions({ splitMode }),
            )}

            {toolOptions.splitMode === 'range' && (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                  Page Range
                </Text>
                <TextInput
                  value={toolOptions.splitRange}
                  onChangeText={(splitRange) => {
                    setValidationError(null);
                    updateToolOptions({ splitRange });
                  }}
                  placeholder="e.g. 1-3, 5"
                  placeholderTextColor={theme.textSecondary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.surfaceBorder,
                      color: theme.textPrimary,
                    },
                  ]}
                />
                <Text style={[styles.helperText, { color: theme.textSecondary }]}>
                  Separate individual pages or ranges with commas (e.g. 1-3, 5).
                </Text>
              </View>
            )}
          </>
        )}

        {toolId === 'compress-pdf' &&
          renderChoiceGroup(
            'Compression Quality',
            COMPRESSION_OPTIONS,
            toolOptions.compressionQuality,
            (compressionQuality) => updateToolOptions({ compressionQuality }),
          )}

        {toolId === 'pdf-to-images' &&
          renderChoiceGroup(
            'Image Format',
            IMAGE_FORMAT_OPTIONS,
            toolOptions.imageFormat,
            (imageFormat) => updateToolOptions({ imageFormat }),
          )}

        {toolId === 'ocr-extract' &&
          renderChoiceGroup(
            'OCR Output Format',
            OCR_FORMAT_OPTIONS,
            toolOptions.ocrOutputFormat,
            (ocrOutputFormat) => updateToolOptions({ ocrOutputFormat }),
          )}

        {toolId === 'office-to-pdf' && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
              Offline Office Render Settings
            </Text>
            <View
              style={[
                styles.orderSummaryCard,
                { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
              ]}
            >
              <Text style={[styles.orderRowText, { color: theme.textPrimary }]}>
                Format: A4 Paginated Print Layout (100% On-Device)
              </Text>
              <Text style={[styles.helperText, { color: theme.textSecondary }]}>
                Parses .docx XML or .xlsx sheets locally and prints via headless native WebView.
              </Text>
            </View>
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
          onPress={handleStartConversion}
          accessibilityRole="button"
          accessibilityLabel="Start Conversion"
          style={({ pressed }) => [
            styles.primaryButton,
            {
              backgroundColor: pressed ? theme.primaryPressed : theme.primary,
            },
          ]}
        >
          <Play size={18} color="#FFFFFF" fill="#FFFFFF" />
          <Text style={styles.primaryButtonText}>Start Conversion</Text>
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
    gap: 18,
  },
  summaryCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 4,
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  summaryMeta: {
    fontSize: 13,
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
  section: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  topGap: {
    marginTop: 8,
  },
  optionList: {
    gap: 10,
  },
  optionCard: {
    minHeight: 60,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  optionTextCol: {
    flex: 1,
  },
  optionLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  optionDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  radioRing: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioRingUnselected: {
    backgroundColor: 'transparent',
  },
  orderSummaryCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  orderRowText: {
    fontSize: 14,
    fontWeight: '500',
  },
  input: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  textArea: {
    minHeight: 160,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    fontSize: 15,
    lineHeight: 22,
  },
  helperText: {
    fontSize: 12,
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
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});

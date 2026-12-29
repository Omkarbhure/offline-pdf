import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import RNFS from 'react-native-fs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  Home,
  RotateCcw,
  Share2,
  XOctagon,
} from 'lucide-react-native';
import Svg, { Circle } from 'react-native-svg';
import { getToolById } from '../constants/tools';
import { RootStackParamList } from '../navigation/types';
import { saveOutputToDownloads, shareLocalFile } from '../services/file/exportService';
import { addHistoryItem } from '../services/historyService';
import {
  cancelCurrentJob,
  compressPdf,
  renderPdfToImages,
  subscribePdfProgress,
} from '../services/native/nativePdfBridge';
import { runOcrExtraction } from '../services/ocr/ocrService';
import { convertOfficeFileToPdf } from '../services/office/officeToPdfService';
import {
  PdfPageSize,
  imagesToPdf,
  mergePdfs,
  splitPdf,
  textToPdf,
} from '../services/pdf/pdfService';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/useTheme';
import { ConversionResult, HistoryItem } from '../types/models';
import { formatBytes, formatOperationLabel } from '../utils/formatters';
import { TEMP_PICKER_DIR, cleanupTempPaths } from '../utils/tempCache';

type Props = NativeStackScreenProps<RootStackParamList, 'ProgressResult'>;

function mapPageSize(size: 'A4' | 'Letter' | 'Fit'): PdfPageSize {
  if (size === 'Letter') {
    return 'LETTER';
  }
  if (size === 'Fit') {
    return 'FIT';
  }
  return 'A4';
}

function getStageLabelForProgress(percent: number): string {
  if (percent >= 80) {
    return 'Finalizing document...';
  }
  if (percent >= 25) {
    return 'Processing pages locally...';
  }
  return 'Preparing files...';
}

/**
 * Progress & Result Screen (Screen 4 of 7):
 * Executes the selected conversion with real-time progress and instant cancellation
 * (FR-12), transitions CTA to Emerald Green on completion, logs SQLite history,
 * and exposes Open in Viewer, Save to Downloads, and System Share Sheet actions.
 */
export function ProgressResultScreen({ route, navigation }: Props) {
  const theme = useTheme();
  const { toolId } = route.params;
  const tool = getToolById(toolId);

  const selectedFiles = useAppStore((state) => state.selectedFiles);
  const toolOptions = useAppStore((state) => state.toolOptions);
  const job = useAppStore((state) => state.job);
  const lastResult = useAppStore((state) => state.lastResult);
  const jobError = useAppStore((state) => state.jobError);

  const startJob = useAppStore((state) => state.startJob);
  const updateJobProgress = useAppStore((state) => state.updateJobProgress);
  const requestCancelJob = useAppStore((state) => state.requestCancelJob);
  const completeJob = useAppStore((state) => state.completeJob);
  const failJob = useAppStore((state) => state.failJob);
  const cancelJobDone = useAppStore((state) => state.cancelJobDone);
  const prependHistoryItem = useAppStore((state) => state.prependHistoryItem);

  const [savedDownloadsPath, setSavedDownloadsPath] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const startedRef = useRef(false);

  const runConversion = async () => {
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const jobId = `job_${Date.now()}`;
    const totalInputBytes = selectedFiles.reduce((sum, f) => sum + f.sizeBytes, 0);
    const inputNames =
      selectedFiles.length > 0
        ? selectedFiles.map((f) => f.name)
        : [`${toolOptions.plainTextTitle || 'Document'}.txt`];

    startJob(jobId, Math.max(1, selectedFiles.length), 'Preparing files...');
    setSavedDownloadsPath(null);

    const progressSub = subscribePdfProgress((evt) => {
      if (!controller.signal.aborted) {
        updateJobProgress(evt.progress, evt.currentPage, evt.phase);
      }
    });

    const onJsProgress = (percent: number, currentPage = 0) => {
      if (!controller.signal.aborted) {
        updateJobProgress(percent, currentPage, getStageLabelForProgress(percent));
      }
    };

    try {
      let result: ConversionResult;

      switch (toolId) {
        case 'images-to-pdf': {
          const out = await imagesToPdf(
            selectedFiles.map((f) => f.uri),
            mapPageSize(toolOptions.pageSize),
            onJsProgress,
            controller.signal,
          );
          result = {
            outputPath: out.outputPath,
            outputSizeBytes: out.outputSizeBytes,
            inputSizeBytes: totalInputBytes,
            operationType: tool.operationType,
            mimeType: 'application/pdf',
          };
          break;
        }
        case 'merge-pdfs': {
          const out = await mergePdfs(
            selectedFiles.map((f) => f.uri),
            onJsProgress,
            controller.signal,
          );
          result = {
            outputPath: out.outputPath,
            outputSizeBytes: out.outputSizeBytes,
            inputSizeBytes: totalInputBytes,
            operationType: tool.operationType,
            mimeType: 'application/pdf',
          };
          break;
        }
        case 'split-pdf': {
          const target = selectedFiles[0]?.uri ?? '';
          const mode = toolOptions.splitMode === 'all-pages' ? 'ALL' : 'RANGE';
          const out = await splitPdf(
            target,
            mode,
            toolOptions.splitRange,
            onJsProgress,
            controller.signal,
          );
          result = {
            outputPath: out.outputPath,
            outputPaths: out.outputPaths,
            outputSizeBytes: out.outputSizeBytes,
            inputSizeBytes: totalInputBytes,
            operationType: tool.operationType,
            mimeType: 'application/pdf',
          };
          break;
        }
        case 'text-to-pdf': {
          const out = await textToPdf(
            toolOptions.plainTextContent,
            toolOptions.plainTextTitle,
            mapPageSize(toolOptions.pageSize),
            onJsProgress,
            controller.signal,
          );
          result = {
            outputPath: out.outputPath,
            outputSizeBytes: out.outputSizeBytes,
            inputSizeBytes: toolOptions.plainTextContent.length,
            operationType: tool.operationType,
            mimeType: 'application/pdf',
          };
          break;
        }
        case 'pdf-to-images': {
          const target = selectedFiles[0]?.uri ?? '';
          const out = await renderPdfToImages(target, toolOptions.imageFormat, 90);
          let totalImageBytes = 0;
          for (const imgPath of out.outputPaths) {
            const stat = await RNFS.stat(imgPath);
            totalImageBytes += Number(stat.size) || 0;
          }
          result = {
            outputPath: out.outputPaths[0] ?? '',
            outputPaths: out.outputPaths,
            outputSizeBytes: totalImageBytes,
            inputSizeBytes: totalInputBytes,
            operationType: tool.operationType,
            mimeType: toolOptions.imageFormat === 'jpg' ? 'image/jpeg' : 'image/png',
          };
          break;
        }
        case 'compress-pdf': {
          const target = selectedFiles[0]?.uri ?? '';
          const out = await compressPdf(target, toolOptions.compressionQuality);
          result = {
            outputPath: out.outputPath,
            outputSizeBytes: out.compressedSizeBytes,
            inputSizeBytes: out.originalSizeBytes || totalInputBytes,
            operationType: tool.operationType,
            mimeType: 'application/pdf',
          };
          break;
        }
        case 'ocr-extract': {
          const target = selectedFiles[0];
          const out = await runOcrExtraction(
            target?.uri ?? '',
            target?.mimeType ?? 'application/pdf',
            toolOptions.ocrOutputFormat,
            onJsProgress,
            controller.signal,
          );
          result = {
            outputPath: out.outputPath,
            outputSizeBytes: out.outputSizeBytes,
            inputSizeBytes: totalInputBytes,
            operationType: tool.operationType,
            mimeType: out.mimeType,
            extractedText: out.extractedText,
          };
          break;
        }
        case 'office-to-pdf': {
          const target = selectedFiles[0];
          const out = await convertOfficeFileToPdf(
            target?.uri ?? '',
            target?.name ?? 'document.docx',
            onJsProgress,
            controller.signal,
          );
          result = {
            outputPath: out.outputPath,
            outputSizeBytes: out.outputSizeBytes,
            inputSizeBytes: totalInputBytes,
            operationType: tool.operationType,
            mimeType: 'application/pdf',
          };
          break;
        }
        default: {
          throw new Error('Unsupported conversion tool.');
        }
      }

      if (controller.signal.aborted) {
        cancelJobDone();
        return;
      }

      completeJob(result);

      const historyItem: HistoryItem = {
        id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        operationType: result.operationType,
        inputNames,
        outputPath: result.outputPath,
        outputSizeBytes: result.outputSizeBytes,
        createdAt: Date.now(),
      };
      await addHistoryItem(historyItem);
      prependHistoryItem(historyItem);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Conversion failed.';
      if (controller.signal.aborted || message === 'Operation cancelled.') {
        cancelJobDone();
      } else {
        failJob(message);
      }
    } finally {
      progressSub.remove();
      abortControllerRef.current = null;
      // Purge temporary picked copies after every operation (NFR 4.3)
      const pickedTempPaths = selectedFiles
        .map((f) => f.uri)
        .filter((uri) => uri.includes(TEMP_PICKER_DIR) || uri.includes('/picked/'));
      await cleanupTempPaths(pickedTempPaths);
    }
  };

  useEffect(() => {
    if (!startedRef.current) {
      startedRef.current = true;
      runConversion().catch(() => {});
    }
    return () => {
      abortControllerRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCancel = async () => {
    requestCancelJob();
    abortControllerRef.current?.abort();
    await cancelCurrentJob().catch(() => false);
  };

  const handleSaveToDownloads = async () => {
    if (!lastResult) {
      return;
    }
    try {
      const savedPath = await saveOutputToDownloads(lastResult.outputPath);
      setSavedDownloadsPath(savedPath);
      Alert.alert('Saved to Downloads', `File saved locally:\n${savedPath}`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to save file.';
      Alert.alert('Save Failed', msg);
    }
  };

  const handleShare = async () => {
    if (!lastResult) {
      return;
    }
    try {
      await shareLocalFile(lastResult.outputPath, formatOperationLabel(lastResult.operationType));
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to share file.';
      Alert.alert('Share Failed', msg);
    }
  };

  const handleOpenViewer = () => {
    if (!lastResult) {
      return;
    }
    navigation.navigate('PdfViewer', {
      filePath: lastResult.outputPath,
      title: formatOperationLabel(lastResult.operationType),
    });
  };

  const isRunning = job.status === 'running' || job.status === 'cancelling';
  const isCompleted = job.status === 'completed' && lastResult !== null;
  const isCancelled = job.status === 'cancelled';
  const isFailed = job.status === 'failed';

  const savedPercent =
    lastResult && lastResult.inputSizeBytes > 0
      ? Math.max(
          0,
          Math.round(
            ((lastResult.inputSizeBytes - lastResult.outputSizeBytes) /
              lastResult.inputSizeBytes) *
              100,
          ),
        )
      : 0;

  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedProgress = Math.max(0, Math.min(100, job.progress));
  const ringStrokeOffset =
    ringCircumference - (clampedProgress / 100) * ringCircumference;

  const outputBarRatio =
    lastResult && lastResult.inputSizeBytes > 0
      ? Math.min(
          100,
          Math.max(10, Math.round((lastResult.outputSizeBytes / lastResult.inputSizeBytes) * 100)),
        )
      : 100;

  return (
    <SafeAreaView
      edges={['bottom']}
      style={[styles.safeArea, { backgroundColor: theme.background }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* In-Progress Card */}
        {isRunning && (
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
            ]}
          >
            <View style={styles.ringWrapper}>
              <Svg width={116} height={116} viewBox="0 0 116 116">
                <Circle
                  cx="58"
                  cy="58"
                  r={ringRadius}
                  stroke={theme.surfaceBorder}
                  strokeWidth={9}
                  fill="none"
                />
                <Circle
                  cx="58"
                  cy="58"
                  r={ringRadius}
                  stroke={theme.primary}
                  strokeWidth={9}
                  strokeLinecap="round"
                  strokeDasharray={`${ringCircumference} ${ringCircumference}`}
                  strokeDashoffset={ringStrokeOffset}
                  fill="none"
                  rotation="-90"
                  origin="58, 58"
                />
              </Svg>
              <View style={styles.ringCenter}>
                <Text style={[styles.ringPercent, { color: theme.primary }]}>
                  {clampedProgress}%
                </Text>
              </View>
            </View>

            <View style={styles.progressHeader}>
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                {tool.title}
              </Text>
              <Text style={[styles.percentValue, { color: theme.primary }]}>
                {clampedProgress}%
              </Text>
            </View>

            <View style={[styles.progressTrack, { backgroundColor: theme.surfaceBorder }]}>
              <View
                style={[
                  styles.progressFill,
                  { backgroundColor: theme.primary, width: `${clampedProgress}%` },
                ]}
              />
            </View>

            <Text style={[styles.stageText, { color: theme.textSecondary }]}>
              {job.stageLabel || 'Processing on device...'}
            </Text>
          </View>
        )}

        {/* Completed Card */}
        {isCompleted && lastResult && (
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.success },
            ]}
          >
            <View style={styles.successHeader}>
              <CheckCircle2 size={28} color={theme.success} />
              <View style={styles.flexOne}>
                <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                  Conversion Complete
                </Text>
                <Text style={[styles.stageText, { color: theme.textSecondary }]}>
                  Processed 100% locally on device
                </Text>
              </View>
            </View>

            {/* Before / After Size Comparison */}
            <View
              testID="compression-savings-badge"
              style={[
                styles.statsBox,
                { backgroundColor: theme.badgeSurface, borderColor: theme.success },
              ]}
            >
              <View style={styles.statCol}>
                <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Before</Text>
                <Text style={[styles.statNumber, { color: theme.textPrimary }]}>
                  {formatBytes(lastResult.inputSizeBytes)}
                </Text>
              </View>
              <View style={styles.statCol}>
                <Text style={[styles.statLabel, { color: theme.textSecondary }]}>After</Text>
                <Text style={[styles.statNumber, { color: theme.success }]}>
                  {formatBytes(lastResult.outputSizeBytes)}
                </Text>
              </View>
              {lastResult.operationType === 'COMPRESS_PDF' && (
                <View style={styles.statCol}>
                  <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Saved</Text>
                  <Text style={[styles.statNumber, { color: theme.success }]}>
                    {savedPercent}%
                  </Text>
                </View>
              )}
            </View>

            {lastResult.inputSizeBytes > 0 && (
              <View style={styles.visualBarSection}>
                <View style={styles.visualBarHeader}>
                  <Text style={[styles.visualBarLabel, { color: theme.textSecondary }]}>
                    Footprint Comparison
                  </Text>
                  <Text style={[styles.visualBarValue, { color: theme.success }]}>
                    {outputBarRatio}% of input
                  </Text>
                </View>
                <View style={[styles.visualBarTrack, { backgroundColor: theme.surfaceBorder }]}>
                  <View
                    style={[
                      styles.visualBarFill,
                      { backgroundColor: theme.success, width: `${outputBarRatio}%` },
                    ]}
                  />
                </View>
              </View>
            )}

            {lastResult.extractedText ? (
              <View
                style={[
                  styles.ocrPreviewBox,
                  { backgroundColor: theme.background, borderColor: theme.surfaceBorder },
                ]}
              >
                <Text style={[styles.ocrPreviewTitle, { color: theme.textSecondary }]}>
                  Extracted Text Preview
                </Text>
                <Text numberOfLines={8} style={[styles.ocrPreviewBody, { color: theme.textPrimary }]}>
                  {lastResult.extractedText}
                </Text>
              </View>
            ) : null}

            {savedDownloadsPath && (
              <Text style={[styles.savedNote, { color: theme.success }]}>
                Saved to: {savedDownloadsPath}
              </Text>
            )}
          </View>
        )}

        {/* Cancelled / Error Card */}
        {(isCancelled || isFailed) && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: isFailed ? theme.dangerTint : theme.surface,
                borderColor: isFailed ? theme.danger : theme.surfaceBorder,
              },
            ]}
          >
            <View style={styles.successHeader}>
              {isFailed ? (
                <AlertCircle size={26} color={theme.danger} />
              ) : (
                <XOctagon size={26} color={theme.textSecondary} />
              )}
              <View style={styles.flexOne}>
                <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                  {isCancelled ? 'Operation cancelled.' : 'Could Not Complete Task'}
                </Text>
                <Text style={[styles.stageText, { color: isFailed ? theme.danger : theme.textSecondary }]}>
                  {isFailed
                    ? jobError ?? 'An unexpected error occurred.'
                    : 'Partial outputs and temp files were cleaned up. Original files are untouched.'}
                </Text>
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Sticky Thumb-Zone Footer */}
      <View
        style={[
          styles.stickyFooter,
          { backgroundColor: theme.surface, borderTopColor: theme.surfaceBorder },
        ]}
      >
        {isRunning && (
          <Pressable
            testID="conversion-cancel-button"
            onPress={handleCancel}
            disabled={job.status === 'cancelling'}
            accessibilityRole="button"
            style={[styles.cancelBtn, { backgroundColor: theme.danger }]}
          >
            <XOctagon size={18} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>
              {job.status === 'cancelling' ? 'Cancelling...' : 'Cancel'}
            </Text>
          </Pressable>
        )}

        {isCompleted && lastResult && (
          <View style={styles.completedActions}>
            <Pressable
              testID="result-download-cta"
              onPress={handleSaveToDownloads}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.emeraldBtn,
                { backgroundColor: pressed ? theme.successPressed : theme.success },
              ]}
            >
              <Download size={18} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Save to Downloads</Text>
            </Pressable>

            <View style={styles.secondaryRow}>
              {(lastResult.mimeType === 'application/pdf' ||
                lastResult.mimeType === 'text/plain' ||
                lastResult.mimeType.startsWith('image/')) && (
                <Pressable
                  testID="result-open-viewer"
                  onPress={handleOpenViewer}
                  accessibilityRole="button"
                  style={[
                    styles.secondaryBtn,
                    { backgroundColor: theme.background, borderColor: theme.surfaceBorder },
                  ]}
                >
                  <Eye size={17} color={theme.primary} />
                  <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>
                    {lastResult.mimeType === 'text/plain' ? 'View Text' : 'Open in Viewer'}
                  </Text>
                </Pressable>
              )}

              <Pressable
                testID="result-share"
                onPress={handleShare}
                accessibilityRole="button"
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: theme.background, borderColor: theme.surfaceBorder },
                ]}
              >
                <Share2 size={17} color={theme.primary} />
                <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>
                  Share
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={() => navigation.popToTop()}
              accessibilityRole="button"
              style={styles.homeLinkBtn}
            >
              <Home size={16} color={theme.textSecondary} />
              <Text style={[styles.homeLinkText, { color: theme.textSecondary }]}>
                Back to Home
              </Text>
            </Pressable>
          </View>
        )}

        {(isCancelled || isFailed) && (
          <View style={styles.secondaryRow}>
            <Pressable
              testID="error-dismiss-back"
              onPress={() => navigation.goBack()}
              style={[
                styles.secondaryBtn,
                { backgroundColor: theme.background, borderColor: theme.surfaceBorder },
              ]}
            >
              <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>
                Back
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                runConversion().catch(() => {});
              }}
              style={[styles.secondaryBtn, { backgroundColor: theme.primary, borderColor: theme.primary }]}
            >
              <RotateCcw size={16} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Retry</Text>
            </Pressable>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: { padding: 16, gap: 16 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ringWrapper: {
    alignSelf: 'center',
    width: 116,
    height: 116,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringPercent: {
    fontSize: 22,
    fontWeight: '800',
  },
  visualBarSection: {
    gap: 6,
  },
  visualBarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  visualBarLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  visualBarValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  visualBarTrack: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  visualBarFill: {
    height: '100%',
    borderRadius: 999,
  },
  cardTitle: { fontSize: 18, fontWeight: '700' },
  percentValue: { fontSize: 18, fontWeight: '800' },
  progressTrack: { height: 10, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  stageText: { fontSize: 13, lineHeight: 19 },
  successHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flexOne: { flex: 1 },
  statsBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statCol: { alignItems: 'center', gap: 2 },
  statLabel: { fontSize: 12, fontWeight: '600' },
  statNumber: { fontSize: 16, fontWeight: '800' },
  ocrPreviewBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  ocrPreviewTitle: { fontSize: 12, fontWeight: '700' },
  ocrPreviewBody: { fontSize: 13, lineHeight: 19 },
  savedNote: { fontSize: 12, fontWeight: '600' },
  stickyFooter: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  cancelBtn: {
    minHeight: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  completedActions: { gap: 10 },
  emeraldBtn: {
    minHeight: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  secondaryRow: { flexDirection: 'row', gap: 10 },
  secondaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryBtnText: { fontSize: 14, fontWeight: '700' },
  homeLinkBtn: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  homeLinkText: { fontSize: 14, fontWeight: '600' },
});

import React, { useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import DocumentPicker, { types as pickerTypes } from 'react-native-document-picker';
import RNFS from 'react-native-fs';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FilePlus2, Play, XOctagon } from 'lucide-react-native';
import {
  BatchItemStatus,
  BatchOperationType,
  BatchQueueItem,
  MAX_BATCH_FILES,
  createBatchQueue,
  runBatchQueue,
} from '../services/batch/batchQueueService';
import { addHistoryItem } from '../services/historyService';
import { compressPdf, renderPdfToImages } from '../services/native/nativePdfBridge';
import { runOcrExtraction } from '../services/ocr/ocrService';
import { convertOfficeFileToPdf } from '../services/office/officeToPdfService';
import { imagesToPdf } from '../services/pdf/pdfService';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/useTheme';
import { SelectedFile } from '../types/models';
import { formatBytes } from '../utils/formatters';
import {
  TEMP_PICKER_DIR,
  createUniqueFilename,
  ensureDirExists,
  normalizeFsPath,
} from '../utils/tempCache';

const BATCH_OPERATIONS: { id: BatchOperationType; label: string }[] = [
  { id: 'COMPRESS_PDF', label: 'Batch Compress' },
  { id: 'PDF_TO_IMAGES', label: 'Batch PDF → JPG' },
  { id: 'OCR_EXTRACT', label: 'Batch OCR → TXT' },
  { id: 'IMAGES_TO_PDF', label: 'Batch Images → PDF' },
  { id: 'OFFICE_TO_PDF', label: 'Batch Office → PDF' },
];

/**
 * Multi-Job Batch Processor Screen (v2 Roadmap):
 * Supports up to 50 files processed strictly sequentially (FIFO, 1 file at a time)
 * to preserve memory on 3 GB RAM devices.
 */
export function BatchQueueScreen() {
  const theme = useTheme();
  const prependHistoryItem = useAppStore((state) => state.prependHistoryItem);

  const [operation, setOperation] = useState<BatchOperationType>('COMPRESS_PDF');
  const [queueItems, setQueueItems] = useState<BatchQueueItem[]>([]);
  const [overallPercent, setOverallPercent] = useState(0);
  const [running, setRunning] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);

  const handlePickBatchFiles = async () => {
    if (running) {
      return;
    }
    try {
      const picked = await DocumentPicker.pick({
        type: [pickerTypes.pdf, pickerTypes.images, pickerTypes.docx, pickerTypes.xlsx],
        allowMultiSelection: true,
        copyTo: 'cachesDirectory',
      });

      if (picked.length > MAX_BATCH_FILES) {
        Alert.alert(
          'Batch Limit Reached',
          `Select up to ${MAX_BATCH_FILES} files at once. Only the first ${MAX_BATCH_FILES} were queued.`,
        );
      }

      await ensureDirExists(TEMP_PICKER_DIR);
      const sliced = picked.slice(0, MAX_BATCH_FILES);
      const mapped: SelectedFile[] = [];

      for (const item of sliced) {
        const name = item.name ?? `file_${Date.now()}`;
        const ext = name.includes('.') ? name.split('.').pop() ?? 'bin' : 'bin';
        const dest = `${TEMP_PICKER_DIR}/${createUniqueFilename('batch', ext)}`;
        const source = normalizeFsPath(item.fileCopyUri ?? item.uri);
        await RNFS.copyFile(source, dest);
        const stat = await RNFS.stat(dest);
        mapped.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          uri: dest,
          name,
          sizeBytes: Number(stat.size) || item.size || 0,
          mimeType: item.type ?? 'application/octet-stream',
        });
      }

      setQueueItems(createBatchQueue(mapped));
      setOverallPercent(0);
    } catch (error) {
      if (!DocumentPicker.isCancel(error)) {
        Alert.alert('File Picker Error', 'Unable to load selected files.');
      }
    }
  };

  const handleStartBatch = async () => {
    if (queueItems.length === 0 || running) {
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setRunning(true);
    setOverallPercent(0);

    try {
      const files = queueItems.map((q) => q.file);
      const summary = await runBatchQueue(
        files,
        async (file, signal) => {
          if (operation === 'COMPRESS_PDF') {
            const res = await compressPdf(file.uri, 'medium');
            return { outputPath: res.outputPath, outputSizeBytes: res.compressedSizeBytes };
          }
          if (operation === 'PDF_TO_IMAGES') {
            const res = await renderPdfToImages(file.uri, 'jpg', 85);
            const first = res.outputPaths[0] ?? '';
            const stat = first ? await RNFS.stat(first) : { size: 0 };
            return { outputPath: first, outputSizeBytes: Number(stat.size) || 0 };
          }
          if (operation === 'OFFICE_TO_PDF') {
            const res = await convertOfficeFileToPdf(file.uri, file.name, undefined, signal);
            return { outputPath: res.outputPath, outputSizeBytes: res.outputSizeBytes };
          }
          if (operation === 'OCR_EXTRACT') {
            const res = await runOcrExtraction(file.uri, file.mimeType, 'txt', undefined, signal);
            return { outputPath: res.outputPath, outputSizeBytes: res.outputSizeBytes };
          }
          const res = await imagesToPdf([file.uri], 'A4', undefined, signal);
          return { outputPath: res.outputPath, outputSizeBytes: res.outputSizeBytes };
        },
        controller.signal,
        (snapshot) => {
          setQueueItems(snapshot.items);
          setOverallPercent(snapshot.overallPercent);
        },
      );

      for (const item of summary.items) {
        if (item.status === 'done' && item.outputPath) {
          const hist = {
            id: `hist_batch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            operationType: operation,
            inputNames: [item.file.name],
            outputPath: item.outputPath,
            outputSizeBytes: item.outputSizeBytes ?? 0,
            createdAt: Date.now(),
          };
          await addHistoryItem(hist);
          prependHistoryItem(hist);
        }
      }
    } finally {
      abortControllerRef.current = null;
      setRunning(false);
    }
  };

  const handleCancelBatch = () => {
    abortControllerRef.current?.abort();
  };

  const renderStatusPill = (status: BatchItemStatus) => {
    let bg = theme.background;
    let color = theme.textSecondary;
    let label = 'Queued';

    if (status === 'processing') {
      bg = theme.selectionTint;
      color = theme.primary;
      label = 'Processing';
    } else if (status === 'done') {
      bg = theme.badgeSurface;
      color = theme.success;
      label = 'Done';
    } else if (status === 'failed') {
      bg = theme.dangerTint;
      color = theme.danger;
      label = 'Failed';
    } else if (status === 'cancelled') {
      label = 'Cancelled';
    }

    return (
      <View style={[styles.statusPill, { backgroundColor: bg }]}>
        <Text style={[styles.statusPillText, { color }]}>{label}</Text>
      </View>
    );
  };

  const completedCount = queueItems.filter((item) => item.status === 'done').length;

  return (
    <SafeAreaView
      edges={['bottom']}
      style={[styles.safeArea, { backgroundColor: theme.background }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Overall Batch Progress Header */}
        <View
          style={[
            styles.progressHeaderCard,
            { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
          ]}
        >
          <View style={styles.progressTopRow}>
            <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
              FIFO Batch Queue ({completedCount}/{queueItems.length})
            </Text>
            <Text style={[styles.percentText, { color: theme.primary }]}>
              {overallPercent}%
            </Text>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: theme.surfaceBorder }]}>
            <View
              style={[
                styles.progressFill,
                { backgroundColor: theme.primary, width: `${overallPercent}%` },
              ]}
            />
          </View>
          <Text style={[styles.headerHint, { color: theme.textSecondary }]}>
            Processes 1 file at a time (up to {MAX_BATCH_FILES} files) to protect 3 GB RAM devices.
          </Text>
        </View>

        {/* Operation Pills */}
        <View style={styles.opGrid}>
          {BATCH_OPERATIONS.map((op) => {
            const active = operation === op.id;
            return (
              <Pressable
                key={op.id}
                disabled={running}
                onPress={() => setOperation(op.id)}
                style={[
                  styles.opPill,
                  {
                    backgroundColor: active ? theme.primary : theme.surface,
                    borderColor: active ? theme.primary : theme.surfaceBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.opLabel,
                    active ? styles.opLabelActive : { color: theme.textPrimary },
                  ]}
                >
                  {op.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Pick up to 50 files */}
        <Pressable
          onPress={handlePickBatchFiles}
          disabled={running}
          style={[
            styles.pickBtn,
            { backgroundColor: theme.surface, borderColor: theme.primary },
          ]}
        >
          <FilePlus2 size={18} color={theme.primary} />
          <Text style={[styles.pickBtnText, { color: theme.primary }]}>
            Select up to {MAX_BATCH_FILES} Files
          </Text>
        </Pressable>

        {/* Queue List */}
        <View style={styles.queueList}>
          {queueItems.map((item) => (
            <View
              key={item.id}
              style={[
                styles.queueRow,
                { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
              ]}
            >
              <View style={styles.queueMeta}>
                <Text numberOfLines={1} style={[styles.fileName, { color: theme.textPrimary }]}>
                  {item.file.name}
                </Text>
                <Text style={[styles.fileSize, { color: theme.textSecondary }]}>
                  {formatBytes(item.file.sizeBytes)}
                  {item.errorMessage ? ` · ${item.errorMessage}` : ''}
                </Text>
              </View>
              {renderStatusPill(item.status)}
            </View>
          ))}
        </View>
      </ScrollView>

      {/* Sticky Bottom Thumb-Zone Action */}
      <View
        style={[
          styles.stickyFooter,
          { backgroundColor: theme.surface, borderTopColor: theme.surfaceBorder },
        ]}
      >
        {running ? (
          <Pressable
            onPress={handleCancelBatch}
            accessibilityRole="button"
            style={[styles.ctaButton, { backgroundColor: theme.danger }]}
          >
            <XOctagon size={18} color="#FFFFFF" />
            <Text style={styles.ctaText}>Cancel Batch Queue</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={handleStartBatch}
            disabled={queueItems.length === 0}
            accessibilityRole="button"
            style={[
              styles.ctaButton,
              {
                backgroundColor:
                  queueItems.length === 0 ? theme.surfaceBorder : theme.primary,
              },
            ]}
          >
            <Play size={18} color="#FFFFFF" fill="#FFFFFF" />
            <Text
              style={[
                styles.ctaText,
                queueItems.length === 0
                  ? { color: theme.textSecondary }
                  : styles.ctaTextActive,
              ]}
            >
              Run Sequential Batch
            </Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 28 },
  progressHeaderCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  progressTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: { fontSize: 16, fontWeight: '700' },
  percentText: { fontSize: 16, fontWeight: '800' },
  progressTrack: { height: 8, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  headerHint: { fontSize: 12 },
  opGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opPill: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  opLabel: { fontSize: 13, fontWeight: '700' },
  opLabelActive: { color: '#FFFFFF' },
  pickBtn: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  pickBtnText: { fontSize: 14, fontWeight: '700' },
  queueList: { gap: 8 },
  queueRow: {
    minHeight: 60,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  queueMeta: { flex: 1, minWidth: 0 },
  fileName: { fontSize: 14, fontWeight: '600' },
  fileSize: { fontSize: 12, marginTop: 2 },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusPillText: { fontSize: 12, fontWeight: '700' },
  stickyFooter: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  ctaButton: {
    minHeight: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: { fontSize: 16, fontWeight: '700' },
  ctaTextActive: { color: '#FFFFFF' },
});

import DocumentPicker from 'react-native-document-picker';
import RNFS from 'react-native-fs';
import { FolderWatchPreset, HistoryItem, SelectedFile } from '../../types/models';
import {
  TEMP_JOBS_DIR,
  cleanupTempPaths,
  createUniqueFilename,
  ensureDirExists,
  normalizeFsPath,
} from '../../utils/tempCache';
import { addHistoryItem } from '../historyService';
import {
  cancelNativeFolderWatch,
  compressPdf,
  consumeNativePendingWatchFiles,
  renderPdfToImages,
  scheduleNativeFolderWatch,
} from '../native/nativePdfBridge';
import { imagesToPdf } from '../pdf/pdfService';
import { runBatchQueue } from './batchQueueService';

const WATCHER_STATE_PATH = `${RNFS.DocumentDirectoryPath}/folder_watcher_state.json`;

export interface FolderWatcherConfig {
  enabled: boolean;
  folderUri: string;
  folderName: string;
  preset: FolderWatchPreset;
  processedUris: string[];
  lastSweepAt: number | null;
}

const DEFAULT_WATCHER_CONFIG: FolderWatcherConfig = {
  enabled: false,
  folderUri: '',
  folderName: '',
  preset: 'COMPRESS_PDF',
  processedUris: [],
  lastSweepAt: null,
};

export async function loadFolderWatcherConfig(): Promise<FolderWatcherConfig> {
  try {
    if (!(await RNFS.exists(WATCHER_STATE_PATH))) {
      return DEFAULT_WATCHER_CONFIG;
    }
    const raw = await RNFS.readFile(WATCHER_STATE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<FolderWatcherConfig>;
    return {
      ...DEFAULT_WATCHER_CONFIG,
      ...parsed,
      processedUris: Array.isArray(parsed.processedUris) ? parsed.processedUris : [],
    };
  } catch {
    return DEFAULT_WATCHER_CONFIG;
  }
}

export async function saveFolderWatcherConfig(
  config: FolderWatcherConfig,
): Promise<void> {
  await RNFS.writeFile(WATCHER_STATE_PATH, JSON.stringify(config), 'utf8');
}

/**
 * Prompts the user to designate a local folder via Android SAF / iOS Document Picker.
 */
export async function pickWatchedFolder(): Promise<{ uri: string; name: string } | null> {
  try {
    const response = await DocumentPicker.pickDirectory();
    if (!response?.uri) {
      return null;
    }
    const decoded = decodeURIComponent(response.uri);
    const segments = decoded.split(/[/:]/).filter(Boolean);
    const folderName = segments[segments.length - 1] ?? 'Watched Folder';
    return { uri: response.uri, name: folderName };
  } catch (error) {
    if (DocumentPicker.isCancel(error)) {
      return null;
    }
    throw error;
  }
}

/**
 * Enables or disables native background folder watching (WorkManager on Android,
 * BGAppRefreshTask on iOS).
 */
export async function setFolderWatchActive(
  enabled: boolean,
  folderUri: string,
  folderName: string,
  preset: FolderWatchPreset,
): Promise<FolderWatcherConfig> {
  const existing = await loadFolderWatcherConfig();
  const nextConfig: FolderWatcherConfig = {
    ...existing,
    enabled,
    folderUri,
    folderName,
    preset,
  };
  await saveFolderWatcherConfig(nextConfig);

  if (enabled && folderUri) {
    await scheduleNativeFolderWatch(folderUri, 15);
  } else {
    await cancelNativeFolderWatch();
  }

  return nextConfig;
}

function isFileMatchingPreset(pathOrUri: string, preset: FolderWatchPreset): boolean {
  const lower = pathOrUri.toLowerCase();
  if (preset === 'IMAGES_TO_PDF') {
    return lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png');
  }
  return lower.endsWith('.pdf');
}

async function discoverCandidateFiles(config: FolderWatcherConfig): Promise<SelectedFile[]> {
  const seen = new Set(config.processedUris);
  const candidates: SelectedFile[] = [];

  // 1. Native background worker queued URIs (SAF on Android)
  const nativePending = await consumeNativePendingWatchFiles();
  for (const uri of nativePending) {
    if (!seen.has(uri) && isFileMatchingPreset(uri, config.preset)) {
      candidates.push({
        id: `watch_${Date.now()}_${candidates.length}`,
        uri,
        name: decodeURIComponent(uri.split('/').pop() ?? 'watched_file'),
        sizeBytes: 0,
        mimeType: uri.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg',
      });
    }
  }

  // 2. Direct filesystem scan for file:// directories (iOS or local app folder)
  const cleanDir = normalizeFsPath(config.folderUri);
  if (!config.folderUri.startsWith('content://') && (await RNFS.exists(cleanDir))) {
    const entries = await RNFS.readDir(cleanDir);
    for (const entry of entries) {
      if (
        entry.isFile() &&
        !seen.has(entry.path) &&
        isFileMatchingPreset(entry.name, config.preset)
      ) {
        candidates.push({
          id: `watch_${Date.now()}_${candidates.length}`,
          uri: entry.path,
          name: entry.name,
          sizeBytes: entry.size,
          mimeType: entry.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg',
        });
      }
    }
  }

  return candidates;
}

/**
 * Executes a sequential offline sweep over newly detected files in the watched
 * folder and records completed outputs to local SQLite history.
 */
export async function runFolderWatchSweep(
  signal: AbortSignal,
): Promise<{ processedCount: number; newHistoryItems: HistoryItem[] }> {
  const config = await loadFolderWatcherConfig();
  if (!config.enabled || !config.folderUri) {
    return { processedCount: 0, newHistoryItems: [] };
  }

  const candidates = await discoverCandidateFiles(config);
  if (candidates.length === 0) {
    await saveFolderWatcherConfig({ ...config, lastSweepAt: Date.now() });
    return { processedCount: 0, newHistoryItems: [] };
  }

  const newHistoryItems: HistoryItem[] = [];
  const execution = await runBatchQueue(
    candidates,
    async (file, itemSignal) => {
      if (config.preset === 'COMPRESS_PDF') {
        const res = await compressPdf(file.uri, 'medium');
        return { outputPath: res.outputPath, outputSizeBytes: res.compressedSizeBytes };
      }
      if (config.preset === 'PDF_TO_IMAGES') {
        const res = await renderPdfToImages(file.uri, 'jpg', 85);
        const firstPath = res.outputPaths[0] ?? '';
        const stat = firstPath ? await RNFS.stat(firstPath) : { size: 0 };
        return { outputPath: firstPath, outputSizeBytes: Number(stat.size) || 0 };
      }
      if (file.uri.startsWith('content://')) {
        await ensureDirExists(TEMP_JOBS_DIR);
        const ext = file.name.split('.').pop() ?? 'jpg';
        const tempImg = `${TEMP_JOBS_DIR}/${createUniqueFilename('watch_img', ext)}`;
        try {
          await RNFS.copyFile(file.uri, tempImg);
          const res = await imagesToPdf([tempImg], 'A4', undefined, itemSignal);
          return { outputPath: res.outputPath, outputSizeBytes: res.outputSizeBytes };
        } finally {
          await cleanupTempPaths([tempImg]);
        }
      }
      const res = await imagesToPdf([file.uri], 'A4', undefined, itemSignal);
      return { outputPath: res.outputPath, outputSizeBytes: res.outputSizeBytes };
    },
    signal,
    undefined,
    false,
  );

  const nextProcessed = new Set(config.processedUris);
  for (const item of execution.items) {
    if (item.status === 'done' && item.outputPath) {
      nextProcessed.add(item.file.uri);
      const historyEntry: HistoryItem = {
        id: `hist_watch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        operationType: config.preset,
        inputNames: [item.file.name],
        outputPath: item.outputPath,
        outputSizeBytes: item.outputSizeBytes ?? 0,
        createdAt: Date.now(),
      };
      await addHistoryItem(historyEntry);
      newHistoryItems.push(historyEntry);
    }
  }

  await saveFolderWatcherConfig({
    ...config,
    processedUris: Array.from(nextProcessed).slice(-500),
    lastSweepAt: Date.now(),
  });

  return {
    processedCount: newHistoryItems.length,
    newHistoryItems,
  };
}

import { OperationType, SelectedFile } from '../../types/models';
import { cleanupTempPaths } from '../../utils/tempCache';
import { cancelCurrentJob } from '../native/nativePdfBridge';

export const MAX_BATCH_FILES = 50;

export type BatchOperationType = Extract<
  OperationType,
  'COMPRESS_PDF' | 'PDF_TO_IMAGES' | 'OCR_EXTRACT' | 'OFFICE_TO_PDF' | 'IMAGES_TO_PDF'
>;

export type BatchItemStatus = 'queued' | 'processing' | 'done' | 'failed' | 'cancelled';

export interface BatchQueueItem {
  id: string;
  file: SelectedFile;
  status: BatchItemStatus;
  outputPath?: string;
  outputSizeBytes?: number;
  errorMessage?: string;
}

export interface BatchExecutionResult {
  items: BatchQueueItem[];
  completedCount: number;
  failedCount: number;
  cancelledCount: number;
}

export type BatchItemProcessor = (
  item: SelectedFile,
  signal: AbortSignal,
) => Promise<{ outputPath: string; outputSizeBytes: number }>;

export interface BatchProgressSnapshot {
  items: BatchQueueItem[];
  currentIndex: number;
  totalCount: number;
  overallPercent: number;
}

/**
 * Validates and caps batch inputs at MAX_BATCH_FILES (50) for 3 GB RAM safety.
 */
export function createBatchQueue(files: SelectedFile[]): BatchQueueItem[] {
  if (files.length > MAX_BATCH_FILES) {
    throw new Error(`Batch queue supports up to ${MAX_BATCH_FILES} files at once.`);
  }
  return files.map((file) => ({
    id: file.id,
    file,
    status: 'queued',
  }));
}

/**
 * Processes queued files strictly sequentially (1 file at a time, FIFO) and
 * flushes temp files between jobs to prevent OOM on 3 GB RAM devices.
 * Cancellation halts immediately and marks remaining queued items as 'cancelled'.
 */
export async function runBatchQueue(
  files: SelectedFile[],
  processor: BatchItemProcessor,
  signal: AbortSignal,
  onSnapshot?: (snapshot: BatchProgressSnapshot) => void,
  cleanupAfterEachItem = true,
): Promise<BatchExecutionResult> {
  const queue = createBatchQueue(files);
  const total = queue.length;

  const emitSnapshot = (currentIndex: number) => {
    const settled = queue.filter(
      (entry) => entry.status === 'done' || entry.status === 'failed' || entry.status === 'cancelled',
    ).length;
    onSnapshot?.({
      items: queue.map((entry) => ({ ...entry })),
      currentIndex,
      totalCount: total,
      overallPercent: total === 0 ? 100 : Math.round((settled / total) * 100),
    });
  };

  emitSnapshot(0);

  for (let i = 0; i < total; i += 1) {
    if (signal.aborted) {
      for (let rest = i; rest < total; rest += 1) {
        queue[rest].status = 'cancelled';
      }
      await cancelCurrentJob().catch(() => false);
      emitSnapshot(i);
      break;
    }

    queue[i].status = 'processing';
    emitSnapshot(i);

    try {
      const output = await processor(queue[i].file, signal);
      if (signal.aborted) {
        queue[i].status = 'cancelled';
      } else {
        queue[i].status = 'done';
        queue[i].outputPath = output.outputPath;
        queue[i].outputSizeBytes = output.outputSizeBytes;
      }
    } catch (error) {
      if (signal.aborted) {
        queue[i].status = 'cancelled';
      } else {
        queue[i].status = 'failed';
        queue[i].errorMessage =
          error instanceof Error ? error.message : 'Unable to process file.';
      }
    } finally {
      if (cleanupAfterEachItem && queue[i].file.uri.includes('/picked/')) {
        await cleanupTempPaths([queue[i].file.uri]);
      }
    }

    emitSnapshot(i + 1);
  }

  return {
    items: queue,
    completedCount: queue.filter((item) => item.status === 'done').length,
    failedCount: queue.filter((item) => item.status === 'failed').length,
    cancelledCount: queue.filter((item) => item.status === 'cancelled').length,
  };
}

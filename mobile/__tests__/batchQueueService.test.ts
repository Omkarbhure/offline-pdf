import {
  MAX_BATCH_FILES,
  createBatchQueue,
  runBatchQueue,
} from '../src/services/batch/batchQueueService';
import { SelectedFile } from '../src/types/models';

function makeDummyFiles(count: number): SelectedFile[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `file-${idx + 1}`,
    uri: `/tmp/sample_${idx + 1}.pdf`,
    name: `sample_${idx + 1}.pdf`,
    sizeBytes: 1024 * (idx + 1),
    mimeType: 'application/pdf',
  }));
}

describe('batchQueueService FIFO & cancellation safety', () => {
  it('enforces the 50-file batch ceiling for 3 GB RAM protection', () => {
    expect(createBatchQueue(makeDummyFiles(MAX_BATCH_FILES))).toHaveLength(50);
    expect(() => createBatchQueue(makeDummyFiles(51))).toThrow(/up to 50 files/i);
  });

  it('processes files strictly sequentially (1 at a time in FIFO order)', async () => {
    const files = makeDummyFiles(4);
    const controller = new AbortController();
    const executionOrder: string[] = [];
    let activeWorkers = 0;
    let maxConcurrent = 0;

    const result = await runBatchQueue(
      files,
      async (file) => {
        activeWorkers += 1;
        maxConcurrent = Math.max(maxConcurrent, activeWorkers);
        executionOrder.push(file.id);
        await new Promise((resolve) => setTimeout(resolve, 10));
        activeWorkers -= 1;
        return { outputPath: `/out/${file.name}`, outputSizeBytes: 512 };
      },
      controller.signal,
      undefined,
      false,
    );

    expect(maxConcurrent).toBe(1);
    expect(executionOrder).toEqual(['file-1', 'file-2', 'file-3', 'file-4']);
    expect(result.completedCount).toBe(4);
    expect(result.failedCount).toBe(0);
    expect(result.cancelledCount).toBe(0);
  });

  it('isolates per-file failures without crashing remaining queued items', async () => {
    const files = makeDummyFiles(3);
    const controller = new AbortController();

    const result = await runBatchQueue(
      files,
      async (file) => {
        if (file.id === 'file-2') {
          throw new Error('Corrupted PDF file.');
        }
        return { outputPath: `/out/${file.name}`, outputSizeBytes: 256 };
      },
      controller.signal,
      undefined,
      false,
    );

    expect(result.completedCount).toBe(2);
    expect(result.failedCount).toBe(1);
    expect(result.items[1].status).toBe('failed');
    expect(result.items[1].errorMessage).toBe('Corrupted PDF file.');
    expect(result.items[2].status).toBe('done');
  });

  it('cancels remaining queued items immediately when AbortController aborts', async () => {
    const files = makeDummyFiles(5);
    const controller = new AbortController();
    const processedIds: string[] = [];

    const result = await runBatchQueue(
      files,
      async (file) => {
        processedIds.push(file.id);
        if (file.id === 'file-2') {
          controller.abort();
        }
        return { outputPath: `/out/${file.name}`, outputSizeBytes: 300 };
      },
      controller.signal,
      undefined,
      false,
    );

    expect(processedIds).toEqual(['file-1', 'file-2']);
    expect(result.items[0].status).toBe('done');
    expect(result.items[1].status).toBe('cancelled');
    expect(result.items[2].status).toBe('cancelled');
    expect(result.items[3].status).toBe('cancelled');
    expect(result.items[4].status).toBe('cancelled');
    expect(result.cancelledCount).toBe(4);
  });
});

import fs from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import RNFS from 'react-native-fs';
import {
  imagesToPdf,
  mergePdfs,
  splitPdf,
} from '../src/services/pdf/pdfService';
import { formatBytes } from '../src/utils/formatters';

interface BenchmarkRow {
  scenario: string;
  target: string;
  durationMs: number;
  heapDeltaMb: number;
  peakRssMb: number;
  outputSize: string;
  passed: boolean;
}

/**
 * Minimal valid 1x1 RGBA PNG binary fixture for deterministic offline benchmarks.
 */
const SAMPLE_1X1_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const WORK_DIR = `${RNFS.CachesDirectoryPath}/benchmark_fixtures`;
const results: BenchmarkRow[] = [];

function toMegabytes(bytes: number): number {
  return Number((bytes / (1024 * 1024)).toFixed(2));
}

async function generateSyntheticPdf(filePath: string, pageCount: number): Promise<void> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i += 1) {
    const page = doc.addPage([595.28, 841.89]);
    page.drawText(`Benchmark Page ${i + 1}`, { x: 48, y: 780, size: 12 });
  }
  const bytes = await doc.save();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, Buffer.from(bytes));
}

function printMarkdownReport(rows: BenchmarkRow[]): void {
  const lines = [
    '',
    '### Automated Benchmark Results (SRS Section 9)',
    '',
    '| Benchmark Scenario | SRS Target | Duration (ms) | Heap Delta (MB) | RSS (MB) | Output Size | Status |',
    '|---|---|---:|---:|---:|---:|:---:|',
    ...rows.map(
      (row) =>
        `| ${row.scenario} | ${row.target} | ${row.durationMs.toFixed(1)} | ${row.heapDeltaMb.toFixed(2)} | ${row.peakRssMb.toFixed(2)} | ${row.outputSize} | ${row.passed ? 'PASS' : 'FAIL'} |`,
    ),
    '',
  ];
  console.log(lines.join('\n'));
}

describe('SRS Performance & Memory Benchmarks', () => {
  jest.setTimeout(60000);

  beforeAll(async () => {
    await RNFS.mkdir(WORK_DIR);
  });

  afterAll(async () => {
    printMarkdownReport(results);
    await RNFS.unlink(WORK_DIR);
  });

  it('converts 20 images to PDF in under 10 seconds', async () => {
    const imagePaths: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      const imgPath = `${WORK_DIR}/img_${i + 1}.png`;
      await RNFS.writeFile(imgPath, SAMPLE_1X1_PNG_BASE64, 'base64');
      imagePaths.push(imgPath);
    }

    const controller = new AbortController();
    const beforeMem = process.memoryUsage();
    const start = performance.now();

    const output = await imagesToPdf(imagePaths, 'A4', undefined, controller.signal);

    const durationMs = performance.now() - start;
    const afterMem = process.memoryUsage();
    const passed = durationMs < 10000 && output.pageCount === 20;

    results.push({
      scenario: 'Images to PDF (20 images)',
      target: '< 10,000 ms',
      durationMs,
      heapDeltaMb: toMegabytes(Math.max(0, afterMem.heapUsed - beforeMem.heapUsed)),
      peakRssMb: toMegabytes(afterMem.rss),
      outputSize: formatBytes(output.outputSizeBytes),
      passed,
    });

    expect(output.pageCount).toBe(20);
    expect(output.outputSizeBytes).toBeGreaterThan(0);
    expect(durationMs).toBeLessThan(10000);
  });

  it('merges two 100-page PDFs in under 15 seconds', async () => {
    const pdfA = `${WORK_DIR}/sample_100_a.pdf`;
    const pdfB = `${WORK_DIR}/sample_100_b.pdf`;
    await generateSyntheticPdf(pdfA, 100);
    await generateSyntheticPdf(pdfB, 100);

    const controller = new AbortController();
    const beforeMem = process.memoryUsage();
    const start = performance.now();

    const output = await mergePdfs([pdfA, pdfB], undefined, controller.signal);

    const durationMs = performance.now() - start;
    const afterMem = process.memoryUsage();
    const passed = durationMs < 15000 && output.pageCount === 200;

    results.push({
      scenario: 'Merge 2 × 100-page PDFs',
      target: '< 15,000 ms',
      durationMs,
      heapDeltaMb: toMegabytes(Math.max(0, afterMem.heapUsed - beforeMem.heapUsed)),
      peakRssMb: toMegabytes(afterMem.rss),
      outputSize: formatBytes(output.outputSizeBytes),
      passed,
    });

    expect(output.pageCount).toBe(200);
    expect(durationMs).toBeLessThan(15000);
  });

  it('processes a 300-page PDF without OOM errors', async () => {
    const pdf300 = `${WORK_DIR}/stress_300_pages.pdf`;
    await generateSyntheticPdf(pdf300, 300);

    const controller = new AbortController();
    const beforeMem = process.memoryUsage();
    const start = performance.now();

    const output = await splitPdf(
      pdf300,
      'RANGE',
      '1-50, 150-200, 300',
      undefined,
      controller.signal,
    );

    const durationMs = performance.now() - start;
    const afterMem = process.memoryUsage();
    const passed = output.pageCount === 102 && output.outputSizeBytes > 0;

    results.push({
      scenario: '300-page PDF Range Split (102 pages)',
      target: '0 OOM crashes (3 GB RAM)',
      durationMs,
      heapDeltaMb: toMegabytes(Math.max(0, afterMem.heapUsed - beforeMem.heapUsed)),
      peakRssMb: toMegabytes(afterMem.rss),
      outputSize: formatBytes(output.outputSizeBytes),
      passed,
    });

    expect(output.pageCount).toBe(102);
    expect(output.outputSizeBytes).toBeGreaterThan(0);
  });
});

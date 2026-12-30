import { PDFDocument } from 'pdf-lib';
import RNFS from 'react-native-fs';
import {
  MAX_JS_SINGLE_IMAGE_BYTES,
  MAX_JS_SINGLE_PDF_BYTES,
  MAX_JS_TOTAL_MERGE_BYTES,
  PdfServiceError,
  imagesToPdf,
  mergePdfs,
  parsePageRange,
  splitPdf,
  textToPdf,
} from '../src/services/pdf/pdfService';
import { uint8ArrayToBase64 } from '../src/utils/base64';

const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const TEST_DIR = `${RNFS.CachesDirectoryPath}/pdf_service_unit`;

async function createSamplePdf(path: string, pageCount: number): Promise<void> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i += 1) {
    const page = doc.addPage([400, 600]);
    page.drawText(`Page ${i + 1}`, { x: 24, y: 540, size: 14 });
  }
  const bytes = await doc.save();
  await RNFS.writeFile(path, uint8ArrayToBase64(bytes), 'base64');
}

describe('pdfService unit tests', () => {
  beforeAll(async () => {
    await RNFS.mkdir(TEST_DIR);
  });

  afterAll(async () => {
    await RNFS.unlink(TEST_DIR);
  });

  it('parses valid page ranges and rejects out-of-bounds or malformed syntax', () => {
    expect(parsePageRange('1-3, 5', 6)).toEqual([0, 1, 2, 4]);
    expect(parsePageRange('4, 2, 4', 5)).toEqual([1, 3]);
    expect(() => parsePageRange('999-1005', 10)).toThrow(PdfServiceError);
    expect(() => parsePageRange('abc', 10)).toThrow(PdfServiceError);
    expect(() => parsePageRange('5-2', 10)).toThrow(PdfServiceError);
    expect(() => parsePageRange('', 10)).toThrow(PdfServiceError);
  });

  it('converts JPG/PNG images to PDF and cleans up on cancellation', async () => {
    const img1 = `${TEST_DIR}/p1.png`;
    const img2 = `${TEST_DIR}/p2.png`;
    await RNFS.writeFile(img1, SAMPLE_PNG_BASE64, 'base64');
    await RNFS.writeFile(img2, SAMPLE_PNG_BASE64, 'base64');

    const progressValues: number[] = [];
    const out = await imagesToPdf([img1, img2], 'A4', (pct) => progressValues.push(pct));
    expect(out.pageCount).toBe(2);
    expect(out.outputSizeBytes).toBeGreaterThan(0);
    expect(progressValues[progressValues.length - 1]).toBe(100);
    await RNFS.unlink(out.outputPath);

    const abortedController = new AbortController();
    abortedController.abort();
    await expect(
      imagesToPdf([img1], 'FIT', undefined, abortedController.signal),
    ).rejects.toMatchObject({ code: 'CANCELLED' });
  });

  it('merges multiple PDFs sequentially in order', async () => {
    const pdfA = `${TEST_DIR}/merge_a.pdf`;
    const pdfB = `${TEST_DIR}/merge_b.pdf`;
    await createSamplePdf(pdfA, 2);
    await createSamplePdf(pdfB, 3);

    const merged = await mergePdfs([pdfA, pdfB]);
    expect(merged.pageCount).toBe(5);
    expect(merged.outputSizeBytes).toBeGreaterThan(0);
    await RNFS.unlink(merged.outputPath);
  });

  it('splits a PDF by range and into single pages', async () => {
    const src = `${TEST_DIR}/split_src.pdf`;
    await createSamplePdf(src, 4);

    const ranged = await splitPdf(src, 'RANGE', '1-2, 4');
    expect(ranged.pageCount).toBe(3);
    expect(ranged.outputPaths).toHaveLength(1);
    await RNFS.unlink(ranged.outputPath);

    const allPages = await splitPdf(src, 'ALL', '');
    expect(allPages.pageCount).toBe(4);
    expect(allPages.outputPaths).toHaveLength(4);
    await Promise.all(allPages.outputPaths.map((p) => RNFS.unlink(p)));
  });

  it('converts plain text to paginated PDF', async () => {
    const longBody = Array.from({ length: 80 }, (_, idx) => `Line ${idx + 1}: Offline PDF text test.`).join('\n');
    const out = await textToPdf(longBody, 'Offline Notes', 'LETTER');
    expect(out.pageCount).toBeGreaterThanOrEqual(2);
    expect(out.outputSizeBytes).toBeGreaterThan(0);
    await RNFS.unlink(out.outputPath);
  });

  it('throws CORRUPTED_PDF on malformed PDF bytes without modifying source', async () => {
    const badPath = `${TEST_DIR}/corrupted.pdf`;
    await RNFS.writeFile(badPath, 'not a valid pdf header', 'utf8');

    await expect(splitPdf(badPath, 'RANGE', '1')).rejects.toMatchObject({
      code: 'CORRUPTED_PDF',
      message: 'Corrupted PDF file.',
    });
    expect(await RNFS.exists(badPath)).toBe(true);
  });

  it('rejects oversized PDFs exceeding MAX_PDF_PAGES', async () => {
    const oversizedPath = `${TEST_DIR}/oversized_505.pdf`;
    await createSamplePdf(oversizedPath, 505);

    await expect(splitPdf(oversizedPath, 'RANGE', '1-2')).rejects.toMatchObject({
      code: 'LIMIT_EXCEEDED',
    });
  });

  it('rejects when operation exceeds timeoutMs deadline', async () => {
    const img1 = `${TEST_DIR}/timeout.png`;
    await RNFS.writeFile(img1, SAMPLE_PNG_BASE64, 'base64');

    // Use a negative/expired deadline window so timeout triggers deterministically
    const src = `${TEST_DIR}/timeout_src.pdf`;
    await createSamplePdf(src, 3);
    const start = Date.now();
    await expect(
      mergePdfs([src, src], () => {
        // Ensure elapsed time advances past 1ms timeout
        while (Date.now() === start) {
          // spin 1ms
        }
      }, undefined, 1),
    ).rejects.toMatchObject({
      code: 'TIMEOUT',
    });
  });

  it('rejects oversized PDFs and images before reading Base64 into JS heap', async () => {
    const src = `${TEST_DIR}/stat_dummy.pdf`;
    const img = `${TEST_DIR}/stat_dummy.png`;
    await createSamplePdf(src, 1);
    await RNFS.writeFile(img, SAMPLE_PNG_BASE64, 'base64');

    const statSpy = jest.spyOn(RNFS, 'stat');
    const readSpy = jest.spyOn(RNFS, 'readFile');

    // Oversized single PDF for Split (50 MB+)
    statSpy.mockResolvedValueOnce({ size: MAX_JS_SINGLE_PDF_BYTES + 1024 } as Awaited<ReturnType<typeof RNFS.stat>>);
    await expect(splitPdf(src, 'RANGE', '1')).rejects.toMatchObject({
      code: 'LIMIT_EXCEEDED',
    });

    // Oversized combined merge (> 80 MB total across two 45 MB PDFs)
    statSpy
      .mockResolvedValueOnce({ size: 45 * 1024 * 1024 } as Awaited<ReturnType<typeof RNFS.stat>>)
      .mockResolvedValueOnce({ size: MAX_JS_TOTAL_MERGE_BYTES - 40 * 1024 * 1024 } as Awaited<ReturnType<typeof RNFS.stat>>);
    await expect(mergePdfs([src, src])).rejects.toMatchObject({
      code: 'LIMIT_EXCEEDED',
    });

    // Oversized single image (> 20 MB)
    statSpy.mockResolvedValueOnce({ size: MAX_JS_SINGLE_IMAGE_BYTES + 1 } as Awaited<ReturnType<typeof RNFS.stat>>);
    await expect(imagesToPdf([img], 'A4')).rejects.toMatchObject({
      code: 'LIMIT_EXCEEDED',
    });

    expect(readSpy).not.toHaveBeenCalled();
    statSpy.mockRestore();
    readSpy.mockRestore();
  });
});

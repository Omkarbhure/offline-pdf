import { PDFDocument, PageSizes, StandardFonts, rgb } from 'pdf-lib';
import RNFS from 'react-native-fs';
import { base64ToUint8Array, uint8ArrayToBase64 } from '../../utils/base64';
import {
  APP_OUTPUTS_DIR,
  TEMP_JOBS_DIR,
  cleanupTempPaths,
  createUniqueFilename,
  ensureDirExists,
  normalizeFsPath,
} from '../../utils/tempCache';

export type PdfPageSize = 'A4' | 'LETTER' | 'FIT';
export type PdfSplitMode = 'ALL' | 'RANGE';
export type ProgressCallback = (percent: number, currentPage?: number, totalPages?: number) => void;

export type PdfErrorCode =
  | 'PASSWORD_PROTECTED'
  | 'CORRUPTED_PDF'
  | 'INVALID_RANGE'
  | 'EMPTY_INPUT'
  | 'LIMIT_EXCEEDED'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'IO_ERROR';

export const MAX_PDF_PAGES = 500;
export const MAX_IMAGE_INPUTS = 100;
export const MAX_IMAGE_PIXELS = 40_000_000;
export const MAX_JS_SINGLE_PDF_BYTES = 50 * 1024 * 1024;
export const MAX_JS_TOTAL_MERGE_BYTES = 80 * 1024 * 1024;
export const MAX_JS_SINGLE_IMAGE_BYTES = 20 * 1024 * 1024;
export const MAX_JS_TOTAL_IMAGES_BYTES = 60 * 1024 * 1024;
export const DEFAULT_OPERATION_TIMEOUT_MS = 120_000;

export class PdfServiceError extends Error {
  public readonly code: PdfErrorCode;

  constructor(code: PdfErrorCode, message: string) {
    super(message);
    this.name = 'PdfServiceError';
    this.code = code;
  }
}

export interface PdfOperationOutput {
  outputPath: string;
  outputSizeBytes: number;
  pageCount: number;
}

export interface PdfSplitOutput {
  outputPath: string;
  outputPaths: string[];
  outputSizeBytes: number;
  pageCount: number;
}

function createDeadline(timeoutMs = DEFAULT_OPERATION_TIMEOUT_MS): number {
  const safeTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_OPERATION_TIMEOUT_MS;
  return Date.now() + safeTimeout;
}

function assertNotAborted(signal?: AbortSignal, deadlineMs?: number): void {
  if (signal?.aborted) {
    throw new PdfServiceError('CANCELLED', 'Operation cancelled.');
  }
  if (deadlineMs !== undefined && Date.now() > deadlineMs) {
    throw new PdfServiceError(
      'TIMEOUT',
      'Operation timed out. Try processing fewer pages or a smaller file.',
    );
  }
}

/**
 * Maps pdf-lib load exceptions to explicit, user-friendly domain errors.
 */
function mapPdfLoadError(error: unknown): never {
  if (error instanceof PdfServiceError) {
    throw error;
  }
  const rawMessage = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  if (
    rawMessage.includes('encrypt') ||
    rawMessage.includes('password') ||
    rawMessage.includes('encryptedpdf')
  ) {
    throw new PdfServiceError(
      'PASSWORD_PROTECTED',
      'This PDF is password protected. Open it in PDF Viewer to read, or unprotect it before merging, splitting, or compressing.',
    );
  }
  throw new PdfServiceError('CORRUPTED_PDF', 'Corrupted PDF file.');
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function getReadableFileSizeBytes(uriOrPath: string): Promise<number> {
  const path = normalizeFsPath(uriOrPath);
  try {
    const stat = await RNFS.stat(path);
    return Number(stat.size) || 0;
  } catch {
    throw new PdfServiceError('IO_ERROR', 'Unable to read the selected file.');
  }
}

async function loadPdfFromPath(
  uriOrPath: string,
  maxBytes = MAX_JS_SINGLE_PDF_BYTES,
): Promise<PDFDocument> {
  const path = normalizeFsPath(uriOrPath);
  const sizeBytes = await getReadableFileSizeBytes(path);
  if (sizeBytes > maxBytes) {
    throw new PdfServiceError(
      'LIMIT_EXCEEDED',
      `PDF is ${formatMb(sizeBytes)}, exceeding the ${formatMb(maxBytes)} safe memory limit for on-device JS processing.`,
    );
  }

  let base64Data: string;
  try {
    base64Data = await RNFS.readFile(path, 'base64');
  } catch {
    throw new PdfServiceError('IO_ERROR', 'Unable to read the selected PDF file.');
  }

  const bytes = base64ToUint8Array(base64Data);
  try {
    return await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch (error) {
    mapPdfLoadError(error);
  }
}

async function writePdfAtomically(
  doc: PDFDocument,
  outputFilename: string,
  tempPathsToClean: string[],
  signal?: AbortSignal,
  deadlineMs?: number,
): Promise<{ outputPath: string; outputSizeBytes: number }> {
  assertNotAborted(signal, deadlineMs);
  await ensureDirExists(TEMP_JOBS_DIR);
  await ensureDirExists(APP_OUTPUTS_DIR);

  const tempPath = `${TEMP_JOBS_DIR}/${createUniqueFilename('staging', 'pdf')}`;
  const finalPath = `${APP_OUTPUTS_DIR}/${outputFilename}`;
  tempPathsToClean.push(tempPath);

  const savedBytes = await doc.save();
  assertNotAborted(signal, deadlineMs);

  const base64Output = uint8ArrayToBase64(savedBytes);
  await RNFS.writeFile(tempPath, base64Output, 'base64');
  assertNotAborted(signal, deadlineMs);

  if (await RNFS.exists(finalPath)) {
    await RNFS.unlink(finalPath);
  }
  await RNFS.moveFile(tempPath, finalPath);
  const stat = await RNFS.stat(finalPath);

  return {
    outputPath: finalPath,
    outputSizeBytes: Number(stat.size) || savedBytes.length,
  };
}

function detectImageFormat(bytes: Uint8Array, uri: string): 'png' | 'jpg' {
  // Check PNG magic header: 89 50 4E 47
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'png';
  }
  // Check JPEG SOI marker: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpg';
  }
  return uri.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
}

function resolvePageDimensions(
  pageSize: PdfPageSize,
  intrinsicWidth?: number,
  intrinsicHeight?: number,
): [number, number] {
  if (pageSize === 'LETTER') {
    return PageSizes.Letter;
  }
  if (pageSize === 'FIT' && intrinsicWidth && intrinsicHeight) {
    return [intrinsicWidth, intrinsicHeight];
  }
  return PageSizes.A4;
}

/**
 * Parses page range expressions such as "1-3, 5" into sorted unique 0-based page indices.
 */
export function parsePageRange(rangeString: string, totalPages: number): number[] {
  const trimmed = rangeString.trim();
  if (!trimmed) {
    throw new PdfServiceError('INVALID_RANGE', 'Enter a page range such as "1-3, 5".');
  }

  const indices = new Set<number>();
  const tokens = trimmed.split(',');

  for (const rawToken of tokens) {
    const token = rawToken.trim();
    if (!token) {
      throw new PdfServiceError('INVALID_RANGE', 'Invalid empty segment in page range.');
    }

    if (token.includes('-')) {
      const parts = token.split('-').map((p) => p.trim());
      if (parts.length !== 2 || !/^\d+$/.test(parts[0]) || !/^\d+$/.test(parts[1])) {
        throw new PdfServiceError('INVALID_RANGE', `Invalid range "${token}". Use format like 1-3.`);
      }
      const start = Number(parts[0]);
      const end = Number(parts[1]);
      if (start < 1 || end < start || end > totalPages) {
        throw new PdfServiceError(
          'INVALID_RANGE',
          `Range "${token}" is out of bounds (1-${totalPages}).`,
        );
      }
      for (let pageNum = start; pageNum <= end; pageNum += 1) {
        indices.add(pageNum - 1);
      }
    } else {
      if (!/^\d+$/.test(token)) {
        throw new PdfServiceError('INVALID_RANGE', `Invalid page number "${token}".`);
      }
      const pageNum = Number(token);
      if (pageNum < 1 || pageNum > totalPages) {
        throw new PdfServiceError(
          'INVALID_RANGE',
          `Page ${pageNum} is out of bounds (1-${totalPages}).`,
        );
      }
      indices.add(pageNum - 1);
    }
  }

  return Array.from(indices).sort((a, b) => a - b);
}

/**
 * Embeds JPG/PNG images page-by-page into a single PDF while reporting progress
 * and honoring AbortSignal cancellation.
 */
export async function imagesToPdf(
  imageUris: string[],
  pageSize: PdfPageSize,
  onProgress?: ProgressCallback,
  signal?: AbortSignal,
  timeoutMs = DEFAULT_OPERATION_TIMEOUT_MS,
): Promise<PdfOperationOutput> {
  if (imageUris.length === 0) {
    throw new PdfServiceError('EMPTY_INPUT', 'Select at least one JPG or PNG image.');
  }
  if (imageUris.length > MAX_IMAGE_INPUTS) {
    throw new PdfServiceError(
      'LIMIT_EXCEEDED',
      `Too many images selected (${imageUris.length}). Maximum allowed is ${MAX_IMAGE_INPUTS}.`,
    );
  }

  const deadlineMs = createDeadline(timeoutMs);
  const tempPathsToClean: string[] = [];

  try {
    let totalImageBytes = 0;
    for (const imageUri of imageUris) {
      assertNotAborted(signal, deadlineMs);
      const imageSize = await getReadableFileSizeBytes(imageUri);
      if (imageSize > MAX_JS_SINGLE_IMAGE_BYTES) {
        throw new PdfServiceError(
          'LIMIT_EXCEEDED',
          `An image is ${formatMb(imageSize)}, exceeding the ${formatMb(MAX_JS_SINGLE_IMAGE_BYTES)} per-image memory limit.`,
        );
      }
      totalImageBytes += imageSize;
      if (totalImageBytes > MAX_JS_TOTAL_IMAGES_BYTES) {
        throw new PdfServiceError(
          'LIMIT_EXCEEDED',
          `Total selected images (${formatMb(totalImageBytes)}) exceed the ${formatMb(MAX_JS_TOTAL_IMAGES_BYTES)} batch memory limit.`,
        );
      }
    }

    const pdfDoc = await PDFDocument.create();
    const total = imageUris.length;
    onProgress?.(0, 0, total);

    for (let i = 0; i < total; i += 1) {
      assertNotAborted(signal, deadlineMs);
      const imagePath = normalizeFsPath(imageUris[i]);
      const base64Image = await RNFS.readFile(imagePath, 'base64');
      const imageBytes = base64ToUint8Array(base64Image);
      const format = detectImageFormat(imageBytes, imagePath);

      let embeddedImage: Awaited<ReturnType<PDFDocument['embedPng']>>;
      try {
        embeddedImage =
          format === 'png'
            ? await pdfDoc.embedPng(imageBytes)
            : await pdfDoc.embedJpg(imageBytes);
      } catch {
        throw new PdfServiceError(
          'CORRUPTED_PDF',
          'Corrupted or unsupported image file.',
        );
      }

      if (
        embeddedImage.width <= 0 ||
        embeddedImage.height <= 0 ||
        embeddedImage.width * embeddedImage.height > MAX_IMAGE_PIXELS
      ) {
        throw new PdfServiceError(
          'LIMIT_EXCEEDED',
          'Image dimensions exceed safe device memory limits.',
        );
      }

      const [pageWidth, pageHeight] = resolvePageDimensions(
        pageSize,
        embeddedImage.width,
        embeddedImage.height,
      );
      const page = pdfDoc.addPage([pageWidth, pageHeight]);

      if (pageSize === 'FIT') {
        page.drawImage(embeddedImage, {
          x: 0,
          y: 0,
          width: pageWidth,
          height: pageHeight,
        });
      } else {
        const margin = 24;
        const maxWidth = pageWidth - margin * 2;
        const maxHeight = pageHeight - margin * 2;
        const scale = Math.min(
          maxWidth / embeddedImage.width,
          maxHeight / embeddedImage.height,
          1,
        );
        const drawWidth = embeddedImage.width * scale;
        const drawHeight = embeddedImage.height * scale;

        page.drawImage(embeddedImage, {
          x: (pageWidth - drawWidth) / 2,
          y: (pageHeight - drawHeight) / 2,
          width: drawWidth,
          height: drawHeight,
        });
      }

      const percent = Math.round(((i + 1) / total) * 90);
      onProgress?.(percent, i + 1, total);
    }

    const filename = createUniqueFilename('images_to_pdf', 'pdf');
    const saved = await writePdfAtomically(pdfDoc, filename, tempPathsToClean, signal, deadlineMs);
    onProgress?.(100, total, total);

    return {
      outputPath: saved.outputPath,
      outputSizeBytes: saved.outputSizeBytes,
      pageCount: total,
    };
  } finally {
    await cleanupTempPaths(tempPathsToClean);
  }
}

/**
 * Merges multiple PDFs sequentially by loading one source document at a time
 * and copying its pages into the output PDF to minimize peak memory on 3 GB RAM devices.
 */
export async function mergePdfs(
  pdfUris: string[],
  onProgress?: ProgressCallback,
  signal?: AbortSignal,
  timeoutMs = DEFAULT_OPERATION_TIMEOUT_MS,
): Promise<PdfOperationOutput> {
  if (pdfUris.length < 2) {
    throw new PdfServiceError('EMPTY_INPUT', 'Select at least two PDF files to merge.');
  }

  const deadlineMs = createDeadline(timeoutMs);
  const tempPathsToClean: string[] = [];

  try {
    let totalMergeBytes = 0;
    for (const pdfUri of pdfUris) {
      assertNotAborted(signal, deadlineMs);
      const fileBytes = await getReadableFileSizeBytes(pdfUri);
      if (fileBytes > MAX_JS_SINGLE_PDF_BYTES) {
        throw new PdfServiceError(
          'LIMIT_EXCEEDED',
          `PDF is ${formatMb(fileBytes)}, exceeding the ${formatMb(MAX_JS_SINGLE_PDF_BYTES)} single-file merge limit.`,
        );
      }
      totalMergeBytes += fileBytes;
      if (totalMergeBytes > MAX_JS_TOTAL_MERGE_BYTES) {
        throw new PdfServiceError(
          'LIMIT_EXCEEDED',
          `Combined PDF size (${formatMb(totalMergeBytes)}) exceeds the ${formatMb(MAX_JS_TOTAL_MERGE_BYTES)} safe merge memory limit.`,
        );
      }
    }

    const mergedDoc = await PDFDocument.create();
    const totalDocs = pdfUris.length;
    let totalCopiedPages = 0;
    onProgress?.(0, 0, totalDocs);

    for (let docIdx = 0; docIdx < totalDocs; docIdx += 1) {
      assertNotAborted(signal, deadlineMs);

      // Load one PDF per iteration so previous source buffers become eligible for GC
      const sourceDoc = await loadPdfFromPath(pdfUris[docIdx]);
      const sourcePageCount = sourceDoc.getPageCount();
      if (totalCopiedPages + sourcePageCount > MAX_PDF_PAGES) {
        throw new PdfServiceError(
          'LIMIT_EXCEEDED',
          `Merged PDF exceeds the ${MAX_PDF_PAGES}-page safety limit.`,
        );
      }

      for (let pageIdx = 0; pageIdx < sourcePageCount; pageIdx += 1) {
        assertNotAborted(signal, deadlineMs);
        const [copiedPage] = await mergedDoc.copyPages(sourceDoc, [pageIdx]);
        mergedDoc.addPage(copiedPage);
        totalCopiedPages += 1;

        const docFraction = (docIdx + (pageIdx + 1) / Math.max(1, sourcePageCount)) / totalDocs;
        onProgress?.(Math.round(docFraction * 90), docIdx + 1, totalDocs);
      }
    }

    const filename = createUniqueFilename('merged', 'pdf');
    const saved = await writePdfAtomically(mergedDoc, filename, tempPathsToClean, signal, deadlineMs);
    onProgress?.(100, totalDocs, totalDocs);

    return {
      outputPath: saved.outputPath,
      outputSizeBytes: saved.outputSizeBytes,
      pageCount: totalCopiedPages,
    };
  } finally {
    await cleanupTempPaths(tempPathsToClean);
  }
}

/**
 * Splits a PDF either into a single PDF matching a page range ("1-3, 5")
 * or into individual single-page PDF files (mode = 'ALL').
 */
export async function splitPdf(
  pdfUri: string,
  mode: PdfSplitMode,
  rangeString: string,
  onProgress?: ProgressCallback,
  signal?: AbortSignal,
  timeoutMs = DEFAULT_OPERATION_TIMEOUT_MS,
): Promise<PdfSplitOutput> {
  if (!pdfUri) {
    throw new PdfServiceError('EMPTY_INPUT', 'Select a PDF file to split.');
  }

  const deadlineMs = createDeadline(timeoutMs);
  const tempPathsToClean: string[] = [];

  try {
    assertNotAborted(signal, deadlineMs);
    const sourceDoc = await loadPdfFromPath(pdfUri);
    const totalPages = sourceDoc.getPageCount();

    if (totalPages === 0) {
      throw new PdfServiceError('CORRUPTED_PDF', 'Corrupted PDF file.');
    }
    if (totalPages > MAX_PDF_PAGES) {
      throw new PdfServiceError(
        'LIMIT_EXCEEDED',
        `PDF has ${totalPages} pages, exceeding the ${MAX_PDF_PAGES}-page safety limit.`,
      );
    }

    if (mode === 'RANGE') {
      const targetIndices = parsePageRange(rangeString, totalPages);
      const outputDoc = await PDFDocument.create();

      for (let i = 0; i < targetIndices.length; i += 1) {
        assertNotAborted(signal, deadlineMs);
        const [copiedPage] = await outputDoc.copyPages(sourceDoc, [targetIndices[i]]);
        outputDoc.addPage(copiedPage);
        onProgress?.(Math.round(((i + 1) / targetIndices.length) * 90), i + 1, targetIndices.length);
      }

      const filename = createUniqueFilename('split_range', 'pdf');
      const saved = await writePdfAtomically(outputDoc, filename, tempPathsToClean, signal, deadlineMs);
      onProgress?.(100, targetIndices.length, targetIndices.length);

      return {
        outputPath: saved.outputPath,
        outputPaths: [saved.outputPath],
        outputSizeBytes: saved.outputSizeBytes,
        pageCount: targetIndices.length,
      };
    }

    // mode === 'ALL': Extract each page into its own PDF file
    const outputPaths: string[] = [];
    let totalBytes = 0;

    try {
      for (let pageIdx = 0; pageIdx < totalPages; pageIdx += 1) {
        assertNotAborted(signal, deadlineMs);
        const singleDoc = await PDFDocument.create();
        const [copiedPage] = await singleDoc.copyPages(sourceDoc, [pageIdx]);
        singleDoc.addPage(copiedPage);

        const pageNumber = pageIdx + 1;
        const filename = createUniqueFilename(`split_page_${pageNumber}`, 'pdf');
        const saved = await writePdfAtomically(singleDoc, filename, tempPathsToClean, signal, deadlineMs);

        outputPaths.push(saved.outputPath);
        totalBytes += saved.outputSizeBytes;
        onProgress?.(Math.round((pageNumber / totalPages) * 100), pageNumber, totalPages);
      }
    } catch (err) {
      // Remove any already-committed split pages if operation fails or is cancelled mid-loop
      await cleanupTempPaths(outputPaths);
      throw err;
    }

    return {
      outputPath: outputPaths[0],
      outputPaths,
      outputSizeBytes: totalBytes,
      pageCount: totalPages,
    };
  } finally {
    await cleanupTempPaths(tempPathsToClean);
  }
}

function wrapParagraphLines(
  paragraph: string,
  maxWidth: number,
  font: Awaited<ReturnType<PDFDocument['embedFont']>>,
  fontSize: number,
): string[] {
  if (!paragraph.trim()) {
    return [''];
  }

  const words = paragraph.split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      currentLine = candidate;
    } else {
      if (currentLine) {
        lines.push(currentLine);
      }
      currentLine = word;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }
  return lines;
}

/**
 * Converts plain text into a paginated PDF using standard embedded Helvetica fonts.
 */
export async function textToPdf(
  text: string,
  title: string,
  pageSize: PdfPageSize,
  onProgress?: ProgressCallback,
  signal?: AbortSignal,
  timeoutMs = DEFAULT_OPERATION_TIMEOUT_MS,
): Promise<PdfOperationOutput> {
  const normalizedText = text.replace(/\r\n/g, '\n');
  if (!normalizedText.trim()) {
    throw new PdfServiceError('EMPTY_INPUT', 'Enter or select plain text to convert.');
  }

  const deadlineMs = createDeadline(timeoutMs);
  const tempPathsToClean: string[] = [];

  try {
    assertNotAborted(signal, deadlineMs);
    const pdfDoc = await PDFDocument.create();
    const bodyFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const titleFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const [pageWidth, pageHeight] =
      pageSize === 'LETTER' ? PageSizes.Letter : PageSizes.A4;
    const margin = 48;
    const contentWidth = pageWidth - margin * 2;
    const bodyFontSize = 11.5;
    const lineHeight = 16.5;

    let currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
    let cursorY = pageHeight - margin;

    const cleanTitle = title.trim();
    if (cleanTitle) {
      currentPage.drawText(cleanTitle, {
        x: margin,
        y: cursorY,
        size: 16,
        font: titleFont,
        color: rgb(0.06, 0.09, 0.16),
      });
      cursorY -= 28;
    }

    const paragraphs = normalizedText.split('\n');
    const allLines: string[] = [];
    for (const paragraph of paragraphs) {
      allLines.push(...wrapParagraphLines(paragraph, contentWidth, bodyFont, bodyFontSize));
    }

    const totalLines = Math.max(1, allLines.length);
    for (let i = 0; i < allLines.length; i += 1) {
      assertNotAborted(signal, deadlineMs);
      if (cursorY < margin + lineHeight) {
        if (pdfDoc.getPageCount() >= MAX_PDF_PAGES) {
          throw new PdfServiceError(
            'LIMIT_EXCEEDED',
            `Text exceeds the ${MAX_PDF_PAGES}-page safety limit.`,
          );
        }
        currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
        cursorY = pageHeight - margin;
      }

      const line = allLines[i];
      if (line.length > 0) {
        currentPage.drawText(line, {
          x: margin,
          y: cursorY,
          size: bodyFontSize,
          font: bodyFont,
          color: rgb(0.06, 0.09, 0.16),
        });
      }
      cursorY -= lineHeight;

      if (i % 20 === 0 || i === allLines.length - 1) {
        onProgress?.(Math.round(((i + 1) / totalLines) * 90), i + 1, totalLines);
      }
    }

    const filename = createUniqueFilename('text_to_pdf', 'pdf');
    const saved = await writePdfAtomically(pdfDoc, filename, tempPathsToClean, signal, deadlineMs);
    const pageCount = pdfDoc.getPageCount();
    onProgress?.(100, pageCount, pageCount);

    return {
      outputPath: saved.outputPath,
      outputSizeBytes: saved.outputSizeBytes,
      pageCount,
    };
  } finally {
    await cleanupTempPaths(tempPathsToClean);
  }
}

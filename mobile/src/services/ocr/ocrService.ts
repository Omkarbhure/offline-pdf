import TextRecognition, { TextRecognitionScript } from '@react-native-ml-kit/text-recognition';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import RNFS from 'react-native-fs';
import { OcrOutputFormat } from '../../types/models';
import { base64ToUint8Array, uint8ArrayToBase64 } from '../../utils/base64';
import {
  APP_OUTPUTS_DIR,
  TEMP_JOBS_DIR,
  cleanupTempPaths,
  createUniqueFilename,
  ensureDirExists,
  normalizeFsPath,
} from '../../utils/tempCache';
import { cancelCurrentJob, renderPdfToImages } from '../native/nativePdfBridge';
import { PdfOperationOutput, PdfServiceError, ProgressCallback } from '../pdf/pdfService';

export interface OcrResult extends PdfOperationOutput {
  extractedText: string;
  mimeType: string;
}

function toFileUri(pathOrUri: string): string {
  if (pathOrUri.startsWith('file://') || pathOrUri.startsWith('content://')) {
    return pathOrUri;
  }
  return `file://${pathOrUri}`;
}

export const MAX_OCR_PAGES = 100;
export const MAX_OCR_SEARCHABLE_INPUT_BYTES = 50 * 1024 * 1024;
export const MAX_OCR_SEARCHABLE_IMAGE_BYTES = 20 * 1024 * 1024;
export const MAX_OCR_SEARCHABLE_TOTAL_BYTES = 60 * 1024 * 1024;
export const DEFAULT_OCR_TIMEOUT_MS = 120_000;

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function assertNotAborted(signal?: AbortSignal, deadlineMs?: number): void {
  if (signal?.aborted) {
    throw new PdfServiceError('CANCELLED', 'Operation cancelled.');
  }
  if (deadlineMs !== undefined && Date.now() > deadlineMs) {
    throw new PdfServiceError(
      'TIMEOUT',
      'OCR timed out. Try scanning fewer pages at a time.',
    );
  }
}

/**
 * Runs 100% on-device OCR via bundled Google ML Kit Text Recognition on either
 * an image (JPG/PNG) or a scanned PDF (rendered page-by-page to keep RAM low),
 * exporting either a .txt file or a Searchable PDF with an invisible aligned text layer.
 */
export async function runOcrExtraction(
  inputUri: string,
  mimeType: string,
  outputFormat: OcrOutputFormat,
  onProgress?: ProgressCallback,
  signal?: AbortSignal,
  timeoutMs = DEFAULT_OCR_TIMEOUT_MS,
): Promise<OcrResult> {
  if (!inputUri) {
    throw new PdfServiceError('EMPTY_INPUT', 'Select an image or scanned PDF for OCR.');
  }

  const deadlineMs =
    Date.now() + (Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_OCR_TIMEOUT_MS);
  const tempPathsToClean: string[] = [];

  try {
    assertNotAborted(signal, deadlineMs);
    await ensureDirExists(APP_OUTPUTS_DIR);
    await ensureDirExists(TEMP_JOBS_DIR);

    const normalizedPath = normalizeFsPath(inputUri);
    if (outputFormat === 'searchable-pdf' && (await RNFS.exists(normalizedPath))) {
      const inputStat = await RNFS.stat(normalizedPath);
      const inputBytes = Number(inputStat.size) || 0;
      if (inputBytes > MAX_OCR_SEARCHABLE_INPUT_BYTES) {
        throw new PdfServiceError(
          'LIMIT_EXCEEDED',
          `File is ${formatMb(inputBytes)}, exceeding the ${formatMb(MAX_OCR_SEARCHABLE_INPUT_BYTES)} limit for Searchable PDF export. Use Plain Text (.txt) for larger documents.`,
        );
      }
    }

    let isPdf =
      mimeType.toLowerCase().includes('pdf') || inputUri.toLowerCase().endsWith('.pdf');

    if (!isPdf && (await RNFS.exists(normalizedPath))) {
      const head = await RNFS.read(normalizedPath, 5, 0, 'ascii').catch(() => '');
      if (head.startsWith('%PDF-')) {
        isPdf = true;
      }
    }

    let pageImagePaths: string[];
    if (isPdf) {
      onProgress?.(10, 0, 1);
      const rendered = await renderPdfToImages(inputUri, 'jpg', 85);
      pageImagePaths = rendered.outputPaths;
      // Rendered pages are temporary intermediates for OCR; delete after extraction
      tempPathsToClean.push(...pageImagePaths);
    } else {
      pageImagePaths = [normalizeFsPath(inputUri)];
    }

    assertNotAborted(signal, deadlineMs);
    if (pageImagePaths.length > MAX_OCR_PAGES) {
      throw new PdfServiceError(
        'LIMIT_EXCEEDED',
        `OCR is limited to ${MAX_OCR_PAGES} pages per run (received ${pageImagePaths.length}).`,
      );
    }
    const totalPages = Math.max(1, pageImagePaths.length);
    const pageTexts: string[] = [];
    const searchableDoc = outputFormat === 'searchable-pdf' ? await PDFDocument.create() : null;
    const embeddedFont = searchableDoc
      ? await searchableDoc.embedFont(StandardFonts.Helvetica)
      : null;
    let cumulativeSearchableImageBytes = 0;

    for (let i = 0; i < pageImagePaths.length; i += 1) {
      if (signal?.aborted) {
        await cancelCurrentJob().catch(() => false);
        throw new PdfServiceError('CANCELLED', 'Operation cancelled.');
      }
      assertNotAborted(signal, deadlineMs);

      const imagePath = normalizeFsPath(pageImagePaths[i]);
      const recognition = await TextRecognition.recognize(
        toFileUri(imagePath),
        TextRecognitionScript.LATIN,
      );
      pageTexts.push(recognition.text.trim());

      if (searchableDoc && embeddedFont) {
        const imgStat = await RNFS.stat(imagePath);
        const imgFileBytes = Number(imgStat.size) || 0;
        if (imgFileBytes > MAX_OCR_SEARCHABLE_IMAGE_BYTES) {
          throw new PdfServiceError(
            'LIMIT_EXCEEDED',
            `Page image is ${formatMb(imgFileBytes)}, exceeding the ${formatMb(MAX_OCR_SEARCHABLE_IMAGE_BYTES)} Searchable PDF memory limit. Export Plain Text (.txt) instead.`,
          );
        }
        cumulativeSearchableImageBytes += imgFileBytes;
        if (cumulativeSearchableImageBytes > MAX_OCR_SEARCHABLE_TOTAL_BYTES) {
          throw new PdfServiceError(
            'LIMIT_EXCEEDED',
            `Total page image size (${formatMb(cumulativeSearchableImageBytes)}) exceeds the ${formatMb(MAX_OCR_SEARCHABLE_TOTAL_BYTES)} Searchable PDF memory limit. Export Plain Text (.txt) instead.`,
          );
        }

        const imgBase64 = await RNFS.readFile(imagePath, 'base64');
        const imgBytes = base64ToUint8Array(imgBase64);
        const isPng =
          imgBytes.length >= 4 &&
          imgBytes[0] === 0x89 &&
          imgBytes[1] === 0x50 &&
          imgBytes[2] === 0x4e &&
          imgBytes[3] === 0x47;
        const isJpeg =
          imgBytes.length >= 2 && imgBytes[0] === 0xff && imgBytes[1] === 0xd8;

        if (!isPng && !isJpeg) {
          throw new PdfServiceError(
            'CORRUPTED_PDF',
            'Only PDF, JPG, and PNG files are supported for Searchable PDF. Select Plain Text (.txt) for other image formats.',
          );
        }

        const embeddedImg = isPng
          ? await searchableDoc.embedPng(imgBytes)
          : await searchableDoc.embedJpg(imgBytes);

        const pageWidth = embeddedImg.width;
        const pageHeight = embeddedImg.height;
        const page = searchableDoc.addPage([pageWidth, pageHeight]);

        page.drawImage(embeddedImg, {
          x: 0,
          y: 0,
          width: pageWidth,
          height: pageHeight,
        });

        // Overlay invisible selectable text lines aligned to ML Kit bounding boxes
        for (const block of recognition.blocks ?? []) {
          for (const line of block.lines ?? []) {
            const safeLine = line.text.replace(/[^\x20-\x7E]/g, ' ').trim();
            if (!safeLine) {
              continue;
            }
            const frame = line.frame ?? block.frame;
            const hasValidFrame =
              frame &&
              Number.isFinite(frame.left) &&
              Number.isFinite(frame.top) &&
              Number.isFinite(frame.height);
            const x = hasValidFrame ? Math.max(0, frame.left) : 24;
            const fontSize = hasValidFrame ? Math.max(8, Math.min(48, frame.height * 0.85)) : 12;
            const y = hasValidFrame
              ? Math.max(0, pageHeight - (frame.top + frame.height))
              : pageHeight - 36;

            try {
              page.drawText(safeLine, {
                x,
                y,
                size: fontSize,
                font: embeddedFont,
                color: rgb(0, 0, 0),
                opacity: 0,
              });
            } catch {
              // Skip unencodable characters without failing searchable PDF output
            }
          }
        }
      }

      const percent = 15 + Math.round(((i + 1) / totalPages) * 75);
      onProgress?.(percent, i + 1, totalPages);
    }

    assertNotAborted(signal, deadlineMs);
    const combinedText = pageTexts.filter(Boolean).join('\n\n--- Page Break ---\n\n');

    if (outputFormat === 'txt') {
      const filename = createUniqueFilename('ocr_text', 'txt');
      const finalPath = `${APP_OUTPUTS_DIR}/${filename}`;
      const textPayload = combinedText || 'No readable text detected in document.';
      await RNFS.writeFile(finalPath, textPayload, 'utf8');
      const stat = await RNFS.stat(finalPath);
      onProgress?.(100, totalPages, totalPages);

      return {
        outputPath: finalPath,
        outputSizeBytes: Number(stat.size) || textPayload.length,
        pageCount: totalPages,
        extractedText: combinedText,
        mimeType: 'text/plain',
      };
    }

    if (!searchableDoc) {
      throw new PdfServiceError('IO_ERROR', 'Failed to initialize searchable PDF document.');
    }

    const pdfBytes = await searchableDoc.save();
    assertNotAborted(signal, deadlineMs);

    const filename = createUniqueFilename('ocr_searchable', 'pdf');
    const tempPath = `${TEMP_JOBS_DIR}/${createUniqueFilename('ocr_stage', 'pdf')}`;
    const finalPath = `${APP_OUTPUTS_DIR}/${filename}`;
    tempPathsToClean.push(tempPath);

    await RNFS.writeFile(tempPath, uint8ArrayToBase64(pdfBytes), 'base64');
    await RNFS.moveFile(tempPath, finalPath);
    const stat = await RNFS.stat(finalPath);
    onProgress?.(100, totalPages, totalPages);

    return {
      outputPath: finalPath,
      outputSizeBytes: Number(stat.size) || pdfBytes.length,
      pageCount: totalPages,
      extractedText: combinedText,
      mimeType: 'application/pdf',
    };
  } finally {
    await cleanupTempPaths(tempPathsToClean);
  }
}

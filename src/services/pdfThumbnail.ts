import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  MAX_WEB_CANVAS_EDGE,
  MAX_WEB_CANVAS_PIXELS,
  clampCanvasDimensions,
} from '../utils/pdfBounds';
import { resolveCompressionParams } from './webPdfConverter';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const THUMBNAIL_TIMEOUT_MS = 20_000;

export interface PdfThumbMeta {
  thumbnailUrl: string;
  pageCount: number;
}

export interface CompressionPreviewPair {
  originalDataUrl: string;
  compressedDataUrl: string;
}

/**
 * Renders Page 1 of an uploaded PDF into a lightweight Data URL thumbnail
 * and extracts its total page count without retaining worker state.
 */
export async function generatePdfThumbnailAndMeta(file: File): Promise<PdfThumbMeta> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const canvas = document.createElement('canvas');
  const timeoutId = globalThis.setTimeout(() => {
    void loadingTask.destroy().catch(() => {});
  }, THUMBNAIL_TIMEOUT_MS);

  try {
    const pdfDoc = await loadingTask.promise;
    const page = await pdfDoc.getPage(1);
    const baseVp = page.getViewport({ scale: 1 });
    const baseScale = 120 / Math.max(1, baseVp.width);
    const rawVp = page.getViewport({ scale: baseScale });
    const clamped = clampCanvasDimensions(
      rawVp.width,
      rawVp.height,
      MAX_WEB_CANVAS_EDGE,
      MAX_WEB_CANVAS_PIXELS,
    );
    const viewport =
      clamped.scaleMultiplier < 1
        ? page.getViewport({ scale: baseScale * clamped.scaleMultiplier })
        : rawVp;

    canvas.width = clamped.width;
    canvas.height = clamped.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { thumbnailUrl: '', pageCount: pdfDoc.numPages };
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, canvas, viewport }).promise;
    const thumbnailUrl = canvas.toDataURL('image/jpeg', 0.82);
    page.cleanup();
    await pdfDoc.cleanup().catch(() => {});

    return {
      thumbnailUrl,
      pageCount: pdfDoc.numPages,
    };
  } finally {
    globalThis.clearTimeout(timeoutId);
    canvas.width = 0;
    canvas.height = 0;
    await loadingTask.destroy().catch(() => {});
  }
}

/**
 * Renders Page 1 at original sharpness vs the user's selected compression target
 * so users can inspect visual legibility before downloading.
 */
export async function renderCompressionPreviewPair(
  file: File,
  targetReductionPercent: number,
): Promise<CompressionPreviewPair> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const origCanvas = document.createElement('canvas');
  const compCanvas = document.createElement('canvas');
  const timeoutId = globalThis.setTimeout(() => {
    void loadingTask.destroy().catch(() => {});
  }, THUMBNAIL_TIMEOUT_MS);

  try {
    const pdfDoc = await loadingTask.promise;
    const page = await pdfDoc.getPage(1);
    const baseVp = page.getViewport({ scale: 1 });

    // Original preview
    const origBaseScale = Math.min(1.5, 680 / Math.max(1, baseVp.width));
    const origRawVp = page.getViewport({ scale: origBaseScale });
    const origClamped = clampCanvasDimensions(
      origRawVp.width,
      origRawVp.height,
      MAX_WEB_CANVAS_EDGE,
      MAX_WEB_CANVAS_PIXELS,
    );
    const origVp =
      origClamped.scaleMultiplier < 1
        ? page.getViewport({ scale: origBaseScale * origClamped.scaleMultiplier })
        : origRawVp;
    origCanvas.width = origClamped.width;
    origCanvas.height = origClamped.height;
    const origCtx = origCanvas.getContext('2d');
    if (!origCtx) {
      throw new Error('Canvas unavailable');
    }
    origCtx.fillStyle = '#FFFFFF';
    origCtx.fillRect(0, 0, origCanvas.width, origCanvas.height);
    await page.render({ canvasContext: origCtx, canvas: origCanvas, viewport: origVp }).promise;
    const originalDataUrl = origCanvas.toDataURL('image/jpeg', 0.94);

    // Compressed preview matching active compression settings
    const { renderScale, jpegQuality } = resolveCompressionParams(targetReductionPercent);
    const compScale = Math.min(renderScale, origBaseScale);
    const compRawVp = page.getViewport({ scale: compScale });
    const compClamped = clampCanvasDimensions(
      compRawVp.width,
      compRawVp.height,
      MAX_WEB_CANVAS_EDGE,
      MAX_WEB_CANVAS_PIXELS,
    );
    const compVp =
      compClamped.scaleMultiplier < 1
        ? page.getViewport({ scale: compScale * compClamped.scaleMultiplier })
        : compRawVp;
    compCanvas.width = compClamped.width;
    compCanvas.height = compClamped.height;
    const compCtx = compCanvas.getContext('2d');
    if (!compCtx) {
      throw new Error('Canvas unavailable');
    }
    compCtx.fillStyle = '#FFFFFF';
    compCtx.fillRect(0, 0, compCanvas.width, compCanvas.height);
    await page.render({ canvasContext: compCtx, canvas: compCanvas, viewport: compVp }).promise;
    const compressedDataUrl = compCanvas.toDataURL('image/jpeg', jpegQuality);

    page.cleanup();
    await pdfDoc.cleanup().catch(() => {});

    return { originalDataUrl, compressedDataUrl };
  } finally {
    globalThis.clearTimeout(timeoutId);
    origCanvas.width = 0;
    origCanvas.height = 0;
    compCanvas.width = 0;
    compCanvas.height = 0;
    await loadingTask.destroy().catch(() => {});
  }
}

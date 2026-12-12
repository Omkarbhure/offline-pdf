import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { resolveCompressionParams } from './webPdfConverter';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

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

  try {
    const pdfDoc = await loadingTask.promise;
    const page = await pdfDoc.getPage(1);
    const baseVp = page.getViewport({ scale: 1 });
    const scale = 120 / Math.max(1, baseVp.width);
    const viewport = page.getViewport({ scale });

    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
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

  try {
    const pdfDoc = await loadingTask.promise;
    const page = await pdfDoc.getPage(1);
    const baseVp = page.getViewport({ scale: 1 });

    // Original preview
    const origScale = Math.min(1.5, 680 / Math.max(1, baseVp.width));
    const origVp = page.getViewport({ scale: origScale });
    origCanvas.width = Math.max(1, Math.round(origVp.width));
    origCanvas.height = Math.max(1, Math.round(origVp.height));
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
    const compVp = page.getViewport({ scale: Math.min(renderScale, origScale) });
    compCanvas.width = Math.max(1, Math.round(compVp.width));
    compCanvas.height = Math.max(1, Math.round(compVp.height));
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
    origCanvas.width = 0;
    origCanvas.height = 0;
    compCanvas.width = 0;
    compCanvas.height = 0;
    await loadingTask.destroy().catch(() => {});
  }
}

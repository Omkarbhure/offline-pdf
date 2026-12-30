import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import * as XLSX from 'xlsx';
import { OUTPUT_FORMATS } from '../constants/formats';
import {
  CompressionSettings,
  ConvertedOutput,
  OutputFormatId,
  SelectedFileInfo,
} from '../types/converter';
import {
  DEFAULT_WEB_CONVERSION_TIMEOUT_MS,
  MAX_WEB_CANVAS_EDGE,
  MAX_WEB_CANVAS_PIXELS,
  MAX_WEB_IMAGE_INPUTS,
  MAX_WEB_IMAGE_PIXELS,
  MAX_WEB_PDF_PAGES,
  MAX_WEB_STACKED_CANVAS_PIXELS,
  assertJobNotAborted,
  assertPageCountWithinLimit,
  clampCanvasDimensions,
  createOperationDeadline,
} from '../utils/pdfBounds';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function mapPdfJsError(error: unknown): Error {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  if (message.includes('password') || message.includes('encrypted')) {
    return new Error('This PDF is password protected.');
  }
  return new Error('Unable to read this PDF file. Please verify it is not corrupted.');
}

/**
 * Extracts text items grouped into reading-order lines and cell columns per PDF page.
 */
function groupTextItemsIntoRows(rawItems: unknown[]): string[][] {
  const positioned: PositionedTextItem[] = [];

  for (const item of rawItems) {
    if (
      typeof item === 'object' &&
      item !== null &&
      'str' in item &&
      'transform' in item &&
      Array.isArray((item as { transform: unknown }).transform)
    ) {
      const str = String((item as { str: unknown }).str ?? '');
      const transform = (item as { transform: number[] }).transform;
      if (str.trim().length > 0 && transform.length >= 6) {
        positioned.push({
          str,
          x: Number(transform[4]) || 0,
          y: Number(transform[5]) || 0,
        });
      }
    }
  }

  if (positioned.length === 0) {
    return [];
  }

  // Sort top-to-bottom (higher Y first in PDF coordinates), then left-to-right
  positioned.sort((a, b) => {
    if (Math.abs(a.y - b.y) > 3.5) {
      return b.y - a.y;
    }
    return a.x - b.x;
  });

  const rows: PositionedTextItem[][] = [];
  for (const item of positioned) {
    const currentRow = rows[rows.length - 1];
    if (!currentRow || Math.abs(currentRow[0].y - item.y) > 3.5) {
      rows.push([item]);
    } else {
      currentRow.push(item);
    }
  }

  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    const cells: string[] = [];
    let activeCell = '';
    let prevX: number | null = null;

    for (const token of row) {
      if (prevX !== null && token.x - prevX > 48) {
        cells.push(activeCell.trim());
        activeCell = token.str;
      } else {
        activeCell = activeCell ? `${activeCell} ${token.str}` : token.str;
      }
      prevX = token.x + token.str.length * 4;
    }
    if (activeCell.trim()) {
      cells.push(activeCell.trim());
    }
    return cells;
  });
}

async function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0) {
          resolve(blob);
        } else {
          reject(new Error('Failed to encode PDF page as JPEG image.'));
        }
      },
      'image/jpeg',
      quality,
    );
  });
}

async function convertPdfToJpgBlob(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
  deadlineMs?: number,
): Promise<{ blob: Blob; note?: string }> {
  const totalPages = pdfDoc.numPages;
  const maxCanvasHeight = 14000;
  const pageGap = 16;

  // Inspect page 1 to compute safe target width & scale within browser canvas bounds
  const firstPage = await pdfDoc.getPage(1);
  const firstBaseViewport = firstPage.getViewport({ scale: 1 });
  const targetWidth = Math.min(1240, Math.max(820, Math.round(firstBaseViewport.width * 1.5)));
  const baseScale = targetWidth / Math.max(1, firstBaseViewport.width);

  // Measure scaled page heights and limit pages if needed so browser canvas never exceeds limit
  const pageRenderPlans: { pageNum: number; width: number; height: number; scale: number }[] = [];
  let totalHeight = 0;
  let runningMaxWidth = 1;

  for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
    assertJobNotAborted(signal, deadlineMs);
    const page = pageNum === 1 ? firstPage : await pdfDoc.getPage(pageNum);
    const rawVp = page.getViewport({ scale: baseScale });
    const clamped = clampCanvasDimensions(
      rawVp.width,
      rawVp.height,
      MAX_WEB_CANVAS_EDGE,
      MAX_WEB_CANVAS_PIXELS,
    );
    const effectiveScale = baseScale * clamped.scaleMultiplier;
    const w = clamped.width;
    const h = clamped.height;
    const nextMaxWidth = Math.max(runningMaxWidth, w);
    const projectedHeight = totalHeight + h + (pageRenderPlans.length > 0 ? pageGap : 0);

    if (
      (projectedHeight > maxCanvasHeight ||
        nextMaxWidth * projectedHeight > MAX_WEB_STACKED_CANVAS_PIXELS) &&
      pageRenderPlans.length > 0
    ) {
      break;
    }
    runningMaxWidth = nextMaxWidth;
    totalHeight = projectedHeight;
    pageRenderPlans.push({ pageNum, width: w, height: h, scale: effectiveScale });
  }

  const outputSize = clampCanvasDimensions(
    runningMaxWidth,
    Math.max(1, totalHeight),
    MAX_WEB_CANVAS_EDGE * 4,
    MAX_WEB_STACKED_CANVAS_PIXELS,
  );
  const maxWidth = outputSize.width;
  const outputCanvas = document.createElement('canvas');
  outputCanvas.width = outputSize.width;
  outputCanvas.height = outputSize.height;

  const ctx = outputCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser 2D canvas context is unavailable.');
  }

  // Paint solid background so JPEG has no transparent/black regions
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(0, 0, outputCanvas.width, outputCanvas.height);

  const scratchCanvas = document.createElement('canvas');
  const scratchCtx = scratchCanvas.getContext('2d');
  if (!scratchCtx) {
    throw new Error('Browser 2D canvas context is unavailable.');
  }

  let offsetY = 0;
  try {
    for (let i = 0; i < pageRenderPlans.length; i += 1) {
      assertJobNotAborted(signal, deadlineMs);
      const plan = pageRenderPlans[i];
      const page = await pdfDoc.getPage(plan.pageNum);
      const viewport = page.getViewport({ scale: plan.scale });

      scratchCanvas.width = plan.width;
      scratchCanvas.height = plan.height;
      scratchCtx.fillStyle = '#FFFFFF';
      scratchCtx.fillRect(0, 0, plan.width, plan.height);

      await page.render({
        canvasContext: scratchCtx,
        canvas: scratchCanvas,
        viewport,
      }).promise;

      const drawW = Math.round(plan.width * outputSize.scaleMultiplier);
      const drawH = Math.round(plan.height * outputSize.scaleMultiplier);
      const offsetX = Math.floor((maxWidth - drawW) / 2);
      ctx.drawImage(scratchCanvas, offsetX, offsetY, drawW, drawH);
      offsetY += drawH + Math.round(pageGap * outputSize.scaleMultiplier);
      page.cleanup();

      onProgress(15 + Math.round(((i + 1) / pageRenderPlans.length) * 75));
    }

    onProgress(94);
    const blob = await canvasToJpegBlob(outputCanvas, 0.92);
    const note =
      pageRenderPlans.length < totalPages
        ? `Rendered first ${pageRenderPlans.length} of ${totalPages} pages to stay within browser canvas limits.`
        : undefined;
    return { blob, note };
  } finally {
    scratchCanvas.width = 0;
    scratchCanvas.height = 0;
    outputCanvas.width = 0;
    outputCanvas.height = 0;
  }
}

async function convertPdfToDocxBlob(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
  deadlineMs?: number,
): Promise<{ blob: Blob; note?: string }> {
  const totalPages = pdfDoc.numPages;
  const paragraphNodes: string[] = [];
  let pagesWithText = 0;

  for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
    assertJobNotAborted(signal, deadlineMs);
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    const rows = groupTextItemsIntoRows(textContent.items);

    if (rows.length === 0) {
      paragraphNodes.push(
        `<w:p><w:r><w:t xml:space="preserve">[Page ${pageNum}: No selectable text found]</w:t></w:r></w:p>`,
      );
    } else {
      pagesWithText += 1;
      for (const cells of rows) {
        const lineText = cells.join('   ').trim();
        if (lineText) {
          paragraphNodes.push(
            `<w:p><w:r><w:t xml:space="preserve">${escapeXml(lineText)}</w:t></w:r></w:p>`,
          );
        }
      }
    }

    if (pageNum < totalPages) {
      paragraphNodes.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    }

    page.cleanup();
    onProgress(15 + Math.round((pageNum / totalPages) * 75));
  }

  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  );

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphNodes.join('\n    ')}
    <w:sectPr/>
  </w:body>
</w:document>`,
  );

  onProgress(95);
  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  const note =
    pagesWithText === 0
      ? 'Scanned/image-only PDF detected — no selectable text layer was found.'
      : undefined;
  return { blob, note };
}

async function convertPdfToXlsxBlob(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
  deadlineMs?: number,
): Promise<{ blob: Blob; note?: string }> {
  const totalPages = pdfDoc.numPages;
  const workbook = XLSX.utils.book_new();
  let pagesWithText = 0;

  for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
    assertJobNotAborted(signal, deadlineMs);
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    const rows = groupTextItemsIntoRows(textContent.items);
    if (rows.length > 0) {
      pagesWithText += 1;
    }
    const sheetRows =
      rows.length > 0 ? rows : [[`Page ${pageNum}: No tabular text detected`]];

    const worksheet = XLSX.utils.aoa_to_sheet(sheetRows);
    XLSX.utils.book_append_sheet(workbook, worksheet, `Page ${pageNum}`);
    page.cleanup();
    onProgress(15 + Math.round((pageNum / totalPages) * 75));
  }

  onProgress(95);
  const xlsxBytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const blob = new Blob([xlsxBytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const note =
    pagesWithText === 0
      ? 'Scanned/image-only PDF detected — no selectable table text was found.'
      : undefined;
  return { blob, note };
}

async function renderCompressedPdfPass(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  renderScale: number,
  jpegQuality: number,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
  deadlineMs?: number,
): Promise<Uint8Array> {
  const totalPages = pdfDoc.numPages;
  const outDoc = await PDFDocument.create();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    throw new Error('Browser 2D canvas context is unavailable.');
  }

  try {
    for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
      assertJobNotAborted(signal, deadlineMs);
      const page = await pdfDoc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const rawViewport = page.getViewport({ scale: renderScale });
      const clamped = clampCanvasDimensions(
        rawViewport.width,
        rawViewport.height,
        MAX_WEB_CANVAS_EDGE,
        MAX_WEB_CANVAS_PIXELS,
      );
      const renderViewport =
        clamped.scaleMultiplier < 1
          ? page.getViewport({ scale: renderScale * clamped.scaleMultiplier })
          : rawViewport;

      canvas.width = clamped.width;
      canvas.height = clamped.height;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: ctx,
        canvas,
        viewport: renderViewport,
      }).promise;

      const jpegBlob = await canvasToJpegBlob(canvas, jpegQuality);
      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
      const embedded = await outDoc.embedJpg(jpegBytes);

      const outPage = outDoc.addPage([baseViewport.width, baseViewport.height]);
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: baseViewport.width,
        height: baseViewport.height,
      });

      page.cleanup();
      onProgress(pageNum / totalPages);
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }

  return outDoc.save({ useObjectStreams: true });
}

export function resolveCompressionParams(targetReductionPercent: number): {
  renderScale: number;
  jpegQuality: number;
} {
  // Normalize 15%..85% reduction into t = 0..1
  const t = Math.max(0, Math.min(1, (targetReductionPercent - 15) / 70));
  const renderScale = Number((1.45 - t * 0.72).toFixed(2)); // 1.45 -> 0.73
  const jpegQuality = Number((0.84 - t * 0.56).toFixed(2)); // 0.84 -> 0.28
  return { renderScale, jpegQuality };
}

async function compressPdfBlob(
  rawBytes: Uint8Array,
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  compressionSettings: CompressionSettings,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
  deadlineMs?: number,
): Promise<Blob> {
  const reduction = compressionSettings.targetReductionPercent;
  const targetMaxBytes = Math.max(
    10 * 1024,
    Math.round(rawBytes.length * (1 - reduction / 100)),
  );
  const { renderScale, jpegQuality } = resolveCompressionParams(reduction);

  const pass1Bytes = await renderCompressedPdfPass(
    pdfDoc,
    renderScale,
    jpegQuality,
    (fraction) => onProgress(15 + Math.round(fraction * 55)),
    signal,
    deadlineMs,
  );

  let bestBytes = pass1Bytes;

  // If Pass 1 is still above the user's target size, run an adaptive tighter pass
  if (pass1Bytes.length > targetMaxBytes) {
    assertJobNotAborted(signal, deadlineMs);
    const tighterScale = Math.max(0.58, Number((renderScale * 0.78).toFixed(2)));
    const tighterQuality = Math.max(0.20, Number((jpegQuality * 0.65).toFixed(2)));
    const pass2Bytes = await renderCompressedPdfPass(
      pdfDoc,
      tighterScale,
      tighterQuality,
      (fraction) => onProgress(70 + Math.round(fraction * 22)),
      signal,
      deadlineMs,
    );
    if (pass2Bytes.length < bestBytes.length) {
      bestBytes = pass2Bytes;
    }
  }

  onProgress(95);

  // Also check lossless object-stream re-save; never return a larger file than input
  let losslessBytes: Uint8Array | null = null;
  try {
    const cleanDoc = await PDFDocument.load(rawBytes, { ignoreEncryption: false });
    losslessBytes = await cleanDoc.save({ useObjectStreams: true });
  } catch {
    losslessBytes = null;
  }

  let finalBytes: Uint8Array = bestBytes;
  if (losslessBytes && losslessBytes.length < finalBytes.length && reduction <= 30) {
    finalBytes = losslessBytes;
  }
  if (finalBytes.length >= rawBytes.length) {
    finalBytes =
      losslessBytes && losslessBytes.length < rawBytes.length ? losslessBytes : rawBytes;
  }

  return new Blob([new Uint8Array(finalBytes)], { type: 'application/pdf' });
}

async function mergePdfsBlob(
  sources: SelectedFileInfo[],
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
  deadlineMs?: number,
): Promise<{ blob: Blob; note?: string }> {
  if (sources.length < 2) {
    throw new Error('Add at least 2 PDF files to merge them.');
  }

  const mergedDoc = await PDFDocument.create();
  let cumulativePages = 0;
  for (let i = 0; i < sources.length; i += 1) {
    assertJobNotAborted(signal, deadlineMs);
    const rawBytes = new Uint8Array(await sources[i].file.arrayBuffer());
    let srcDoc: PDFDocument;
    try {
      srcDoc = await PDFDocument.load(rawBytes, { ignoreEncryption: false });
    } catch (err) {
      throw mapPdfJsError(err);
    }

    const pageCount = srcDoc.getPageCount();
    cumulativePages += pageCount;
    assertPageCountWithinLimit(cumulativePages, MAX_WEB_PDF_PAGES);

    const indices = srcDoc.getPageIndices();
    const copied = await mergedDoc.copyPages(srcDoc, indices);
    for (const page of copied) {
      mergedDoc.addPage(page);
    }
    onProgress(15 + Math.round(((i + 1) / sources.length) * 75));
  }

  assertJobNotAborted(signal, deadlineMs);
  onProgress(95);
  const outBytes = await mergedDoc.save({ useObjectStreams: true });
  return { blob: new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }) };
}

async function convertImagesToPdfBlob(
  sources: SelectedFileInfo[],
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
  deadlineMs?: number,
): Promise<{ blob: Blob; note?: string }> {
  if (sources.length === 0) {
    throw new Error('Select at least one JPG or PNG image.');
  }
  if (sources.length > MAX_WEB_IMAGE_INPUTS) {
    throw new Error(
      `Too many images selected (${sources.length}). Maximum allowed is ${MAX_WEB_IMAGE_INPUTS}.`,
    );
  }

  const outDoc = await PDFDocument.create();
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 24;

  for (let i = 0; i < sources.length; i += 1) {
    assertJobNotAborted(signal, deadlineMs);
    const bytes = new Uint8Array(await sources[i].file.arrayBuffer());
    const isPng =
      bytes.length >= 4 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47;

    let img: Awaited<ReturnType<PDFDocument['embedPng']>>;
    try {
      img = isPng ? await outDoc.embedPng(bytes) : await outDoc.embedJpg(bytes);
    } catch {
      throw new Error(`Unable to read image "${sources[i].name}". Please verify it is not corrupted.`);
    }

    if (img.width <= 0 || img.height <= 0 || img.width * img.height > MAX_WEB_IMAGE_PIXELS) {
      throw new Error(
        `Image "${sources[i].name}" exceeds safe resolution limits (${MAX_WEB_IMAGE_PIXELS.toLocaleString()} px max).`,
      );
    }
    const page = outDoc.addPage([pageWidth, pageHeight]);

    const maxW = pageWidth - margin * 2;
    const maxH = pageHeight - margin * 2;
    const scale = Math.min(maxW / img.width, maxH / img.height, 1);
    const drawW = img.width * scale;
    const drawH = img.height * scale;

    page.drawImage(img, {
      x: (pageWidth - drawW) / 2,
      y: (pageHeight - drawH) / 2,
      width: drawW,
      height: drawH,
    });

    onProgress(15 + Math.round(((i + 1) / sources.length) * 75));
  }

  onProgress(95);
  const outBytes = await outDoc.save({ useObjectStreams: true });
  return { blob: new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }) };
}

/**
 * Performs real local browser-side conversion of one or more uploaded files into
 * a valid JPG image, DOCX document, XLSX spreadsheet, compressed PDF, merged PDF,
 * or Images-to-PDF bundle.
 */
export async function convertPdfLocally(
  sources: SelectedFileInfo[],
  formatId: OutputFormatId,
  onProgress: (percent: number) => void,
  compressionSettings: CompressionSettings = { preset: 'balanced', targetReductionPercent: 50 },
  signal?: AbortSignal,
  timeoutMs = DEFAULT_WEB_CONVERSION_TIMEOUT_MS,
): Promise<ConvertedOutput> {
  if (sources.length === 0) {
    throw new Error('Please select a file first.');
  }

  const deadlineMs = createOperationDeadline(timeoutMs);
  assertJobNotAborted(signal, deadlineMs);

  const primary = sources[0];
  const format = OUTPUT_FORMATS.find((item) => item.id === formatId) ?? OUTPUT_FORMATS[0];
  const baseName = primary.name.replace(/\.(pdf|jpg|jpeg|png)$/i, '') || 'document';
  const suffix =
    formatId === 'compress'
      ? '-compressed'
      : formatId === 'merge'
        ? '-merged'
        : formatId === 'images-to-pdf'
          ? '-images'
          : '';
  const filename = `${baseName}${suffix}.${format.extension}`;
  const totalSourceBytes = sources.reduce((sum, item) => sum + item.sizeBytes, 0);

  onProgress(8);

  if (formatId === 'merge') {
    const result = await mergePdfsBlob(sources, onProgress, signal, deadlineMs);
    onProgress(100);
    return {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      filename,
      formatId,
      sourceName: `${sources.length} PDFs`,
      sourceSizeBytes: totalSourceBytes,
      mimeType: format.mimeType,
      sizeBytes: result.blob.size,
      downloadUrl: URL.createObjectURL(result.blob),
      blob: result.blob,
      note: result.note,
      createdAt: Date.now(),
    };
  }

  if (formatId === 'images-to-pdf') {
    const result = await convertImagesToPdfBlob(sources, onProgress, signal, deadlineMs);
    onProgress(100);
    return {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      filename,
      formatId,
      sourceName: `${sources.length} image${sources.length > 1 ? 's' : ''}`,
      sourceSizeBytes: totalSourceBytes,
      mimeType: format.mimeType,
      sizeBytes: result.blob.size,
      downloadUrl: URL.createObjectURL(result.blob),
      blob: result.blob,
      note: result.note,
      createdAt: Date.now(),
    };
  }

  const rawBuffer = await primary.file.arrayBuffer();
  assertJobNotAborted(signal, deadlineMs);
  const rawBytes = new Uint8Array(rawBuffer);

  const loadingTask = pdfjsLib.getDocument({ data: rawBytes.slice() });
  const destroyOnAbort = () => {
    void loadingTask.destroy().catch(() => {});
  };
  signal?.addEventListener('abort', destroyOnAbort, { once: true });
  const timeoutHandle = globalThis.setTimeout(
    destroyOnAbort,
    Math.max(1, deadlineMs - Date.now()),
  );

  let pdfDoc: pdfjsLib.PDFDocumentProxy;
  try {
    pdfDoc = await loadingTask.promise;
    assertPageCountWithinLimit(pdfDoc.numPages, MAX_WEB_PDF_PAGES);
  } catch (error) {
    globalThis.clearTimeout(timeoutHandle);
    signal?.removeEventListener('abort', destroyOnAbort);
    await loadingTask.destroy().catch(() => {});
    assertJobNotAborted(signal, deadlineMs);
    if (error instanceof Error && error.message.includes('browser limit')) {
      throw error;
    }
    throw mapPdfJsError(error);
  }

  onProgress(15);
  try {
    let result: { blob: Blob; note?: string };
    switch (formatId) {
      case 'jpg':
        result = await convertPdfToJpgBlob(pdfDoc, onProgress, signal, deadlineMs);
        break;
      case 'docx':
        result = await convertPdfToDocxBlob(pdfDoc, onProgress, signal, deadlineMs);
        break;
      case 'xlsx':
        result = await convertPdfToXlsxBlob(pdfDoc, onProgress, signal, deadlineMs);
        break;
      case 'compress': {
        const blob = await compressPdfBlob(
          rawBytes,
          pdfDoc,
          compressionSettings,
          onProgress,
          signal,
          deadlineMs,
        );
        const note =
          blob.size >= rawBytes.length
            ? 'This PDF is already compact; original structure preserved.'
            : undefined;
        result = { blob, note };
        break;
      }
    }

    assertJobNotAborted(signal, deadlineMs);
    onProgress(100);
    const downloadUrl = URL.createObjectURL(result.blob);

    return {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      filename,
      formatId,
      sourceName: primary.name,
      sourceSizeBytes: primary.sizeBytes,
      mimeType: format.mimeType,
      sizeBytes: result.blob.size,
      downloadUrl,
      blob: result.blob,
      note: result.note,
      createdAt: Date.now(),
    };
  } finally {
    globalThis.clearTimeout(timeoutHandle);
    signal?.removeEventListener('abort', destroyOnAbort);
    await pdfDoc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }
}

export const MAX_WEB_PDF_PAGES = 200;
export const MAX_WEB_IMAGE_INPUTS = 100;
export const MAX_WEB_CANVAS_EDGE = 4096;
export const MAX_WEB_CANVAS_PIXELS = 4_000_000;
export const MAX_WEB_STACKED_CANVAS_PIXELS = 16_000_000;
export const MAX_WEB_IMAGE_PIXELS = 40_000_000;
export const DEFAULT_WEB_CONVERSION_TIMEOUT_MS = 90_000;

export function createOperationDeadline(timeoutMs = DEFAULT_WEB_CONVERSION_TIMEOUT_MS): number {
  const safeTimeout =
    Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_WEB_CONVERSION_TIMEOUT_MS;
  return Date.now() + safeTimeout;
}

export function assertJobNotAborted(signal?: AbortSignal, deadlineMs?: number): void {
  if (signal?.aborted) {
    throw new Error('Conversion cancelled.');
  }
  if (deadlineMs !== undefined && Date.now() > deadlineMs) {
    throw new Error('Conversion timed out. Try a smaller file or lower page count.');
  }
}

export function assertPageCountWithinLimit(
  pageCount: number,
  maxPages = MAX_WEB_PDF_PAGES,
): void {
  if (!Number.isFinite(pageCount) || pageCount <= 0) {
    throw new Error('Unable to read this PDF file. Please verify it is not corrupted.');
  }
  if (pageCount > maxPages) {
    throw new Error(
      `This PDF has ${pageCount} pages, exceeding the ${maxPages}-page browser limit.`,
    );
  }
}

/**
 * Clamps positive width/height dimensions so neither axis exceeds maxEdge
 * nor total pixel area exceeds maxPixels, preventing browser canvas OOM crashes.
 */
export function clampCanvasDimensions(
  width: number,
  height: number,
  maxEdge = MAX_WEB_CANVAS_EDGE,
  maxPixels = MAX_WEB_CANVAS_PIXELS,
): { width: number; height: number; scaleMultiplier: number } {
  const safeW = Number.isFinite(width) && width > 0 ? width : 1;
  const safeH = Number.isFinite(height) && height > 0 ? height : 1;

  let multiplier = 1;
  const edgeMax = Math.max(safeW, safeH);
  if (edgeMax > maxEdge) {
    multiplier *= maxEdge / edgeMax;
  }

  let scaledW = Math.max(1, Math.round(safeW * multiplier));
  let scaledH = Math.max(1, Math.round(safeH * multiplier));
  const area = scaledW * scaledH;
  if (area > maxPixels) {
    const pixelFactor = Math.sqrt(maxPixels / area);
    multiplier *= pixelFactor;
    scaledW = Math.max(1, Math.floor(scaledW * pixelFactor));
    scaledH = Math.max(1, Math.floor(scaledH * pixelFactor));
  }

  return { width: scaledW, height: scaledH, scaleMultiplier: multiplier };
}

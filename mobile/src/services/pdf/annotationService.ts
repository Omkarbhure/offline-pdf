import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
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
import { PdfOperationOutput, PdfServiceError, ProgressCallback } from './pdfService';

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface PdfPoint {
  x: number;
  y: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface PdfPageSize {
  width: number;
  height: number;
}

export interface ScreenRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StrokeAnnotation {
  id: string;
  kind: 'draw' | 'highlight';
  pageIndex: number;
  colorHex: string;
  strokeWidth: number;
  points: ScreenPoint[];
}

export interface TextAnnotation {
  id: string;
  kind: 'text';
  pageIndex: number;
  position: ScreenPoint;
  text: string;
  fontSize: number;
  colorHex: string;
}

export interface SignatureStroke {
  colorHex: string;
  strokeWidth: number;
  points: ScreenPoint[];
}

export interface SavedSignature {
  id: string;
  label: string;
  createdAt: number;
  canvasWidth: number;
  canvasHeight: number;
  strokes: SignatureStroke[];
}

export interface SignatureAnnotation {
  id: string;
  kind: 'signature';
  pageIndex: number;
  bounds: ScreenRect;
  signature: SavedSignature;
}

export type PdfAnnotation = StrokeAnnotation | TextAnnotation | SignatureAnnotation;

const SIGNATURE_VAULT_DIR = `${RNFS.DocumentDirectoryPath}/vault`;
const SIGNATURE_VAULT_FILE = `${SIGNATURE_VAULT_DIR}/signatures.enc`;
const LOCAL_ENVELOPE_KEY = 'LocalPDF-DeviceOnly-Key-v2';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Maps a touch coordinate (top-left origin in React Native viewport space)
 * into pdf-lib page coordinate space (bottom-left origin, clamped to page bounds).
 */
export function mapScreenPointToPdfPoint(
  screenPoint: ScreenPoint,
  viewport: ViewportSize,
  pageSize: PdfPageSize,
): PdfPoint {
  const safeW = Math.max(1, viewport.width);
  const safeH = Math.max(1, viewport.height);

  const normalizedX = clamp(screenPoint.x / safeW, 0, 1);
  const normalizedY = clamp(screenPoint.y / safeH, 0, 1);

  return {
    x: normalizedX * pageSize.width,
    y: (1 - normalizedY) * pageSize.height,
  };
}

/**
 * Maps a screen-space rectangle (top-left origin) to a pdf-lib rectangle
 * (bottom-left origin of the rectangle itself).
 */
export function mapScreenRectToPdfRect(
  rect: ScreenRect,
  viewport: ViewportSize,
  pageSize: PdfPageSize,
): PdfRect {
  const safeW = Math.max(1, viewport.width);
  const safeH = Math.max(1, viewport.height);

  const topLeft = mapScreenPointToPdfPoint({ x: rect.x, y: rect.y }, viewport, pageSize);
  const pdfWidth = clamp((rect.width / safeW) * pageSize.width, 1, pageSize.width);
  const pdfHeight = clamp((rect.height / safeH) * pageSize.height, 1, pageSize.height);

  return {
    x: clamp(topLeft.x, 0, Math.max(0, pageSize.width - pdfWidth)),
    y: clamp(topLeft.y - pdfHeight, 0, Math.max(0, pageSize.height - pdfHeight)),
    width: pdfWidth,
    height: pdfHeight,
  };
}

export function mapStrokePointsToPdfPath(
  points: ScreenPoint[],
  viewport: ViewportSize,
  pageSize: PdfPageSize,
): PdfPoint[] {
  return points.map((pt) => mapScreenPointToPdfPoint(pt, viewport, pageSize));
}

function hexToPdfRgb(hex: string) {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) {
    return rgb(0.06, 0.09, 0.16);
  }
  const r = parseInt(cleaned.slice(0, 2), 16) / 255;
  const g = parseInt(cleaned.slice(2, 4), 16) / 255;
  const b = parseInt(cleaned.slice(4, 6), 16) / 255;
  return rgb(
    Number.isFinite(r) ? r : 0,
    Number.isFinite(g) ? g : 0,
    Number.isFinite(b) ? b : 0,
  );
}

/**
 * Flattens draw strokes, highlights, text notes, and vector signatures directly
 * onto the target PDF pages using pdf-lib.
 */
export async function applyAnnotationsToPdf(
  pdfUri: string,
  annotations: PdfAnnotation[],
  viewport: ViewportSize,
  onProgress?: ProgressCallback,
  signal?: AbortSignal,
): Promise<PdfOperationOutput> {
  if (!pdfUri) {
    throw new PdfServiceError('EMPTY_INPUT', 'Select a PDF file to annotate.');
  }

  const tempPathsToClean: string[] = [];

  try {
    if (signal?.aborted) {
      throw new PdfServiceError('CANCELLED', 'Operation cancelled.');
    }

    const base64Data = await RNFS.readFile(normalizeFsPath(pdfUri), 'base64');
    const bytes = base64ToUint8Array(base64Data);

    let pdfDoc: PDFDocument;
    try {
      pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: false });
    } catch (error) {
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      if (msg.includes('encrypt') || msg.includes('password')) {
        throw new PdfServiceError('PASSWORD_PROTECTED', 'This PDF is password protected.');
      }
      throw new PdfServiceError('CORRUPTED_PDF', 'Corrupted PDF file.');
    }

    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const pages = pdfDoc.getPages();
    const totalAnnotations = Math.max(1, annotations.length);

    for (let i = 0; i < annotations.length; i += 1) {
      if (signal?.aborted) {
        throw new PdfServiceError('CANCELLED', 'Operation cancelled.');
      }

      const item = annotations[i];
      const page = pages[item.pageIndex];
      if (!page) {
        continue;
      }

      const { width, height } = page.getSize();
      const pageSize: PdfPageSize = { width, height };
      const scaleFactor = width / Math.max(1, viewport.width);

      if (item.kind === 'draw' || item.kind === 'highlight') {
        const pdfPoints = mapStrokePointsToPdfPath(item.points, viewport, pageSize);
        const color = hexToPdfRgb(item.colorHex);
        const opacity = item.kind === 'highlight' ? 0.32 : 1;
        const thickness = Math.max(1, item.strokeWidth * scaleFactor);

        for (let p = 1; p < pdfPoints.length; p += 1) {
          page.drawLine({
            start: pdfPoints[p - 1],
            end: pdfPoints[p],
            thickness,
            color,
            opacity,
          });
        }
      } else if (item.kind === 'text') {
        const pdfPos = mapScreenPointToPdfPoint(item.position, viewport, pageSize);
        const pdfFontSize = Math.max(8, item.fontSize * scaleFactor);
        page.drawText(item.text, {
          x: clamp(pdfPos.x, 8, Math.max(8, width - 24)),
          y: clamp(pdfPos.y - pdfFontSize, 8, Math.max(8, height - pdfFontSize)),
          size: pdfFontSize,
          font,
          color: hexToPdfRgb(item.colorHex),
        });
      } else if (item.kind === 'signature') {
        const targetRect = mapScreenRectToPdfRect(item.bounds, viewport, pageSize);
        const sigW = Math.max(1, item.signature.canvasWidth);
        const sigH = Math.max(1, item.signature.canvasHeight);

        for (const stroke of item.signature.strokes) {
          const color = hexToPdfRgb(stroke.colorHex);
          const thickness = Math.max(1, (stroke.strokeWidth / sigW) * targetRect.width);
          for (let p = 1; p < stroke.points.length; p += 1) {
            const startRaw = stroke.points[p - 1];
            const endRaw = stroke.points[p];
            const start = {
              x: targetRect.x + clamp(startRaw.x / sigW, 0, 1) * targetRect.width,
              y: targetRect.y + (1 - clamp(startRaw.y / sigH, 0, 1)) * targetRect.height,
            };
            const end = {
              x: targetRect.x + clamp(endRaw.x / sigW, 0, 1) * targetRect.width,
              y: targetRect.y + (1 - clamp(endRaw.y / sigH, 0, 1)) * targetRect.height,
            };
            page.drawLine({ start, end, thickness, color });
          }
        }
      }

      onProgress?.(Math.round(((i + 1) / totalAnnotations) * 90), i + 1, totalAnnotations);
    }

    await ensureDirExists(TEMP_JOBS_DIR);
    await ensureDirExists(APP_OUTPUTS_DIR);
    const tempPath = `${TEMP_JOBS_DIR}/${createUniqueFilename('annotate_stage', 'pdf')}`;
    const finalPath = `${APP_OUTPUTS_DIR}/${createUniqueFilename('annotated', 'pdf')}`;
    tempPathsToClean.push(tempPath);

    const savedBytes = await pdfDoc.save();
    if (signal?.aborted) {
      throw new PdfServiceError('CANCELLED', 'Operation cancelled.');
    }

    await RNFS.writeFile(tempPath, uint8ArrayToBase64(savedBytes), 'base64');
    await RNFS.moveFile(tempPath, finalPath);
    const stat = await RNFS.stat(finalPath);
    onProgress?.(100, pages.length, pages.length);

    return {
      outputPath: finalPath,
      outputSizeBytes: Number(stat.size) || savedBytes.length,
      pageCount: pages.length,
    };
  } finally {
    await cleanupTempPaths(tempPathsToClean);
  }
}

/* eslint-disable no-bitwise */
function transformVaultPayload(raw: string): string {
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    const keyChar = LOCAL_ENVELOPE_KEY.charCodeAt(i % LOCAL_ENVELOPE_KEY.length);
    bytes[i] = raw.charCodeAt(i) ^ keyChar;
  }
  return uint8ArrayToBase64(bytes);
}

function decodeVaultPayload(encoded: string): string {
  const bytes = base64ToUint8Array(encoded);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const keyChar = LOCAL_ENVELOPE_KEY.charCodeAt(i % LOCAL_ENVELOPE_KEY.length);
    out += String.fromCharCode(bytes[i] ^ keyChar);
  }
  return out;
}
/* eslint-enable no-bitwise */

/**
 * Loads reusable signatures from app-private encrypted local storage (never synced).
 */
export async function loadSavedSignatures(): Promise<SavedSignature[]> {
  try {
    if (!(await RNFS.exists(SIGNATURE_VAULT_FILE))) {
      return [];
    }
    const encoded = await RNFS.readFile(SIGNATURE_VAULT_FILE, 'utf8');
    const json = decodeVaultPayload(encoded);
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? (parsed as SavedSignature[]) : [];
  } catch {
    return [];
  }
}

export async function saveLocalSignature(signature: SavedSignature): Promise<SavedSignature[]> {
  await ensureDirExists(SIGNATURE_VAULT_DIR);
  const existing = await loadSavedSignatures();
  const next = [signature, ...existing.filter((s) => s.id !== signature.id)].slice(0, 10);
  await RNFS.writeFile(SIGNATURE_VAULT_FILE, transformVaultPayload(JSON.stringify(next)), 'utf8');
  return next;
}

export async function deleteLocalSignature(signatureId: string): Promise<SavedSignature[]> {
  await ensureDirExists(SIGNATURE_VAULT_DIR);
  const existing = await loadSavedSignatures();
  const next = existing.filter((s) => s.id !== signatureId);
  await RNFS.writeFile(SIGNATURE_VAULT_FILE, transformVaultPayload(JSON.stringify(next)), 'utf8');
  return next;
}

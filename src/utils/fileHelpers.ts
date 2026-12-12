import { MAX_FILE_SIZE_BYTES } from '../constants/formats';
import { SelectedFileInfo } from '../types/converter';

/**
 * Formats byte counts into compact human-readable strings (e.g., "2.4 MB").
 */
export function formatFileSize(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exponent);
  const precision = exponent === 0 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(precision)} ${units[exponent]}`;
}

/**
 * Extracts uppercase file extension for badge rendering.
 */
export function getFileExtension(filename: string): string {
  const parts = filename.split('.');
  if (parts.length < 2) return 'FILE';
  return parts[parts.length - 1].toUpperCase().slice(0, 6);
}

export function detectFileKind(file: File): 'pdf' | 'image' | null {
  const lower = file.name.toLowerCase();
  if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
    return 'pdf';
  }
  if (
    file.type === 'image/jpeg' ||
    file.type === 'image/png' ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png')
  ) {
    return 'image';
  }
  return null;
}

/**
 * Validates that a chosen file is a non-empty PDF, JPG, or PNG within browser memory bounds.
 */
export function validateSelectedFile(file: File): string | null {
  const kind = detectFileKind(file);
  if (!kind) {
    return `"${file.name}" is unsupported. Please choose a PDF, JPG, or PNG file.`;
  }

  if (file.size === 0) {
    return `"${file.name}" is empty (0 B). Please choose another file.`;
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `"${file.name}" exceeds the ${formatFileSize(MAX_FILE_SIZE_BYTES)} local browser limit.`;
  }

  return null;
}

/**
 * Normalizes a browser File object into structured UI metadata.
 */
export function toSelectedFileInfo(file: File): SelectedFileInfo {
  const kind = detectFileKind(file) ?? 'pdf';
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    file,
    name: file.name,
    sizeBytes: file.size,
    extension: getFileExtension(file.name),
    kind,
  };
}

/**
 * Resolves the status label corresponding to the current 0–100 conversion progress.
 */
export function getConversionStageLabel(progress: number): string {
  if (progress >= 74) return 'Finalizing document...';
  if (progress >= 34) return 'Converting pages...';
  return 'Reading local file...';
}

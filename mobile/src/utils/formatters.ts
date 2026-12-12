import { OperationType } from '../types/models';

export function formatBytes(bytes: number): string {
  if (bytes <= 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exponent);
  const precision = exponent === 0 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(precision)} ${units[exponent]}`;
}

export function formatOperationLabel(operationType: OperationType): string {
  switch (operationType) {
    case 'IMAGES_TO_PDF':
      return 'Images to PDF';
    case 'MERGE_PDF':
      return 'Merge PDFs';
    case 'SPLIT_PDF':
      return 'Split PDF';
    case 'COMPRESS_PDF':
      return 'Compress PDF';
    case 'PDF_TO_IMAGES':
      return 'PDF to Images';
    case 'OCR_EXTRACT':
      return 'OCR Text Extract';
    case 'TEXT_TO_PDF':
      return 'Text to PDF';
    case 'ANNOTATE_PDF':
      return 'Sign & Annotate';
    case 'OFFICE_TO_PDF':
      return 'Office to PDF';
  }
}

export function formatRelativeDate(timestampMs: number): string {
  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSeconds < 60) {
    return 'Just now';
  }
  if (diffSeconds < 3600) {
    return `${Math.floor(diffSeconds / 60)}m ago`;
  }
  if (diffSeconds < 86400) {
    return `${Math.floor(diffSeconds / 3600)}h ago`;
  }
  return new Date(timestampMs).toLocaleDateString();
}

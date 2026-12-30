/**
 * Finite state machine phases for the PDF converter workflow.
 */
export type ConversionState = 'idle' | 'selected' | 'converting' | 'done';

/**
 * Supported conversion and optimization output targets.
 */
export type OutputFormatId =
  | 'docx'
  | 'jpg'
  | 'xlsx'
  | 'compress'
  | 'merge'
  | 'images-to-pdf';

export type CompressionPresetId = 'light' | 'balanced' | 'extreme' | 'custom';

export interface CompressionSettings {
  preset: CompressionPresetId;
  /** Target file size reduction percentage (15–85%). */
  targetReductionPercent: number;
}

export interface OutputFormatOption {
  id: OutputFormatId;
  label: string;
  extension: string;
  mimeType: string;
  description: string;
  mode: 'single-pdf' | 'multi-pdf' | 'multi-image';
}

export interface SelectedFileInfo {
  id: string;
  file: File;
  name: string;
  sizeBytes: number;
  extension: string;
  kind: 'pdf' | 'image';
  thumbnailUrl?: string;
  pageCount?: number;
  isEncrypted?: boolean;
}

export interface ConvertedOutput {
  id: string;
  filename: string;
  formatId: OutputFormatId;
  sourceName: string;
  sourceSizeBytes: number;
  mimeType: string;
  sizeBytes: number;
  downloadUrl: string;
  blob: Blob;
  note?: string;
  createdAt: number;
}

export interface ToastMessage {
  id: number;
  message: string;
  variant: 'info' | 'success' | 'error';
}

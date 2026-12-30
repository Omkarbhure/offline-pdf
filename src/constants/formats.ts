import { CompressionPresetId, OutputFormatOption } from '../types/converter';

/**
 * Available output formats presented in the mobile-friendly selector.
 */
export const OUTPUT_FORMATS: OutputFormatOption[] = [
  {
    id: 'docx',
    label: 'PDF to DOCX',
    extension: 'docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    description: 'Editable Word document',
    mode: 'single-pdf',
  },
  {
    id: 'jpg',
    label: 'PDF to JPG (ZIP)',
    extension: 'zip',
    mimeType: 'application/zip',
    description: 'Every page rendered as JPG inside a ZIP archive',
    mode: 'single-pdf',
  },
  {
    id: 'xlsx',
    label: 'PDF to XLSX',
    extension: 'xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    description: 'Structured Excel spreadsheet',
    mode: 'single-pdf',
  },
  {
    id: 'compress',
    label: 'Compress PDF',
    extension: 'pdf',
    mimeType: 'application/pdf',
    description: 'Size-wise local optimization',
    mode: 'single-pdf',
  },
  {
    id: 'merge',
    label: 'Merge PDFs',
    extension: 'pdf',
    mimeType: 'application/pdf',
    description: 'Combine multiple PDFs in order',
    mode: 'multi-pdf',
  },
  {
    id: 'images-to-pdf',
    label: 'Images to PDF',
    extension: 'pdf',
    mimeType: 'application/pdf',
    description: 'Combine JPG/PNG photos into one PDF',
    mode: 'multi-image',
  },
];

/**
 * Ordered status labels cycled through during State 3 (Converting).
 */
export const CONVERSION_STAGES = [
  { minProgress: 0, label: 'Reading local file...' },
  { minProgress: 34, label: 'Converting pages...' },
  { minProgress: 74, label: 'Finalizing document...' },
] as const;

export const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB safety ceiling for browser memory

export interface CompressionPresetOption {
  id: Exclude<CompressionPresetId, 'custom'>;
  label: string;
  reductionPercent: number;
  qualityHint: string;
}

export const COMPRESSION_PRESETS: CompressionPresetOption[] = [
  {
    id: 'light',
    label: 'Light',
    reductionPercent: 25,
    qualityHint: 'High clarity',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    reductionPercent: 50,
    qualityHint: 'Recommended',
  },
  {
    id: 'extreme',
    label: 'Extreme',
    reductionPercent: 75,
    qualityHint: 'Smallest size',
  },
];

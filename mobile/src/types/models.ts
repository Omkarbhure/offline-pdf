/**
 * Supported converter tool identifiers mapped across Home, Options, and History.
 */
export type ToolId =
  | 'images-to-pdf'
  | 'merge-pdfs'
  | 'split-pdf'
  | 'compress-pdf'
  | 'pdf-to-images'
  | 'ocr-extract'
  | 'text-to-pdf'
  | 'annotate-pdf'
  | 'batch-convert'
  | 'office-to-pdf';

export type OperationType =
  | 'IMAGES_TO_PDF'
  | 'MERGE_PDF'
  | 'SPLIT_PDF'
  | 'COMPRESS_PDF'
  | 'PDF_TO_IMAGES'
  | 'OCR_EXTRACT'
  | 'TEXT_TO_PDF'
  | 'ANNOTATE_PDF'
  | 'OFFICE_TO_PDF';

export type ThemePreference = 'system' | 'light' | 'dark';

export type PageSizeOption = 'A4' | 'Letter' | 'Fit';
export type CompressionQuality = 'low' | 'medium' | 'high';
export type SplitMode = 'range' | 'all-pages';
export type ImageExportFormat = 'png' | 'jpg';
export type OcrOutputFormat = 'txt' | 'searchable-pdf';

export interface ToolDefinition {
  id: ToolId;
  operationType: OperationType;
  title: string;
  subtitle: string;
  allowMultiple: boolean;
  supportsReorder: boolean;
  acceptedMimeTypes: string[];
  iconName:
    | 'Images'
    | 'Files'
    | 'Scissors'
    | 'Minimize2'
    | 'FileImage'
    | 'ScanText'
    | 'FileType'
    | 'PenTool'
    | 'Layers'
    | 'FileSpreadsheet';
}

export type FolderWatchPreset = 'COMPRESS_PDF' | 'PDF_TO_IMAGES' | 'IMAGES_TO_PDF';

export interface SelectedFile {
  id: string;
  uri: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
  pageCount?: number;
}

export interface ToolOptions {
  pageSize: PageSizeOption;
  compressionQuality: CompressionQuality;
  splitMode: SplitMode;
  splitRange: string;
  imageFormat: ImageExportFormat;
  ocrOutputFormat: OcrOutputFormat;
  plainTextTitle: string;
  plainTextContent: string;
}

export type JobStatus = 'idle' | 'running' | 'cancelling' | 'completed' | 'failed' | 'cancelled';

export interface JobProgress {
  jobId: string;
  status: JobStatus;
  progress: number;
  currentPage: number;
  totalPages: number;
  stageLabel: string;
}

export interface ConversionResult {
  outputPath: string;
  outputPaths?: string[];
  outputSizeBytes: number;
  inputSizeBytes: number;
  operationType: OperationType;
  mimeType: string;
  extractedText?: string;
}

/**
 * Local SQLite history record (SRS Section 7).
 * Stores zero user accounts or personal data.
 */
export interface HistoryItem {
  id: string;
  operationType: OperationType;
  inputNames: string[];
  outputPath: string;
  outputSizeBytes: number;
  createdAt: number;
}

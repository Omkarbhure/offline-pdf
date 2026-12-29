import { ToolDefinition } from '../types/models';

/**
 * Core tool definitions rendered on the Home 2-column grid.
 */
export const PDF_TOOLS: ToolDefinition[] = [
  {
    id: 'images-to-pdf',
    operationType: 'IMAGES_TO_PDF',
    title: 'Images to PDF',
    subtitle: 'JPG or PNG to single PDF',
    allowMultiple: true,
    supportsReorder: true,
    acceptedMimeTypes: ['image/jpeg', 'image/png'],
    iconName: 'Images',
  },
  {
    id: 'merge-pdfs',
    operationType: 'MERGE_PDF',
    title: 'Merge PDFs',
    subtitle: 'Combine & reorder files',
    allowMultiple: true,
    supportsReorder: true,
    acceptedMimeTypes: ['application/pdf'],
    iconName: 'Files',
  },
  {
    id: 'split-pdf',
    operationType: 'SPLIT_PDF',
    title: 'Split PDF',
    subtitle: 'Extract range or pages',
    allowMultiple: false,
    supportsReorder: false,
    acceptedMimeTypes: ['application/pdf'],
    iconName: 'Scissors',
  },
  {
    id: 'compress-pdf',
    operationType: 'COMPRESS_PDF',
    title: 'Compress PDF',
    subtitle: 'Shrink file size locally',
    allowMultiple: false,
    supportsReorder: false,
    acceptedMimeTypes: ['application/pdf'],
    iconName: 'Minimize2',
  },
  {
    id: 'pdf-to-images',
    operationType: 'PDF_TO_IMAGES',
    title: 'PDF to Images',
    subtitle: 'Export pages as PNG/JPG',
    allowMultiple: false,
    supportsReorder: false,
    acceptedMimeTypes: ['application/pdf'],
    iconName: 'FileImage',
  },
  {
    id: 'ocr-extract',
    operationType: 'OCR_EXTRACT',
    title: 'OCR Text Extract',
    subtitle: 'Scan text or searchable PDF',
    allowMultiple: false,
    supportsReorder: false,
    acceptedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
    iconName: 'ScanText',
  },
  {
    id: 'text-to-pdf',
    operationType: 'TEXT_TO_PDF',
    title: 'Text to PDF',
    subtitle: 'Convert plain text cleanly',
    allowMultiple: false,
    supportsReorder: false,
    acceptedMimeTypes: ['text/plain'],
    iconName: 'FileType',
  },
];

export function getToolById(toolId: ToolDefinition['id']): ToolDefinition {
  return PDF_TOOLS.find((tool) => tool.id === toolId) ?? PDF_TOOLS[0];
}

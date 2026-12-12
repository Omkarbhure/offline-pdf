import JSZip from 'jszip';
import RNFS from 'react-native-fs';
import * as XLSX from 'xlsx';
import { base64ToUint8Array } from '../../utils/base64';
import { createUniqueFilename, normalizeFsPath } from '../../utils/tempCache';
import { printHtmlToPdf } from '../native/nativePdfBridge';
import { PdfOperationOutput, PdfServiceError, ProgressCallback } from '../pdf/pdfService';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function wrapPaginatedPrintHtml(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #0F172A;
    font-size: 11pt;
    line-height: 1.5;
    margin: 0;
  }
  h1 { font-size: 18pt; margin: 0 0 10pt; color: #0F172A; }
  h2 { font-size: 14pt; margin: 14pt 0 6pt; color: #1E293B; }
  h3 { font-size: 12pt; margin: 10pt 0 4pt; color: #334155; }
  p { margin: 0 0 8pt; white-space: pre-wrap; }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 10pt 0 14pt;
    font-size: 9.5pt;
    page-break-inside: auto;
  }
  tr { page-break-inside: avoid; }
  th, td {
    border: 1px solid #CBD5E1;
    padding: 5pt 7pt;
    text-align: left;
    vertical-align: top;
    word-break: break-word;
  }
  th { background-color: #EFF6FF; font-weight: 700; color: #0F172A; }
  .sheet-section { page-break-after: always; }
  .sheet-section:last-child { page-break-after: auto; }
</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

function extractParagraphRunsHtml(paragraphXml: string): string {
  const runMatches = paragraphXml.match(/<w:r\b[\s\S]*?<\/w:r>/g) ?? [];
  if (runMatches.length === 0) {
    const plainTexts = [...paragraphXml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(
      (m) => escapeHtml(decodeXmlEntities(m[1])),
    );
    return plainTexts.join('');
  }

  return runMatches
    .map((runXml) => {
      const textParts = [...runXml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((m) =>
        escapeHtml(decodeXmlEntities(m[1])),
      );
      if (textParts.length === 0) {
        return '';
      }
      let content = textParts.join('');
      const hasBold = /<w:b(?:\s+w:val="(?:true|1)")?\s*(?:\/>|><\/w:b>)/.test(runXml);
      const hasItalic = /<w:i(?:\s+w:val="(?:true|1)")?\s*(?:\/>|><\/w:i>)/.test(runXml);
      if (hasBold) {
        content = `<strong>${content}</strong>`;
      }
      if (hasItalic) {
        content = `<em>${content}</em>`;
      }
      return content;
    })
    .join('');
}

/**
 * Parses a .docx archive locally using JSZip and XML extraction into clean
 * paginated HTML/CSS suitable for headless native print-to-PDF rendering.
 */
export async function parseDocxBytesToHtml(bytes: Uint8Array, title = 'Document'): Promise<string> {
  const zip = await JSZip.loadAsync(bytes);
  const documentEntry = zip.file('word/document.xml');
  if (!documentEntry) {
    throw new PdfServiceError('CORRUPTED_PDF', 'Invalid or corrupted .docx document.');
  }

  const xml = await documentEntry.async('string');
  const bodyMatch = xml.match(/<w:body\b[^>]*>([\s\S]*?)<\/w:body>/);
  const bodyXml = bodyMatch ? bodyMatch[1] : xml;

  const blocks: string[] = [];
  const blockRegex = /<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/g;
  const matches = bodyXml.match(blockRegex) ?? [];

  for (const block of matches) {
    if (block.startsWith('<w:tbl')) {
      const rows = block.match(/<w:tr\b[\s\S]*?<\/w:tr>/g) ?? [];
      const rowHtml = rows
        .map((rowXml, rowIdx) => {
          const cells = rowXml.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) ?? [];
          const tag = rowIdx === 0 ? 'th' : 'td';
          const cellsHtml = cells
            .map((cellXml) => {
              const paragraphs = cellXml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [];
              const cellText = paragraphs
                .map((pXml) => extractParagraphRunsHtml(pXml))
                .filter(Boolean)
                .join('<br/>');
              return `<${tag}>${cellText || '&nbsp;'}</${tag}>`;
            })
            .join('');
          return `<tr>${cellsHtml}</tr>`;
        })
        .join('');
      blocks.push(`<table>${rowHtml}</table>`);
    } else {
      const innerHtml = extractParagraphRunsHtml(block);
      if (!innerHtml.trim()) {
        continue;
      }
      const styleMatch = block.match(/<w:pStyle\s+w:val="([^"]+)"/);
      const styleVal = styleMatch?.[1] ?? '';
      if (/^Heading1$/i.test(styleVal) || /^Title$/i.test(styleVal)) {
        blocks.push(`<h1>${innerHtml}</h1>`);
      } else if (/^Heading2$/i.test(styleVal)) {
        blocks.push(`<h2>${innerHtml}</h2>`);
      } else if (/^Heading3$/i.test(styleVal)) {
        blocks.push(`<h3>${innerHtml}</h3>`);
      } else {
        blocks.push(`<p>${innerHtml}</p>`);
      }
    }
  }

  return wrapPaginatedPrintHtml(
    title,
    blocks.length > 0 ? blocks.join('\n') : '<p>(Empty document)</p>',
  );
}

/**
 * Parses a .xlsx spreadsheet locally using SheetJS community edition into
 * clean paginated HTML tables.
 */
export function parseXlsxBytesToHtml(bytes: Uint8Array, title = 'Spreadsheet'): string {
  const workbook = XLSX.read(bytes, { type: 'array' });
  if (workbook.SheetNames.length === 0) {
    throw new PdfServiceError('CORRUPTED_PDF', 'Spreadsheet contains no worksheets.');
  }

  const sections = workbook.SheetNames.map((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
    });

    if (rows.length === 0) {
      return `<section class="sheet-section"><h2>${escapeHtml(sheetName)}</h2><p>(Empty sheet)</p></section>`;
    }

    const maxCols = rows.reduce((max, row) => Math.max(max, row.length), 1);
    const tableRows = rows
      .map((row, rowIndex) => {
        const tag = rowIndex === 0 ? 'th' : 'td';
        const cells: string[] = [];
        for (let c = 0; c < maxCols; c += 1) {
          const val = row[c] === null || row[c] === undefined ? '' : String(row[c]);
          cells.push(`<${tag}>${escapeHtml(val) || '&nbsp;'}</${tag}>`);
        }
        return `<tr>${cells.join('')}</tr>`;
      })
      .join('');

    return `<section class="sheet-section"><h2>${escapeHtml(sheetName)}</h2><table>${tableRows}</table></section>`;
  });

  return wrapPaginatedPrintHtml(title, sections.join('\n'));
}

/**
 * Converts a local .docx or .xlsx file completely offline into a standard PDF
 * via headless native print-to-PDF rendering.
 */
export async function convertOfficeFileToPdf(
  fileUri: string,
  filename: string,
  onProgress?: ProgressCallback,
  signal?: AbortSignal,
): Promise<PdfOperationOutput> {
  if (!fileUri) {
    throw new PdfServiceError('EMPTY_INPUT', 'Select a .docx or .xlsx file to convert.');
  }
  if (signal?.aborted) {
    throw new PdfServiceError('CANCELLED', 'Operation cancelled.');
  }

  onProgress?.(15, 0, 1);
  const base64 = await RNFS.readFile(normalizeFsPath(fileUri), 'base64');
  const bytes = base64ToUint8Array(base64);

  if (signal?.aborted) {
    throw new PdfServiceError('CANCELLED', 'Operation cancelled.');
  }

  const lower = filename.toLowerCase();
  const baseTitle = filename.replace(/\.(docx|xlsx)$/i, '') || 'Document';
  let html: string;

  if (lower.endsWith('.docx')) {
    html = await parseDocxBytesToHtml(bytes, baseTitle);
  } else if (lower.endsWith('.xlsx')) {
    html = parseXlsxBytesToHtml(bytes, baseTitle);
  } else {
    throw new PdfServiceError('CORRUPTED_PDF', 'Unsupported Office format. Choose .docx or .xlsx.');
  }

  onProgress?.(55, 0, 1);
  if (signal?.aborted) {
    throw new PdfServiceError('CANCELLED', 'Operation cancelled.');
  }

  const outputFilename = createUniqueFilename('office_pdf', 'pdf');
  const printed = await printHtmlToPdf(html, outputFilename);
  onProgress?.(100, printed.pageCount, printed.pageCount);

  return {
    outputPath: printed.outputPath,
    outputSizeBytes: printed.outputSizeBytes,
    pageCount: printed.pageCount,
  };
}

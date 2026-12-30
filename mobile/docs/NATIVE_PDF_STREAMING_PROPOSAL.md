# Proposed Native Streaming Architecture for Large PDFs (Design Proposal — Not Yet Implemented)

## Problem Statement
Currently, pure-JS operations in `mobile/src/services/pdf/pdfService.ts` (`imagesToPdf`, `mergePdfs`, `splitPdf`) and `searchable-pdf` creation in `mobile/src/services/ocr/ocrService.ts` read and write files as Base64 strings across the React Native bridge (`RNFS.readFile(..., 'base64')` / `RNFS.writeFile(..., 'base64')`), duplicating file contents in Hermes JS heap (~3x file size peak). To keep 3 GB RAM devices stable, JS operations currently enforce explicit upfront file size caps (`50 MB` single PDF, `80 MB` combined merge, `20 MB` per image / `60 MB` total images, `50 MB` / `60 MB` Searchable PDF).

## Proposed Zero-Base64 Native Architecture

### 1. Android Native Streaming Module (`NativePdfStreamModule.kt`)
- **Inputs via File Descriptors / Paths Only:** Accept `content://` SAF URIs and cache paths directly in Kotlin without copying payloads across the React Native bridge.
- **Structural Merge & Split Without Full Rasterization:**
  - Integrate a permissive Apache-2.0 streaming PDF writer/parser (e.g., `PdfBox-Android` configured with `MemoryUsageSetting.setupTempFileOnly(cacheDir)` or Android NDK `qpdf`/PDFium C++ wrapper — strictly avoiding AGPL dependencies).
  - Copy page object trees page-by-page backed by temporary disk scratch files rather than holding parsed object graphs or Base64 strings in JVM heap.
- **Images to PDF & Searchable PDF Export:**
  - Pass image file paths (`imagesToPdf`) and ML Kit text block JSON coordinates (`pageTexts + bounding boxes`) to Kotlin.
  - Decode each image at bounded subsampled resolution (`BitmapFactory.Options.inSampleSize`), draw directly onto `android.graphics.pdf.PdfDocument` (or overlay invisible `Paint` text with `alpha = 0` for Searchable PDF), recycle bitmaps immediately in `finally`, and stream output via `FileOutputStream` directly to `filesDir/outputs/`.

### 2. iOS Native Streaming Equivalent (`PdfNativeModule.swift`)
- Use `PDFDocument(url:)` + `PDFPage` insertion/extraction (`insert(_:at:)`, `write(to:)`) and `UIGraphicsPDFRenderer.writePDF(to:)` inside per-page `autoreleasepool` blocks, returning only `{ outputPath, outputSizeBytes, pageCount }` to TypeScript.

### 3. Bridge Contract Benefits
- **Zero JS Heap Amplification:** React Native bridge only transfers file path metadata and integer progress events (`onPdfProgress`), keeping peak JS heap constant regardless of 100+ MB PDFs.
- **Consistent Capping & Cancellation:** Native `@Volatile isCancelled` and deadline checks halt work between pages cleanly and delete staging files immediately.

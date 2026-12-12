# 📊 Offline-First PDF Converter — Current Status & Milestone Roadmap

**Last Updated:** December 11, 2026  
**Project Phase:** Architecture & Planning Complete — Ready for Milestone 1 Implementation  
**Target Platform:** Android 8.0+ (API 26+) · React Native (TypeScript + Kotlin)

---

## 1. Milestone Progress Matrix (SRS Section 10)

| Milestone | Scope Summary | Status | Key Deliverables |
|---|---|:---:|---|
| **Milestone 0: SRS Analysis & Architecture** | Analyze SRS v1.0, resolve 3 GB RAM / `pdf-lib` / SAF / OCR / `INTERNET` permission risks, author persistent memory & status trackers. | **✅ Complete** | • [`MEMORY.md`](file:///c:/Users/ASUS/OneDrive/Desktop/offline%20pdf/MEMORY.md)<br>• [`STATUS.md`](file:///c:/Users/ASUS/OneDrive/Desktop/offline%20pdf/STATUS.md) |
| **Milestone 1 (Week 1): Foundation & Images to PDF** | React Native TypeScript strict scaffold, ESLint, manifest `INTERNET` removal, Home screen tool grid, SAF file picker, Images to PDF (`FR-1`, `FR-3`, `FR-10`, `FR-12`). | **⬜ Pending** | • Project scaffold & CI manifest check<br>• `fileService`, `HomeScreen`, `FileSelectionScreen`<br>• `pdfService` (Images to PDF) |
| **Milestone 2 (Week 2): Merge, Split, Viewer & History** | PDF merge with drag-reorder, split by range/single pages, offline PDF viewer (`react-native-pdf`), SQLite history (`FR-2`, `FR-4`, `FR-5`, `FR-11`). | **⬜ Pending** | • Streaming merge & split service<br>• `PdfViewerScreen`<br>• `historyService` (SQLite) & `HistoryScreen` |
| **Milestone 3 (Week 3): Native Kotlin Modules (PDF→Image & Compression)** | Custom Kotlin `PdfRenderer` module, page-by-page compression/downsampling with before/after size UI (`FR-6`, `FR-7`), 300-page / 3 GB RAM stress validation. | **⬜ Pending** | • `PdfRendererModule.kt`<br>• `PdfCompressionModule.kt`<br>• `imageService` + Kotlin unit tests |
| **Milestone 4 (Week 4): OCR, Polish, Testing & Release** | Offline ML Kit OCR (`.txt` & searchable `.pdf`), Text to PDF (`FR-9`), Settings & Themes (`FR-13`), full test corpus, 2-device benchmarks, Play Store release. | **⬜ Pending** | • `ocrService` + searchable PDF layer<br>• `SettingsScreen` & Light/Dark theme<br>• Benchmark results in `README.md` |

---

## 2. Functional Requirements Matrix (SRS Section 3)

| ID | Requirement | Priority | Target Week | Status | Notes / Architectural Owner |
|---|---|---:|:---:|:---:|---|
| **FR-1** | Pick one or more files via system picker (SAF) | High | Week 1 | **⬜ Pending** | `react-native-document-picker` + `fileService` |
| **FR-2** | View a PDF with page navigation and zoom | High | Week 2 | **⬜ Pending** | `react-native-pdf` + `PdfViewerScreen` |
| **FR-3** | Convert JPG/PNG images to single PDF (reorder & page size) | High | Week 1 | **⬜ Pending** | `pdfService` + `ToolOptionsScreen` |
| **FR-4** | Merge multiple PDFs with drag-to-reorder | High | Week 2 | **⬜ Pending** | `pdfService` + native page-by-page streaming |
| **FR-5** | Split a PDF by page range or into single pages | High | Week 2 | **⬜ Pending** | `pdfService` + range parser |
| **FR-6** | Convert PDF pages to images (PNG/JPG) | Medium | Week 3 | **⬜ Pending** | Kotlin `PdfRendererModule` + `imageService` |
| **FR-7** | Compress PDF with quality levels & before/after size | Medium | Week 3 | **⬜ Pending** | Kotlin `PdfCompressionModule` + `imageService` |
| **FR-8** | OCR on image or scanned PDF; export text or searchable PDF | Medium | Week 4 | **⬜ Pending** | `@react-native-ml-kit/text-recognition` + `ocrService` |
| **FR-9** | Convert plain text to PDF | Low | Week 4 | **⬜ Pending** | `pdfService` (`pdf-lib`) |
| **FR-10** | Share or save outputs using system share sheet | High | Week 1 | **⬜ Pending** | Kotlin `FileProvider` + `fileService` |
| **FR-11** | Local conversion history (open, share, delete) | Medium | Week 2 | **⬜ Pending** | SQLite `history_items` + `historyService` |
| **FR-12** | Show progress and allow cancelling long operations | High | Week 1 | **⬜ Pending** | `useJobStore` + `NativeEventEmitter` + Kotlin `Job` |
| **FR-13** | Light and dark theme | Low | Week 4 | **⬜ Pending** | `useSettingsStore` + ThemeProvider |

---

## 3. Non-Functional & Acceptance Verification Matrix (SRS Sections 4 & 9)

### Performance, Reliability, Privacy & Maintainability Checks
| Category | Requirement / Target | Verification Method | Status |
|---|---|---|:---:|
| **Performance** | 20 images → PDF in `< 10s` on mid-range device | Device benchmark | **⬜ Pending** |
| **Performance** | Merge two 100-page PDFs in `< 15s` | Device benchmark | **⬜ Pending** |
| **Performance** | UI stays responsive (`60 fps`) during any conversion | Perf monitor / native background threads | **⬜ Pending** |
| **Reliability** | Zero crashes on **300+ page PDFs** on **3 GB RAM** device | Stress test on 3 GB emulator/device | **⬜ Pending** |
| **Reliability** | Failed/cancelled operations never alter/delete original file | Unit + E2E test | **⬜ Pending** |
| **Privacy** | **No `INTERNET` permission** in release manifest; no analytics/ads | CI `AndroidManifest.xml` / APK inspection | **⬜ Pending** |
| **Privacy** | Temporary job files deleted after each operation | Cache dir assertion in tests | **⬜ Pending** |
| **Privacy** | Password-protected PDFs prompted locally; never stored | Security audit + test | **⬜ Pending** |
| **Usability** | Any core task in `<= 3 taps` after picking a file | UX walkthrough / Detox E2E | **⬜ Pending** |
| **Usability** | Clear error messages (e.g. `"This PDF is password protected."`) | Error-handling unit tests | **⬜ Pending** |
| **Licensing** | Zero AGPL/GPL libraries (e.g., no iText, no MuPDF) | Dependency & license audit | **⬜ Pending** |
| **Maintainability** | Service layer decoupled from UI; TS strict + ESLint enforced | `tsc --noEmit`, `eslint`, `jest` | **⬜ Pending** |

### Mandatory Edge-Case Test Corpus (SRS Section 9)
| Test Asset Category | Target Operations | Expected Outcome | Status |
|---|---|---|:---:|
| **Scanned PDF** | View, Merge, Split, Compress, OCR | Clean rendering, size reduction, accurate text extraction | **⬜ Pending** |
| **Password-Protected PDF** | View, Merge, Split, Compress, OCR | Prompts locally or returns `"This PDF is password protected."`; never crashes or stores password | **⬜ Pending** |
| **300+ Page PDF (3 GB RAM)** | View, Merge, Split, Compress, PDF→Image | Completes page-by-page without OOM; cancellable mid-run | **⬜ Pending** |
| **Corrupted PDF / Bad Input** | All PDF tools | Graceful typed error; original file untouched; temp cleaned | **⬜ Pending** |
| **Very Large Image Files** | Images→PDF, OCR | Downsampled safely during processing; under 10s target for 20 images | **⬜ Pending** |

---

## 4. Device Benchmark Log (Template — SRS Section 9)

> Benchmarks must be run on **at least two physical/test devices** (including a 3 GB RAM baseline) and recorded in `README.md` before Play Store release.

| Device (Model / RAM / Android API) | 20 Images → PDF | Merge 2×100-Page PDFs | 300-Page Peak RAM | Compression Size Reduction |
|---|---|---|---|---|
| *Device 1 (3 GB RAM baseline — TBD)* | `—` | `—` | `—` | `—` |
| *Device 2 (Mid-range target — TBD)* | `—` | `—` | `—` | `—` |

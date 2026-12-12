# 📱 Offline-First PDF Converter — Project Memory & Architecture Guide

This document serves as the persistent memory and technical source of truth for the **Offline-First PDF Converter** mobile application across all development milestones (SRS v1.0, December 11, 2026).

---

## 1. High-Level Architecture & Tech Stack

```
                                    USER
                                     │
                                     ▼
            ┌─────────────────────────────────────────────────┐
            │            UI Layer (React Native)              │
            │  Screens: Home, Picker, Options, Progress/Result│
            │           PDF Viewer, History, Settings         │
            └────────────────────────┬────────────────────────┘
                                     │
                                     ▼
            ┌─────────────────────────────────────────────────┐
            │         State Layer (Zustand + Hooks)           │
            │  useToolStore, useJobStore (ephemeral),         │
            │  useHistoryStore, useSettingsStore              │
            └────────────────────────┬────────────────────────┘
                                     │
                                     ▼
            ┌─────────────────────────────────────────────────┐
            │        Service Layer (TypeScript Strict)        │
            │  pdfService │ imageService │ ocrService │       │
            │  historyService │ fileService                   │
            └──────────┬──────────────────────────┬───────────┘
                       │                          │
          Native Bridge (Kotlin)             JS Libraries
        ┌──────────────┴──────────┐        ┌──────┴──────────┐
        │ • PdfRenderer (render)  │        │ • pdf-lib       │
        │ • Compression (Bitmap   │        │   (lightweight  │
        │   downsample/re-encode) │        │   create/split/ │
        │ • Page-by-page stream   │        │   text-to-PDF)  │
        │   merge/write + WorkMgr │        │ • react-native- │
        │ • SAF / FileProvider    │        │   pdf (viewing) │
        └──────────────┬──────────┘        └──────┬──────────┘
                       │                          │
                       ▼                          ▼
            ┌─────────────────────────────────────────────────┐
            │             On-Device ML & Storage              │
            │  • @react-native-ml-kit/text-recognition        │
            │    (Bundled offline model, no network)          │
            │  • SQLite (Conversion history)                  │
            │  • App Cache (Per-job temp, auto-purged)        │
            │  • SAF / App Outputs (User-selected files)      │
            └─────────────────────────────────────────────────┘
```

### Core Stack
* **Platform & Framework**: Android 8.0+ (API 26+) first (iOS later via PDFKit), React Native (CLI or Expo bare/dev build with native Android support).
* **Languages**: TypeScript (`strict: true`, UI & service layer), Kotlin (native Android modules & background processing).
* **Navigation & UI**: React Navigation, Light/Dark theme support (`FR-13`).
* **State Management**: Zustand (lightweight stores, zero persisted secrets).
* **File Access**: `react-native-document-picker` (SAF `content://` picker), `react-native-fs` + Kotlin `ContentResolver` / `FileProvider`.
* **PDF Viewing**: `react-native-pdf` (offline rendering).
* **PDF Creation, Merge, Split**: `pdf-lib` (pure JS, offline) + Kotlin native streaming (`PdfDocument` / Apache-2.0 `PDFBox-Android`) for large/300+ page or encrypted files.
* **PDF to Image**: Custom Kotlin module using Android `android.graphics.pdf.PdfRenderer`.
* **Compression**: Custom Kotlin module (page-by-page image extraction/rendering, downsampling via `BitmapFactory.Options.inSampleSize`, JPEG re-encoding).
* **OCR**: `@react-native-ml-kit/text-recognition` (bundled on-device model, zero network).
* **Local Storage**: SQLite (`react-native-sqlite-storage` or WatermelonDB) for local conversion history.
* **Background Execution**: Kotlin Coroutines / `WorkManager` (or Headless JS task) with progress events & cooperative cancellation.
* **Testing & CI/CD**: Jest, React Native Testing Library, Detox (E2E), Kotlin JUnit; GitHub Actions & Fastlane.

---

## 2. Key Architectural Decisions & SRS Risk Resolutions

1. **Memory-Safe Page-by-Page Streaming (3 GB RAM / 300-Page Constraint)**:
   - **Risk**: `pdf-lib` loads full PDF byte buffers into the JS (Hermes) heap, which causes OOM crashes on 300-page PDFs (NFR 4.2) and blocks the JS thread (violating 60 fps NFR 4.1).
   - **Decision**: Enforce a strict **page-by-page streaming pipeline**. Heavy multi-page operations (300-page merge/split, PDF-to-image, compression, OCR) execute in **Kotlin native threads** processing **one page at a time**, recycling each `Bitmap` immediately (`bitmap.recycle()`), and flushing page streams incrementally to disk.
   - `pdf-lib` is restricted to lightweight operations (e.g., plain text to PDF `FR-9`, small image sets, or small PDFs below a safe size threshold) and yields between pages so the JS thread never stalls.

2. **Commercial Licensing Gate (Zero AGPL/GPL)**:
   - **Decision**: All JS and Android native dependencies **must** use permissive licenses (MIT, BSD, Apache 2.0, ISC). **AGPL/GPL libraries (e.g., iText, MuPDF) are strictly prohibited** (SRS Section 2.3).
   - Approved native PDF primitives: Android SDK `PdfRenderer` & `PdfDocument` (AOSP Apache 2.0), `PdfiumAndroid` via `react-native-pdf` (Apache 2.0), and `PDFBox-Android` (Apache 2.0) if native PDF structure manipulation/encryption handling is needed beyond AOSP APIs.

3. **Android Scoped Storage & SAF (`content://`) Handling**:
   - **Decision**: Never assume raw filesystem paths from `react-native-document-picker`. Resolve `content://` URIs in Kotlin via `ContentResolver.openFileDescriptor(uri, "r")` (for `PdfRenderer`) or stream into an isolated per-job cache directory (`cacheDir/jobs/<jobId>/`).
   - Final outputs are written to app-private storage (`filesDir/outputs/`) or a user-selected SAF directory, and shared externally via Android `FileProvider` + system share sheet (`FR-10`).

4. **Offline-First OCR & Searchable PDF Export (`FR-8`)**:
   - **Decision**: Bundle the ML Kit Latin/text recognition model directly in the APK (`com.google.mlkit:text-recognition`) so first-run OCR requires zero network download.
   - ML Kit returns text blocks and bounding boxes (`frame`), not a PDF. To export a **searchable PDF**, `ocrService` processes each page sequentially (`PdfRenderer` -> temporary `Bitmap` -> ML Kit OCR -> immediate `bitmap.recycle()`), then writes an invisible aligned text layer (`Tr = 3` / zero-alpha text) over the page image/PDF.

5. **Non-Blocking 60 fps UI & Cooperative Cancellation (`FR-12`, NFR 4.1)**:
   - **Decision**: All conversion/OCR jobs run asynchronously on native background threads (`Dispatchers.IO` / `WorkManager`), emitting throttled progress events (`{ jobId, currentPage, totalPages, phase, percent }`) over `NativeEventEmitter`.
   - Cancellation sets a `CancellationToken` / cancels the Kotlin `Job`, halts before the next page, deletes partial outputs and `cacheDir/jobs/<jobId>/`, and leaves source files untouched.

6. **Tool Grid & FR-9 Reachability**:
   - **Decision**: The Home screen features the 6 primary tool tiles (`Images to PDF`, `Merge`, `Split`, `Compress`, `PDF to Images`, `OCR`) plus a direct secondary entry for `Text to PDF` (`FR-9`) so every feature stays within the 3-tap usability budget (NFR 4.4).

---

## 3. Privacy, Security & Engineering Rules

* **Zero Network Permission (Hard Release Gate)**:
  - The app must **never** request `android.permission.INTERNET`.
  - Add `<uses-permission android:name="android.permission.INTERNET" tools:node="remove" />` in `AndroidManifest.xml` (release/main) to block transitive SDKs from injecting it.
  - Zero analytics SDKs, zero ad SDKs, zero telemetry (NFR 4.3).
  - CI pipeline must verify the merged release manifest contains zero `INTERNET` permission before any release build passes.
* **Password-Protected PDFs**:
  - Detect encryption before or during open (`PDF_PASSWORD_REQUIRED` / `PDF_INVALID_PASSWORD`).
  - Prompt locally in an ephemeral modal; pass the password strictly in-memory for the active operation.
  - **Never** persist passwords to Zustand `persist`, SQLite, AsyncStorage, temp files, or console/crash logs (NFR 4.3).
* **Original File Safety & Temp Hygiene**:
  - Source files are opened read-only. Failed or cancelled operations **never** delete or modify original user files (NFR 4.2).
  - Every job uses a unique temp dir `cacheDir/jobs/<jobId>/` cleaned up in a guaranteed `finally` block on success, failure, or cancellation (NFR 4.3). Settings also provides manual "Clear cache".
* **Typed Error Handling**:
  - Map native/JS failures to clear, user-friendly domain errors (`"This PDF is password protected."`, `"Unable to read corrupted PDF file."`, `"Not enough storage space for this operation."`) — never expose raw stack traces to the UI (NFR 4.4).
* **Code Quality & Maintainability**:
  - `tsconfig.json` enforces `"strict": true`; ESLint enforces clean boundaries.
  - All conversion logic lives in `src/services/` (pure TS + native wrappers), decoupled from React components and covered by Jest unit tests (NFR 4.5).

---

## 4. Data Requirements & Local Storage Schema

### SQLite Schema (`history_items`)
Aligned with SRS Section 7 (`HistoryItem`), containing zero user accounts or personal data:

```sql
CREATE TABLE IF NOT EXISTS history_items (
    id TEXT PRIMARY KEY NOT NULL,
    operation_type TEXT NOT NULL,     -- IMAGES_TO_PDF | MERGE | SPLIT | COMPRESS | PDF_TO_IMAGES | OCR_TEXT | OCR_PDF | TEXT_TO_PDF
    input_names TEXT NOT NULL,        -- JSON array of display filenames (no raw credentials/secrets)
    output_path TEXT NOT NULL,        -- Local app output path or SAF URI
    output_size_bytes INTEGER NOT NULL,
    created_at INTEGER NOT NULL       -- Unix epoch ms
);

CREATE INDEX IF NOT EXISTS idx_history_created_at ON history_items (created_at DESC);
```

### Zustand State Separation
* `useToolStore`: Selected tool, picked input descriptors (`uri`, `name`, `sizeBytes`, `pageCount`), tool options (`pageSize`, `quality`, `pageRange`, `ocrExportMode`).
* `useJobStore` *(ephemeral, never persisted)*: Active `jobId`, status (`idle | running | cancelling | completed | failed | cancelled`), `progress` (`0..1`), `currentPage`, `totalPages`, `result`, `error`.
* `useHistoryStore`: Hydrated from `historyService` (SQLite), supports `open`, `share`, `delete`.
* `useSettingsStore`: Persisted locally (`theme: 'system' | 'light' | 'dark'`, `defaultSaveLocation`, `cacheSizeBytes`).

---

## 5. Service Layer & Native Bridge Specification

| Module | Layer | Responsibility | Key SRS Mapping |
|---|---|---|---|
| `fileService` | TS + Kotlin | SAF picking, `content://` validation, output saving, `FileProvider` share sheet, per-job temp cleanup | FR-1, FR-10, NFR 4.2, NFR 4.3 |
| `pdfService` | TS + Kotlin / `pdf-lib` | Images to PDF (reorder + page size), Merge (drag-reorder), Split (range/single), Text to PDF, PDF metadata/page count | FR-3, FR-4, FR-5, FR-9, FR-12 |
| `imageService` | TS + Kotlin `PdfRenderer` | Render PDF pages to PNG/JPG page-by-page; PDF compression via downsampling + JPEG re-encoding with before/after size metrics | FR-6, FR-7, NFR 4.1, NFR 4.2 |
| `ocrService` | TS + ML Kit + Kotlin | Page-by-page OCR on image or scanned PDF; export plain `.txt` or searchable `.pdf` with invisible text layer | FR-8, FR-12, NFR 4.3 |
| `historyService` | TS + SQLite | Persist `HistoryItem` rows, list recent conversions, delete record + managed output file | FR-11, Section 7 |

### Compression Quality Tiers (`FR-7`)
| Level | Target Max DPI | JPEG Quality | Use Case |
|---|---|---|---|
| `LOW` (High Compression) | 72 DPI | 45% | Smallest size for quick sharing |
| `MEDIUM` (Balanced) | 120 DPI | 65% | Default balance of clarity and size |
| `HIGH` (Print/Light) | 150 DPI | 82% | Minimal visual loss |

> **Guardrail**: Compression reports `beforeSizeBytes` and `afterSizeBytes`. If re-encoding does not reduce size (e.g., already-compressed text PDF), warn the user and preserve the smaller file.

---

## 6. Screen Architecture & 3-Tap Workflow

1. **Home (`HomeScreen`)**: Tool grid (`Images to PDF`, `Merge`, `Split`, `Compress`, `PDF to Images`, `OCR`, plus `Text to PDF`), quick access to recent history and Settings.
2. **File Picker & Selection List (`FileSelectionScreen`)**: System picker trigger (`FR-1`), drag-to-reorder list (`FR-3`, `FR-4`), page count/size preview, password prompt modal if encrypted.
3. **Tool Options (`ToolOptionsScreen`)**: Contextual options — page size (`A4`, `Letter`, `Fit`), compression quality (`LOW`/`MEDIUM`/`HIGH`), split range/single pages, output format (`PNG`/`JPG` or `TXT`/`Searchable PDF`).
4. **Progress & Result (`ProgressResultScreen`)**: Live page progress bar, Cancel button (`FR-12`), before/after size summary (`FR-7`), one-tap `Open`, `Share`, `Save` (`FR-10`).
5. **PDF Viewer (`PdfViewerScreen`)**: Offline rendering via `react-native-pdf` with page jump and pinch-to-zoom (`FR-2`).
6. **History (`HistoryScreen`)**: Chronological list of `HistoryItem` entries with `Open`, `Share`, `Delete` (`FR-11`).
7. **Settings (`SettingsScreen`)**: Light/Dark/System theme (`FR-13`), default save location, clear temporary cache.

---

## 7. Directory & Codebase Map

```
offline pdf/
├── MEMORY.md                                  # Project memory & architecture guide (this file)
├── STATUS.md                                  # Milestone, FR/NFR & benchmark tracker
├── README.md                                  # Setup, architecture summary & device benchmarks
├── package.json
├── tsconfig.json                              # strict: true
├── .eslintrc.js
├── src/
│   ├── app/                                   # App entrypoint, theme provider, navigation container
│   ├── screens/                               # Home, FileSelection, ToolOptions, ProgressResult, PdfViewer, History, Settings
│   ├── components/                            # ToolCard, ReorderableFileList, ProgressBar, PasswordModal, ErrorBanner
│   ├── services/
│   │   ├── pdf/                               # pdfService.ts, imageService.ts, ocrService.ts
│   │   ├── file/                              # fileService.ts (SAF, cache cleanup, share)
│   │   └── history/                           # historyService.ts (SQLite DAO)
│   ├── native/                                # Typed TS bridges to Kotlin NativeModules + EventEmitter
│   ├── store/                                 # Zustand stores (toolStore, jobStore, historyStore, settingsStore)
│   ├── hooks/                                 # useConversionJob, useTheme, useFilePicker
│   ├── types/                                 # Domain types, HistoryItem, ErrorCode, JobProgress
│   └── utils/                                 # Page range parser, byte formatter, license/validation helpers
├── android/
│   └── app/src/main/
│       ├── AndroidManifest.xml                # Explicit INTERNET permission removal (tools:node="remove")
│       └── java/.../native/                   # Kotlin modules: PdfRendererModule, PdfCompressionModule,
│                                              # PdfStreamModule, FileUriHelper, PdfWorker
├── __tests__/                                 # Jest unit & RNTL component tests
├── e2e/                                       # Detox E2E suites
└── .github/workflows/                         # CI: lint, typecheck, unit tests, release manifest INTERNET check
```

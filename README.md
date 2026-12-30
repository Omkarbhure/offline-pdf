# LocalPDF — Privacy-First Offline PDF Converter (Web & Android)

**LocalPDF** is a zero-upload, privacy-first PDF studio built as both a responsive **Web Application** (running 100% inside client browser RAM) and an offline-first **React Native + Kotlin/Swift Mobile App** (`mobile/`) with **zero network permissions**.

---

## Core Capabilities & Platform Boundaries

### Web App (`src/`)
- **PDF to DOCX** — Extracts selectable text paragraphs into `.docx` archives (`jszip`). *(Does not OCR scanned PDFs or preserve complex layouts, images, or custom fonts.)*
- **PDF to JPG (ZIP)** — Renders every PDF page one at a time via `pdfjs-dist` worker and Canvas (`clampCanvasDimensions` clamped) and exports each page as an individual `.jpg` inside a `.zip` archive (`jszip`) with cancellation.
- **PDF to XLSX** — Detects selectable tabular X/Y rows into Microsoft Excel workbooks (`xlsx@0.20.3`). *(Requires a selectable text layer; scanned/image PDFs output placeholder rows.)*
- **Size-Wise Compress PDF** — Offers **Light (`-25%`)**, **Balanced (`-50%`)**, **Extreme (`-75%`)**, and a custom **15%–85% reduction slider** with an interactive Page-1 **Before / After** quality preview.
- **Merge PDFs & Images to PDF** — Multi-file dropzone with live Page-1 PDF thumbnails, page counts, up/down reordering, and JPG/PNG-to-PDF assembly (`pdf-lib`).
- **Safety Bounds & Cancellation** — `100 MB` file cap, `200`-page browser limit, `4,096px` / `4M px` per-page canvas clamp (`src/utils/pdfBounds.ts`), `90s` conversion timeout, and mid-job `Cancel` (`AbortController`).

### Android Mobile App (`mobile/`)
- Built with **React Native (TypeScript strict mode)**, **Zustand**, **SQLite**, **Kotlin native modules** (`PdfRendererModule`, `PdfCompressorModule`, `FileExportModule`), and **on-device ML Kit OCR** (`@react-native-ml-kit/text-recognition`).
- Supports the 7 core offline tools: **Images to PDF**, **Merge PDFs**, **Split PDF**, **Compress PDF**, **PDF to Images**, **OCR Text Extract**, and **Text to PDF** (plus offline encrypted PDF viewing in RAM only).
- **Security & Privacy Controls:**
  - OS-level network stripping (`INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `DOWNLOAD_WITHOUT_NOTIFICATION`, `WAKE_LOCK` removed at manifest merge time — 3 allowlisted permissions remain).
  - `android:allowBackup="false"`, `backup_rules.xml`, and Android 12+ `data_extraction_rules.xml`.
  - Cold-start purge of stale `picked/` and `jobs/` cache directories (`clearStaleTempCaches`).
  - Android `FileProvider` `content://` sharing (`FileExportModule.shareFile`, confined to `filesDir/outputs/`) and SAF `ACTION_CREATE_DOCUMENT` saving (`saveDocument`) with sanitized filenames and cancel handling.
  - History privacy controls: **"Clear History"** (`HistoryScreen` & `SettingsScreen`) and persistent **"Don't save history"** toggle (`SettingsScreen`).
  - File size safety limits for pure-JS operations (`50 MB` single PDF, `80 MB` merge batch, `20 MB` per image / `60 MB` total images, `50 MB` / `60 MB` Searchable PDF) and `500`-page (`100` OCR) / `3.24M px` native limits.
- **Encrypted PDF Limitation:** Encrypted PDFs open in `PdfViewerScreen` (RAM-only prompt); conversion/merging/splitting/compression tools require unencrypted PDFs first.
- See [mobile/README.md](mobile/README.md), [mobile/docs/KEYSTORE_ROTATION_AND_RELEASE.md](mobile/docs/KEYSTORE_ROTATION_AND_RELEASE.md), [mobile/docs/NATIVE_PDF_STREAMING_PROPOSAL.md](mobile/docs/NATIVE_PDF_STREAMING_PROPOSAL.md), [SECURITY_CONCERNS.md](SECURITY_CONCERNS.md), and [RISKS_AND_SECURITY_BUGS.md](RISKS_AND_SECURITY_BUGS.md).

---

## Android APKs (`public/downloads/`) Status

> [!WARNING]
> The APK download buttons are enabled (`APK_DOWNLOADS_ENABLED = true` in [apkDownloads.ts](src/constants/apkDownloads.ts)), currently serving the pre-built `29-12-2026` split APKs in `public/downloads/`. Those binaries predate the latest manifest permission, backup, cache, sharing/saving, and memory-limit updates and should be replaced by rebuilding with a fresh release keystore verified via `apksigner verify --print-certs` and `aapt2 dump permissions`. APK byte sizes are injected dynamically at build time in [vite.config.ts](vite.config.ts) (`__APK_BUILD_METADATA__`).

Follow [mobile/docs/KEYSTORE_ROTATION_AND_RELEASE.md](mobile/docs/KEYSTORE_ROTATION_AND_RELEASE.md) to generate a production keystore outside the repository, configure CI secrets, rebuild split APKs + AAB, and verify them cleanly.

---

## Project Structure

```text
.
├── .github/
│   ├── dependabot.yml                      # Weekly npm, Gradle, and Actions dependency updates
│   └── workflows/
│       ├── android-release.yml             # CI/CD QA, manifest allowlist, signed APKs + AAB + SHA256SUMS
│       └── ci-security.yml                 # Web QA/CSP parity, npm audit, and Gitleaks secret scan
├── public/
│   ├── _headers                            # Strict CSP (no 'unsafe-inline' in style-src) & headers
│   └── downloads/                          # Split APK staging directory (hidden until re-signed & verified)
├── src/                                    # Vite React web app (self-hosted fonts, ZIP JPG export, UI notices)
├── tests/                                  # Web bounds, timeout, cancellation & corrupted/oversized tests
├── mobile/
│   ├── android/                            # Kotlin PdfRenderer, PdfCompressor, FileExportModule, manifest rules
│   ├── ios/PdfConverter/                   # Swift PDFKit native bridge (untested without macOS/Xcode)
│   ├── docs/                               # Keystore rotation guide, native streaming proposal, QA/Use cases
│   ├── __tests__/                          # Jest unit, export, history, cache & SRS benchmark suites
│   └── fastlane/                           # Fastlane build (AAB + split APKs) & Play Store lanes
├── RISKS_AND_SECURITY_BUGS.md
├── SECURITY_CONCERNS.md
├── vercel.json                             # Matches public/_headers CSP identically
└── vite.config.ts                          # Build-time APK byte metadata + chunk splitting
```

---

## Local Setup & Commands

### Prerequisites
- **Node.js** >= 18 (tested on Node 22)
- **JDK 17–22** and **Android SDK (API 26–34)** for Android builds

### Web App
```bash
npm install
npm run dev        # http://localhost:5173/
npm run typecheck
npm test
npm run build
```

### Mobile App (`mobile/`)
```bash
cd mobile
npm install
npm run typecheck
npm run lint
npm test
npm run verify:manifest
```

# LocalPDF — Privacy-First Offline PDF Converter (Web & Android)

**LocalPDF** is a zero-upload, privacy-first PDF studio built as both a responsive **Web Application** (running 100% inside client browser RAM) and a **React Native + Kotlin/Swift Mobile App** (`mobile/`) with **zero network permissions**.

---

## Core Capabilities

### Web App (`src/`)
- **PDF to DOCX** — Extracts document structure and paragraphs into editable `.docx` archives (`jszip`).
- **PDF to JPG** — Renders crisp raster page images locally via a `pdfjs-dist` worker and Canvas.
- **PDF to XLSX** — Detects tabular X/Y rows and columns into Microsoft Excel workbooks (`xlsx`).
- **Size-Wise Compress PDF** — Offers **Light (`-25%`)**, **Balanced (`-50%`)**, **Extreme (`-75%`)**, and a custom **15%–85% reduction slider** with an interactive Page-1 **Before / After** split quality preview.
- **Merge PDFs & Images to PDF** — Multi-file dropzone with live Page-1 PDF JPEG thumbnails, page counts, up/down reordering, and JPG/PNG-to-PDF assembly (`pdf-lib`).
- **Session Privacy & UX** — Pure white `#FFFFFF` default theme with optional Dark Mode toggle, animated 3-step conversion progress (`Read` → `Process` → `Package`), sticky mobile thumb-zone CTAs, Web Share API support, and volatile RAM-only session history.

### Android Mobile App (`mobile/`)
- Built with **React Native (TypeScript strict mode)**, **Zustand**, **SQLite**, **Kotlin native modules** (`PdfRendererModule`, `PdfCompressorModule`, `FolderWatcherModule`, `OfficePrintModule`), and **on-device ML Kit OCR**.
- Supports **Images to PDF**, **Merge PDFs**, **Split PDF**, **Compress PDF**, **PDF to Images**, **Offline OCR**, **Text to PDF**, **Sign & Annotate**, **Batch Queue**, and **Word/Excel to PDF**.
- Explicitly strips `android.permission.INTERNET` and `android.permission.ACCESS_NETWORK_STATE` via `tools:node="remove"` in `mobile/android/app/src/main/AndroidManifest.xml`.
- Full mobile documentation, privacy policy, and benchmark suite: see [mobile/README.md](mobile/README.md).

---

## Pre-Built Compressed Android APKs (`public/downloads/`)

Built with per-ABI splits (`arm64-v8a`, `armeabi-v7a`, `x86_64`), R8 minification, resource shrinking, and compressed native libraries (`useLegacyPackaging = true`), reducing download size by **~82%** from the original 104.8 MB universal APK without removing any features:

| File | Target Architecture | Size |
|---|---|---:|
| `public/downloads/OfflinePDF-v1.0.apk` | Modern Android 8.0+ phones (`arm64-v8a`) | **18.23 MB** |
| `public/downloads/OfflinePDF-v1.0-armeabi-v7a.apk` | Legacy 32-bit Android phones (`armeabi-v7a`) | **16.61 MB** |
| `public/downloads/OfflinePDF-v1.0-x86_64.apk` | PC Android Emulators (`x86_64`) | **18.64 MB** |

> All split APKs are signed with Android's debug keystore for direct local sideloading (*"Install unknown apps"*) and contain zero `INTERNET` permissions.

---

## Project Structure

```text
.
├── .github/workflows/android-release.yml   # CI/CD QA, manifest audit & signed AAB pipeline
├── public/
│   ├── _headers                            # Strict CSP & security headers (Cloudflare/Netlify)
│   └── downloads/                          # Compressed split APKs served directly by the web app
├── src/
│   ├── components/                         # Header, Dropzone, FileCard, FormatSelector, CompressionOptions,
│   │                                       # ConversionProgress, ActionFooter, HeroScene3D,
│   │                                       # FeatureShowcase3D, PrivacyArchitecture3D, SessionHistoryStrip,
│   │                                       # ApkDownloadButton, RevealOnScroll, Toast
│   ├── constants/formats.ts                # Supported format definitions & compression presets
│   ├── hooks/                              # usePdfConverter, useThemeMode, useTouchDevice
│   ├── services/                           # webPdfConverter.ts, pdfThumbnail.ts
│   ├── types/converter.ts
│   └── utils/fileHelpers.ts
├── mobile/                                 # Offline-first React Native (Android & iOS) project
│   ├── android/                            # Kotlin native modules, adaptive launcher icons, Gradle splits
│   ├── ios/PdfConverter/                   # Swift PDFKit native bridge & background watcher
│   ├── src/                                # 7+ screens, Zustand store, SQLite history, pdf-lib/OCR services
│   ├── __tests__/                          # Jest unit & SRS benchmark suite
│   ├── e2e/                                # Detox E2E tests
│   └── fastlane/                           # Fastlane build & Play Store release lanes
├── package.json
├── tailwind.config.js
├── vercel.json                             # Strict CSP & security headers for Vercel
└── vite.config.ts
```

---

## Local Setup & Commands

### Prerequisites
- **Node.js** >= 18 (tested on Node 22)
- **JDK 17–22** and **Android SDK (API 26–34)** for Android builds

### Web App
```bash
npm install

# Start Vite dev server (http://localhost:5173/)
npm run dev

# Type-check and build production bundle into dist/
npm run build

# Preview production dist/ locally
npm run preview
```

### Mobile App (`mobile/`)
```bash
cd mobile
npm install

# TypeScript strict mode, ESLint, and Jest unit/benchmark suite
npm run typecheck
npm run lint
npm test
```

Rebuild compressed split release APKs on Windows PowerShell:
```powershell
$env:JAVA_HOME = "C:\Program Files\Java\jdk-22"
Set-Location mobile\android
.\gradlew.bat assembleRelease --offline --no-daemon --max-workers=2
```

---

## Deployment

### Web App (Vercel / Cloudflare Pages / Netlify)
Use these build settings when connecting the GitHub repository:
- **Branch:** `main`
- **Root Directory:** `.` *(repository root)*
- **Framework Preset:** `Vite`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

Security headers (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`) are preconfigured in `vercel.json` and `public/_headers` (copied into `dist/_headers`).

### Google Play Store (`.aab`)
1. Generate a Play Store upload keystore (do not publish using `debug.keystore`).
2. Configure the keystore and Play Console JSON secrets described in [mobile/fastlane/Fastfile](mobile/fastlane/Fastfile) and [.github/workflows/android-release.yml](.github/workflows/android-release.yml).
3. Push a release tag (`v*`) or run Fastlane `build_release` / `deploy_internal`.

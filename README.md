# LocalPDF — Privacy-First Offline PDF Converter (Web & Android)

**LocalPDF** is a zero-upload, privacy-first PDF utility built as both a responsive **Web Application** (running 100% inside client browser RAM) and an offline-first **React Native + Kotlin/Swift Mobile App** (`mobile/`) with **zero network permissions**.

---

## Core Capabilities

### Web App (`src/`)
- **PDF to DOCX** — Extracts document structure and paragraphs into editable `.docx` archives (`jszip`).
- **PDF to JPG** — Renders crisp raster page images locally via a `pdfjs-dist` worker and HTML5 Canvas with per-page and stacked pixel-area safety bounds.
- **PDF to XLSX** — Detects tabular X/Y rows and columns into Microsoft Excel workbooks (`xlsx@0.20.3`).
- **Size-Wise Compress PDF** — Offers **Light (`-25%`)**, **Balanced (`-50%`)**, **Extreme (`-75%`)**, and a custom **15%–85% reduction slider** with an interactive Page-1 **Before / After** split quality preview.
- **Merge PDFs & Images to PDF** — Multi-file dropzone with live Page-1 PDF JPEG thumbnails, page counts, up/down reordering, and JPG/PNG-to-PDF assembly (`pdf-lib`).
- **Safety Bounds & Cancellation** — Enforces a `100 MB` file size limit, `200`-page browser limit, `4,096px` / `4M px` per-page canvas clamp (`src/utils/pdfBounds.ts`), `90s` conversion timeout, and mid-job `Cancel` support (`AbortController`).

### Android Mobile App (`mobile/`)
- Built with **React Native (TypeScript strict mode)**, **Zustand**, **SQLite**, **Kotlin native modules** (`PdfRendererModule`, `PdfCompressorModule`), and **on-device ML Kit OCR** (`@react-native-ml-kit/text-recognition`).
- Supports the 7 core tools: **Images to PDF**, **Merge PDFs**, **Split PDF**, **Compress PDF**, **PDF to Images**, **OCR Text Extract**, and **Text to PDF**.
- Enforces OS-level offline isolation (`tools:node="remove"` for `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `DOWNLOAD_WITHOUT_NOTIFICATION`, and `WAKE_LOCK`), `android:allowBackup="false"`, Android 12+ `data_extraction_rules.xml`, cold-start stale cache cleanup (`picked/` and `jobs/`), `500`-page ceilings, `3.24M px` bitmap bounds, and per-operation timeouts.
- Full mobile documentation and security details: see [mobile/README.md](mobile/README.md) and [SECURITY_CONCERNS.md](SECURITY_CONCERNS.md).

---

## Pre-Built Compressed Android APKs (`public/downloads/`)

The `public/downloads/` artifacts hold pre-built compressed split APKs (`arm64-v8a`, `armeabi-v7a`, `x86_64`) with R8 shrinking enabled:

| File | Target Architecture | Size |
|---|---|---:|
| `public/downloads/OfflinePDF-v1.0.apk` | Modern Android 8.0+ phones (`arm64-v8a`) | **18.23 MB** |
| `public/downloads/OfflinePDF-v1.0-armeabi-v7a.apk` | Legacy 32-bit Android phones (`armeabi-v7a`) | **16.61 MB** |
| `public/downloads/OfflinePDF-v1.0-x86_64.apk` | PC Android Emulators (`x86_64`) | **18.64 MB** |

> [!IMPORTANT]
> Release builds in `mobile/android/app/build.gradle` no longer fall back to `debug.keystore` or default passwords—you must provide your own release keystore credentials (`ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) when building new APKs or `.aab` bundles. Production releases are built and checksummed (`SHA256SUMS.txt`) via GitHub Actions + Fastlane.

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
│   ├── _headers                            # Strict CSP & security headers (Cloudflare/Netlify)
│   └── downloads/                          # Compressed split APKs served directly by the web app
├── src/
│   ├── components/                         # UI cards, 3D visuals, progress, FormatSelector, ActionFooter
│   ├── constants/formats.ts                # Output format definitions & compression presets
│   ├── hooks/                              # usePdfConverter, useThemeMode, useTouchDevice
│   ├── services/                           # webPdfConverter.ts, pdfThumbnail.ts
│   ├── types/converter.ts
│   └── utils/                              # fileHelpers.ts, pdfBounds.ts
├── tests/                                  # Web bounds, timeout, cancellation & corrupted/oversized tests
├── mobile/                                 # Offline-first React Native (Android & iOS) project
│   ├── android/                            # Kotlin PdfRenderer/PdfCompressor, manifest allowlist, backup rules
│   ├── ios/PdfConverter/                   # Swift PDFKit native bridge
│   ├── src/                                # 7 core screens, Zustand store, SQLite history, pdf-lib/OCR services
│   ├── __tests__/                          # Jest unit, temp cache, & SRS benchmark suite
│   ├── e2e/                                # Detox E2E specs (require device/emulator)
│   └── fastlane/                           # Fastlane build (AAB + split APKs) & Play Store lanes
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

# Type-check, run bounds tests, and build production bundle into dist/
npm run typecheck
npm test
npm run build
```

### Mobile App (`mobile/`)
```bash
cd mobile
npm install

# TypeScript strict mode, ESLint, and Jest unit/benchmark suite
npm run typecheck
npm run lint
npm test

# Verify source & merged release AndroidManifest allowlists
npm run verify:manifest
```

Build signed split APKs + release App Bundle (`mobile/android`) with your keystore credentials set:
```powershell
$env:JAVA_HOME = "C:\Program Files\Java\jdk-22"
$env:ANDROID_KEYSTORE_PATH = "C:\path\to\your-release.keystore"
$env:ANDROID_KEYSTORE_PASSWORD = "..."
$env:ANDROID_KEY_ALIAS = "..."
$env:ANDROID_KEY_PASSWORD = "..."
Set-Location mobile\android
.\gradlew.bat bundleRelease assembleRelease --offline --no-daemon --max-workers=2
```

---

## Deployment

### Web App (Vercel / Cloudflare Pages / Netlify)
- **Branch:** `main`
- **Root Directory:** `.` *(repository root)*
- **Framework Preset:** `Vite`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

Strict CSP (`default-src 'self'`, `script-src 'self'`, `worker-src 'self'`, `connect-src 'self'`, `base-uri 'none'`, `form-action 'none'`, `object-src 'none'`, `frame-ancestors 'none'`) and APK download headers are kept identical across [vercel.json](vercel.json) and [public/_headers](public/_headers).

### Google Play Store (`.aab`) & GitHub Releases
1. Generate a dedicated Play Store upload keystore locally (`keytool -genkeypair ...`) — never reuse `debug.keystore` or test keystores.
2. Add GitHub Actions secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` (and `PLAY_STORE_JSON_KEY` for Play Console deployment).
3. Push to `main` or tag `v*` to run QA, manifest verification, APK/AAB builds, and `SHA256SUMS.txt` generation.

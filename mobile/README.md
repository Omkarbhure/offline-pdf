# Offline-First PDF Converter (Android · React Native + Kotlin)

A privacy-first, 100% on-device PDF utility built with **React Native (TypeScript strict mode)** and **Kotlin native modules**. All document viewing, conversion, merging, splitting, compression, and OCR text extraction execute locally with **zero network permissions** and no backend servers.

---

## Privacy & Security Guarantees

- **Zero `INTERNET` Permission:** `android/app/src/main/AndroidManifest.xml` explicitly strips `android.permission.INTERNET` and `android.permission.ACCESS_NETWORK_STATE` via `tools:node="remove"`, verified on every CI build by `scripts/verify-offline-manifest.sh`.
- **No Cloud / No Analytics / No Ads:** Zero telemetry SDKs, zero user accounts, and `android:allowBackup="false"`.
- **Bundled On-Device OCR:** Uses `@react-native-ml-kit/text-recognition` with the APK-bundled OCR dependency (`com.google.mlkit.vision.DEPENDENCIES="ocr"`).
- **Ephemeral Password Handling:** Encrypted PDFs prompt locally in memory only and passwords are never persisted to Zustand, SQLite, or logs.
- **Non-Destructive File I/O:** Original user files accessed through Android Storage Access Framework (SAF) are never modified or deleted on failed/cancelled operations; temporary cache files are purged after each job.
- **Commercial License Compliance:** Uses permissive MIT/BSD/Apache-2.0 libraries (`pdf-lib`, `react-native-pdf`, Android `PdfRenderer` / `PdfDocument`) with zero AGPL dependencies.

---

## System Architecture

```
UI Layer (React Native Screens & Components — 60-30-10 Light/Dark Theme)
  │
State Layer (Zustand: useAppStore)
  │
Service Layer (pdfService [pdf-lib], historyService [SQLite], ocrService)
  │
Native Bridge (Kotlin: PdfRendererModule, PdfCompressorModule) | SAF / RNFS
  │
Device Storage (SQLite history_items, App Outputs, Auto-Purged Cache)
```

### Project Layout
```
mobile/
├── src/
│   ├── components/       # OfflineBadge, ToolCard, ReorderableFileList
│   ├── constants/        # Tool definitions (Images→PDF, Merge, Split, Compress, PDF→Images, OCR, Text→PDF)
│   ├── hooks/            # useFilePicker (SAF + cache isolation)
│   ├── navigation/       # React Navigation (Stack + Bottom Tabs)
│   ├── screens/          # HomeScreen, FileSelectionScreen, ToolOptionsScreen, ...
│   ├── services/         # historyService.ts (SQLite), pdf/pdfService.ts (pdf-lib)
│   ├── store/            # useAppStore.ts (Zustand)
│   ├── theme/            # colors.ts (Light #F8FAFC / Dark #0B0F19, Trust Blue #2563EB, Emerald #10B981)
│   └── utils/            # formatters.ts, tempCache.ts
├── android/app/src/main/
│   ├── AndroidManifest.xml
│   └── java/com/pdfconverter/native/
├── __tests__/            # Jest unit & SRS performance/memory benchmark harness
├── e2e/                  # Detox E2E 3-tap & Section 9 edge-case suites
├── fastlane/             # Fastlane build & Play Store internal release lanes
└── scripts/              # verify-offline-manifest.sh, run-benchmarks.sh, check-manifest.mjs
```

---

## Local Setup & Verification

### Prerequisites
- Node.js >= 18 (tested on Node 22)
- JDK 17 & Android SDK (API 26+ target)
- Ruby >= 3.2 + Bundler (optional, for Fastlane)

### Install & Validate
```bash
cd mobile
npm install

# TypeScript strict check & ESLint
npm run typecheck
npm run lint

# Run Jest benchmark & service verification
npm test

# Audit AndroidManifest.xml (source-only or post-Gradle merged release manifest)
bash scripts/verify-offline-manifest.sh --source-only
bash scripts/verify-offline-manifest.sh --generate
```

### Run Detox E2E Tests (3 GB RAM Emulator Profile)
```bash
npx detox build --configuration android.emu.release
npx detox test --configuration android.emu.release
```

---

## Benchmark Results (SRS Section 4 & 9)

Run `./scripts/run-benchmarks.sh` to execute the automated service benchmarks and capture `adb` memory metrics across at least two test devices before release.

| Device / Environment | 20 Images → PDF (`< 10s`) | Merge 2×100-Page PDFs (`< 15s`) | 300-Page Peak RAM / RSS | Compression Size Reduction |
|---|---:|---:|---:|---:|
| Jest Node Service Harness (`__tests__/benchmark.test.ts`, synthetic fixtures) | `140.0 ms` (`4.07 MB` heap delta) | `403.0 ms` (`5.34 MB` heap delta) | `239.80 MB` RSS (`1.10 MB` delta, 102-page range split) | `N/A (Kotlin module)` |
| *Device 1: 3 GB RAM AVD (API 26–33)* | `—` | `—` | `—` | `—` |
| *Device 2: Mid-Range Physical Android* | `—` | `—` | `—` | `—` |

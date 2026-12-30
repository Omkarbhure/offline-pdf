# Security Architecture, Audit Status, Use Cases & Residual Risks

**Scope:** LocalPDF Web App (`src/`, `vercel.json`, `public/_headers`) and Offline-First Mobile App (`mobile/`).  
**Security Model:** Zero-upload, offline-first processing with zero accounts, zero analytics/ad SDKs, ephemeral RAM-only handling for PDF passwords, strict CSP without `'unsafe-inline'`, explicit resource bounds, SAF export/FileProvider sharing, and OS-level network permission removal on Android.

---

## 1. Security Use Cases Covered

| Use Case ID | Security Objective | Source File(s) |
|---|---|---|
| **UC-06** (Offline OCR & Temp Image Deletion) | Run ML Kit OCR on-device without cloud calls (`100`-page / `120s` / `50–60 MB` searchable-PDF limits) and delete intermediate JPGs in `finally` | [USE_CASES.md](mobile/docs/USE_CASES.md), [ocrService.ts](mobile/src/services/ocr/ocrService.ts) |
| **UC-08** (Ephemeral Encrypted PDF Viewing) | Prompt for PDF passwords in volatile React state only; clear state on unmount; never store passwords | [USE_CASES.md](mobile/docs/USE_CASES.md), [PdfViewerScreen.tsx](mobile/src/screens/PdfViewerScreen.tsx) |
| **UC-09** (Mid-Job Cancellation & Temp Purge) | Halt JS (`AbortController`) and native workers; enforce timeouts; delete staging/partial files in `finally` and cold-start `clearStaleTempCaches` | [USE_CASES.md](mobile/docs/USE_CASES.md), [ProgressResultScreen.tsx](mobile/src/screens/ProgressResultScreen.tsx), [tempCache.ts](mobile/src/utils/tempCache.ts) |
| **UC-10** (History Privacy & Local Deletion) | User can pause recording (**"Don't save history"** persisted in `app_preferences`) and purge all rows + output copies (**"Clear History"**) | [historyService.ts](mobile/src/services/historyService.ts), [HistoryScreen.tsx](mobile/src/screens/HistoryScreen.tsx), [SettingsScreen.tsx](mobile/src/screens/SettingsScreen.tsx) |

---

## 2. Hardened Controls Implemented

1. **Android Keystore & Release Signing (`mobile/android/app/build.gradle`, `mobile/docs/KEYSTORE_ROTATION_AND_RELEASE.md`)**
   - Release builds fail unless `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` (or injected Gradle signing props) are set.
   - Web APK download buttons (`APK_DOWNLOADS_ENABLED = true`) remain visible at user request pointing to the `29-12-2026` pre-built APKs until Task 13 rebuilds and verifies fresh release-signed APKs.
2. **Android Sharing & Scoped Storage Export (`FileExportModule.kt`, `exportService.ts`, `file_paths.xml`)**
   - Android sharing uses `FileProvider` `content://` URIs confined strictly to `filesDir/outputs/` with `ACTION_SEND`, `ClipData`, and `FLAG_GRANT_READ_URI_PERMISSION` (`file_paths.xml` exposes `outputs/` only).
   - Android saving uses Storage Access Framework `ACTION_CREATE_DOCUMENT`, sanitizes filenames against path traversal and reserved characters (`sanitizeExportFilename`), streams via buffered I/O, and handles user cancellation cleanly without false errors.
3. **Android Permissions & Backup Restrictions (`AndroidManifest.xml`, `check-manifest.mjs`, `verify-offline-manifest.sh`)**
   - Strips `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `DOWNLOAD_WITHOUT_NOTIFICATION`, and `WAKE_LOCK` (`3` allowlisted permissions remain in merged manifest).
   - Disables cloud backups and Android 12+ device transfers (`android:allowBackup="false"`, `backup_rules.xml`, `data_extraction_rules.xml`).
4. **Web CSP Hardening & Self-Hosted Fonts (`vercel.json`, `public/_headers`, `src/main.tsx`)**
   - Enforces `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; worker-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none';` identically in both files, verified in headless Edge with `0` CSP violations.
   - Fonts (`@fontsource-variable/plus-jakarta-sans` & `@fontsource-variable/space-grotesk`) bundle locally in `dist/assets/*.woff2`.
5. **Memory & Malicious Input Bounds (`pdfBounds.ts`, `webPdfConverter.ts`, `pdfService.ts`, `ocrService.ts`, Kotlin/Swift bridges)**
   - **Web:** `100 MB` file cap, `200`-page ceiling, `4,096px` / `4M px` per-page canvas clamp, `40M px` image cap, `90s` conversion timeout, cancellation, and per-page JPG-in-ZIP export (`jszip`).
   - **Mobile:** `500`-page ceiling (`100` OCR), `1,800px` / `3.24M px` native bitmap clamping, `120s`/`180s` timeouts, upfront JS file size caps (`50 MB` single PDF, `80 MB` merge batch, `20 MB`/`60 MB` images, `50 MB`/`60 MB` Searchable PDF), and a documented native streaming proposal ([NATIVE_PDF_STREAMING_PROPOSAL.md](mobile/docs/NATIVE_PDF_STREAMING_PROPOSAL.md)).
6. **Dependency & CI Security (`.github/dependabot.yml`, `.github/workflows/`)**
   - Web (`/`): **0 vulnerabilities** (`pdfjs-dist@6.5.438`, `xlsx@0.20.3`, `jszip@3.10.2`, self-hosted `@fontsource-variable/*`).
   - Mobile (`mobile/`): `npm audit fix` patched `node-forge`. Remaining advisories (`16` `--omit=dev`: `6 moderate, 10 high`; `29` full: `6 low, 13 moderate, 10 high`; `0 critical`) stem from `react-native-svg`/`lucide-react-native` (`css-what`/`css-select`/`domutils`, no upstream patch), `@react-navigation/native@6` (`decode-uri-component`, requires v7 breaking upgrade), `react-native-blob-util` (`glob`/`minimatch`, requires v1.2.0 breaking upgrade), and RN `0.76.5` dev tooling (`@react-native-community/cli`, `@react-native/metro-config`/`image-size`, `@react-native/eslint-config`).

---

## 3. Pending User Verification Items

1. **New Keystore & Rebuilt Split APKs:** Create a fresh keystore outside the repo per [KEYSTORE_ROTATION_AND_RELEASE.md](mobile/docs/KEYSTORE_ROTATION_AND_RELEASE.md), set CI secrets, rebuild + verify APKs, and only then re-enable `APK_DOWNLOADS_ENABLED`.
2. **Hardware / Live Tests:** Run `mitmproxy`/`tcpdump` (`TC-SEC-02`), Detox E2E (`converterFlow.e2e.ts`), Android 8/10/14 SAF save & FileProvider share tests on real devices/AVDs, and macOS/Xcode checks for `PdfNativeModule.swift`.

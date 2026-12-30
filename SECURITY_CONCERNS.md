# Security Architecture, Audit Status, Use Cases & Residual Risks

**Scope:** LocalPDF Web App (`src/`, `vercel.json`, `public/_headers`) and Offline-First Mobile App (`mobile/`).  
**Security Model:** Zero-upload, offline-first document processing with zero accounts, zero analytics/ad SDKs, ephemeral RAM-only handling for PDF passwords, strict Web CSP, resource bounds, and OS-level network permission removal on Android.

---

## 1. Security Use Cases Covered

| Use Case ID | Security Objective | Source File(s) |
|---|---|---|
| **UC-06** (Offline OCR & Temp Image Deletion) | Run ML Kit OCR on-device (`com.google.mlkit.vision.DEPENDENCIES="ocr"`) without cloud calls; render PDF pages one at a time inside `100`-page / `120s` bounds and delete intermediate JPGs in `finally` | [USE_CASES.md](mobile/docs/USE_CASES.md), [ocrService.ts](mobile/src/services/ocr/ocrService.ts) |
| **UC-08** (Ephemeral Encrypted PDF Viewing) | Prompt for PDF passwords inside local React state (`useState`) only; never write passwords to SQLite, Zustand, or logs; clear state immediately on exit | [USE_CASES.md](mobile/docs/USE_CASES.md), [PdfViewerScreen.tsx](mobile/src/screens/PdfViewerScreen.tsx) |
| **UC-09** (Mid-Job Cancellation & Partial Artifact Purge) | Halt JS (`AbortController`) and native Kotlin/Swift (`@Volatile isCancelled`) workers cleanly; enforce timeouts and delete partial outputs/staging cache artifacts in `finally`; keep source files untouched | [USE_CASES.md](mobile/docs/USE_CASES.md), [ProgressResultScreen.tsx](mobile/src/screens/ProgressResultScreen.tsx), [usePdfConverter.ts](src/hooks/usePdfConverter.ts) |
| **UC-10** (Local History & Stale Cache Hygiene) | Store only local output metadata in SQLite (`history_items`); purge stale cache directories (`picked/` and `jobs/`) on cold app launch (`clearStaleTempCaches`) without touching `outputs/` or active jobs | [USE_CASES.md](mobile/docs/USE_CASES.md), [HistoryScreen.tsx](mobile/src/screens/HistoryScreen.tsx), [tempCache.ts](mobile/src/utils/tempCache.ts), [App.tsx](mobile/App.tsx) |

---

## 2. Hardened Controls & Resolution Status

### Resolved Controls (Verified in Codebase)
1. **Android Release Signing Hardening (`mobile/android/app/build.gradle`)**
   - Removed default hardcoded fallback passwords and the `debug.keystore` fallback from `signingConfigs.release`.
   - Release tasks fail immediately with an explicit error unless `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` (or `android.injected.signing.*` properties) are supplied; debug builds remain functional.
2. **Enforced Permission Allowlist & Artifact Checks (`mobile/scripts/check-manifest.mjs`, `mobile/scripts/verify-offline-manifest.sh`)**
   - Enforces a strict allowlist excluding `android.permission.INTERNET` and `android.permission.ACCESS_NETWORK_STATE`.
   - Verifies every split APK (`app-arm64-v8a-release.apk`, `app-armeabi-v7a-release.apk`, `app-x86_64-release.apk`) via `aapt2` and `app-release.aab` via `bundletool`, failing if any expected artifact is missing.
3. **Transitive Permission Stripping (`mobile/android/app/src/main/AndroidManifest.xml`)**
   - Audited `manifest-merger-release-report.txt`: `:react-native-blob-util` injected `ACCESS_WIFI_STATE`, `DOWNLOAD_WITHOUT_NOTIFICATION`, and `WAKE_LOCK`.
   - Stripped all three with `tools:node="remove"`, tightening the merged release manifest to 3 allowlisted permissions (`READ_EXTERNAL_STORAGE` `maxSdkVersion="32"`, `WRITE_EXTERNAL_STORAGE` `maxSdkVersion="28"`, and AndroidX internal `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`).
4. **Android Backup Prohibition (`mobile/android/app/src/main/res/xml/`)**
   - Set `android:allowBackup="false"`, `android:fullBackupContent="@xml/backup_rules"`, and `android:dataExtractionRules="@xml/data_extraction_rules"` (Android 12+ cloud-backup and device-transfer exclusion).
5. **Cold-Start Temp File Purge (`mobile/src/utils/tempCache.ts`, `mobile/App.tsx`)**
   - Clears stale files in `picked/` and `jobs/` via `clearStaleTempCaches` on app launch when no job is active, leaving `outputs/` and currently protected URIs intact.
6. **Unreachable Dead Code & Unused Dependency Removal**
   - Removed orphaned v2 files (`AnnotatePdfScreen`, `SignaturePadModal`, `annotationService`, `BatchQueueScreen`, `batchQueueService`, `folderWatcherService`, `officeToPdfService`, `OfficePrintModule.kt`, `FolderWatcherModule.kt`, `FolderWatcherManager.swift`), Gradle `androidx.work` / `androidx.documentfile` deps, and unused npm deps (`xlsx`, `jszip` in `mobile/`).
7. **Dependency Patching (`pdfjs-dist` & `xlsx`)**
   - Web already uses `pdfjs-dist@^6.5.438` (`>= 4.2.67`). Upgraded `xlsx` to SheetJS `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` on Web (eliminating high-severity Prototype Pollution and ReDoS advisories; Web `npm audit` = `0 vulnerabilities`).
8. **Tightened Web CSP (`vercel.json` & `public/_headers`)**
   - Unified identical policy across both files: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; worker-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none';`.
9. **Malicious & Oversized File Protections (`src/utils/pdfBounds.ts`, `src/services/`, `mobile/src/services/`, Kotlin/Swift native bridges)**
   - **Web:** `100 MB` file cap, `200`-page ceiling, `4,096px` / `4M px` per-page and `16M px` stacked canvas clamps, `40M px` image pixel cap, `90s` conversion timeout (`20s` thumbnail timeout), and user `Cancel` (`AbortController` + `loadingTask.destroy()`).
   - **Mobile:** `500`-page ceiling (`100` pages for OCR), `100` max image inputs (`40M px` limit), `1,800px` / `3.24M px` native bitmap clamping in Android `PdfRendererModule` & `PdfCompressorModule` (plus iOS `PdfNativeModule`), `120s` JS / `180s` native timeouts, and mid-loop `AbortSignal` cancellation.
10. **CI Security Workflows (`.github/dependabot.yml`, `.github/workflows/`)**
    - Weekly Dependabot updates (Web npm, Mobile npm, Android Gradle, GitHub Actions), split APK signing + `SHA256SUMS.txt` generation, Web CSP parity check, `npm audit`, and Gitleaks secret scanning.

---

## 3. Residual Risks & Required Manual Actions

1. **Git History Keystore / Password Artifacts (Unrewritten Per Policy)**
   - Historical commits (`1e10622` added `mobile/android/app/debug.keystore`; `8869f5a` introduced previous fallback passwords in `build.gradle`) remain in git history because rewriting history was prohibited.
   - Pre-built split APKs currently in `public/downloads/` were signed with `CN=OfflinePDF` prior to Tasks 5–10 and should be replaced after generating a fresh release keystore.
2. **Mobile `npm audit` Transitive Advisories**
   - Web (`/`): **0 vulnerabilities**.
   - Mobile (`mobile/`): **29 transitive advisories remain** (5 low, 13 moderate, 11 high) stemming from React Native `0.76.5` tooling (`node-forge`, `image-size`, `@typescript-eslint`), `@react-navigation/native@6.1.18` (`decode-uri-component`), `react-native-svg` (`css-what`, `domutils`), and `react-native-blob-util` (`glob`, `minimatch`). None have non-breaking patches inside RN 0.76 without major dependency upgrades; monitored via Dependabot and CI (`critical` production gate).
3. **Hardware / Live Network & E2E Tests Requiring Physical Device / Emulator**
   - **`TC-SEC-02` (`mitmproxy` / `tcpdump` packet capture)** and **`mobile/e2e/converterFlow.e2e.ts` (Detox E2E)** require a live Android emulator (3 GB RAM AVD) or physical device and have not been executed in this headless workspace.
   - Production keystore creation, GitHub Secrets setup, and release tag deployment must be performed by the repository maintainer.

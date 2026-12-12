# Pre-Submission Release Checklist — OfflinePDF

Complete and sign off every item below before submitting a release `.aab` to Google Play Console or `.ipa` to Apple App Store Connect.

---

## 1. Zero-Network & Manifest Security Sign-Off
- [ ] Confirm `android/app/src/main/AndroidManifest.xml` strips `android.permission.INTERNET` and `android.permission.ACCESS_NETWORK_STATE` via `tools:node="remove"`.
- [ ] Run `./gradlew :app:processReleaseMainManifest` and verify **0 network permissions** via:
  ```bash
  bash scripts/verify-offline-manifest.sh --generate
  ```
- [ ] Verify `android:allowBackup="false"` and `android:usesCleartextTraffic="false"` in merged release manifest.
- [ ] Verify built `.aab` manifest via `bundletool dump manifest --bundle=android/app/build/outputs/bundle/release/app-release.aab` (no `INTERNET` permission).
- [ ] Confirm `PRIVACY_POLICY.md` is hosted on GitHub Pages and matches the embedded in-app policy in `SettingsScreen.tsx`.

---

## 2. ProGuard / R8 Shrinking & 64-Bit ABI Verification
- [ ] Confirm `android/app/build.gradle` enables release shrinking:
  - `minifyEnabled true`
  - `shrinkResources true`
  - `proguardFiles getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro"`
- [ ] Confirm `android/app/proguard-rules.pro` keeps `com.pdfconverter.native.**`, ML Kit Text Recognition (`com.google.mlkit.vision.text.**`), `org.pgsqlite.**`, and `androidx.work.CoroutineWorker`.
- [ ] Verify **64-bit native library support** (Google Play mandatory requirement) inside the release `.aab`:
  ```bash
  unzip -l android/app/build/outputs/bundle/release/app-release.aab | grep "lib/"
  ```
  - Must contain `arm64-v8a/` (and `x86_64/` if x86 is included) alongside `armeabi-v7a/`.
- [ ] Confirm `hermesEnabled=true` in `android/gradle.properties` for lower memory footprint and faster startup.

---

## 3. Code Quality, Type Safety & Automated Tests
- [ ] `npm run typecheck` (`tsc --noEmit`) passes with **0 errors**.
- [ ] `npm run lint` (`eslint . --ext .js,.jsx,.ts,.tsx`) passes with **0 errors and 0 warnings**.
- [ ] `npm test` (`jest`) passes all unit and benchmark suites (`benchmark.test.ts`, `annotationService.test.ts`, `batchQueueService.test.ts`, `officeToPdfService.test.ts`).
- [ ] Dependency license audit confirms **zero AGPL/GPL packages** (no iText, no MuPDF).

---

## 4. Low-RAM (3 GB) Device & Cold-Start Verification
- [ ] Boot a **3 GB RAM Android emulator profile** (`-memory 3072`, API 26 and API 33) and install the signed release build (`bundletool build-apks` + `install-apks`).
- [ ] Verify **cold start** to interactive `HomeScreen` completes smoothly without ANRs or redbox warnings.
- [ ] Run SRS Section 9 benchmarks on at least **two devices** (including 3 GB RAM baseline) and paste results into `README.md`:
  - 20 images → PDF (`< 10s`)
  - Merge two 100-page PDFs (`< 15s`)
  - 300+ page PDF merge/split/compress/PDF-to-image completes with **0 OOM crashes**.
- [ ] Verify temporary files in `CachesDirectoryPath` (`picked/`, `jobs/`) are deleted immediately after success, error, and cancellation.

---

## 5. Offline Airplane-Mode Smoke Test
Enable **Airplane Mode** (Wi-Fi OFF, Mobile Data OFF, Bluetooth OFF) on a physical device and verify every flow end-to-end:
- [ ] **First-Launch OCR Test:** Run OCR on a scanned PDF/image immediately after fresh install with Airplane Mode enabled (confirms bundled ML Kit model works offline with no dynamic download).
- [ ] **3-Tap Core Flows:** Complete Images→PDF, Merge, Split, Compress, PDF→Images, and Text→PDF in `<= 3` taps after file selection.
- [ ] **Password-Protected PDF:** Prompt opens locally, invalid password shows clear error, valid password renders document, closing & reopening prompts again (password never stored).
- [ ] **Corrupted File:** Shows `"Corrupted PDF file."` banner without deleting or modifying original input file.
- [ ] **Mid-Job Cancellation:** Tap Cancel during 300-page operation; partial output is deleted cleanly.
- [ ] **Office & Annotations:** Convert `.docx` and `.xlsx` offline; draw, highlight, and apply saved encrypted local signature to a PDF.
- [ ] **Batch & Folder Watch:** Process multi-file FIFO queue and verify History (`Open`, `Share`, `Delete`) + Light/Dark theme persistence across app restarts.

# Release-Gating QA Test Suite & Traceability Matrix

**Target App:** Offline-First PDF Converter (`com.pdfconverter`) · SRS v1.0  
**Environment Baseline:** Android 8.0–14 (API 26–34), 3 GB RAM baseline device/AVD + mid-range physical device, **Airplane Mode ON**.

---

## 1. Release-Gating QA Test Cases

### A. Functional & Positive Flow Tests (`TC-FUNC-01` to `TC-FUNC-15`)

| Test ID | Linked Req | Test Scenario | Test Data / Input | Step-by-Step Execution | Expected Result | Pass/Fail Criteria |
|---|---|---|---|---|---|---|
| **TC-FUNC-01** | FR-1, FR-3, FR-10 | Images to PDF (offline, A4 + reorder) | 4 JPG & 2 PNG files (total 6 MB), Airplane Mode ON | 1. Tap **Images to PDF** on Home.<br>2. Pick 6 images via SAF.<br>3. Reorder item 6 to #1.<br>4. Tap **Next: Options** → **A4** → **Start Conversion**.<br>5. Tap **Share**. | Creates 6-page A4 PDF with image #6 on page 1; Share Sheet opens with `FileProvider` URI. | Pass if PDF opens cleanly with 6 ordered pages & share sheet appears; Fail if order wrong or network required. |
| **TC-FUNC-02** | FR-3 | Images to PDF (`Letter` & `Fit` page sizes) | 2 PNG screenshots (1080×2400) | 1. Select 2 PNGs.<br>2. Run once with **Letter**, once with **Fit to Image**. | Letter PDF uses 612×792 pt pages; Fit PDF matches exact aspect ratio with zero clipping. | Pass if page dimensions match selected presets; Fail on distortion or cropping. |
| **TC-FUNC-03** | FR-1, FR-4 | Merge multiple PDFs with drag-to-reorder | 3 PDFs (2, 5, and 3 pages), Airplane Mode ON | 1. Tap **Merge PDFs**.<br>2. Pick 3 PDFs.<br>3. Drag last PDF to position #1.<br>4. Tap **Next: Options** → **Start Conversion**. | Outputs 10-page PDF ordered `[3-page, 2-page, 5-page]`. | Pass if page count = 10 and page order matches queue; Fail otherwise. |
| **TC-FUNC-04** | FR-5 | Split PDF by custom page range | 10-page PDF, range `"1-3, 5"` | 1. Tap **Split PDF**, select 10-page PDF.<br>2. Tap **Next: Options**.<br>3. Enter `"1-3, 5"`, tap **Start Conversion**. | Outputs a 4-page PDF containing original pages 1, 2, 3, and 5. | Pass if output has exactly pages 1, 2, 3, 5; Fail if wrong pages extracted. |
| **TC-FUNC-05** | FR-5 | Split PDF into all single pages | 5-page PDF, mode `All Pages` | 1. Tap **Split PDF**, select 5-page PDF.<br>2. Select **All Pages** → **Start Conversion**. | Generates 5 separate single-page PDF files in `outputs/`. | Pass if 5 valid 1-page PDFs exist; Fail if count != 5. |
| **TC-FUNC-06** | FR-6 | PDF to Images (PNG & JPG export) | 4-page vector/image PDF | 1. Tap **PDF to Images**, pick PDF.<br>2. Choose **PNG**, convert.<br>3. Repeat choosing **JPG**. | Exports 4 crisp PNGs and 4 JPGs via Kotlin `PdfRendererModule`. | Pass if all 4 images per run are readable and non-blank; Fail on blank/missing pages. |
| **TC-FUNC-07** | FR-7 | Compress PDF with quality levels & size readout | 15 MB image-heavy PDF | 1. Tap **Compress PDF**, pick 15 MB PDF.<br>2. Select **High Compression**, convert.<br>3. Inspect result card. | Before/After card shows original 15 MB vs smaller compressed size and % saved; output opens cleanly. | Pass if compressed size < original size and text/images remain legible; Fail if corrupted or size omitted. |
| **TC-FUNC-08** | FR-8 | Offline OCR on scanned PDF → Plain Text (`.txt`) | 3-page scanned English PDF, Airplane Mode ON (fresh install) | 1. Fresh install, enable Airplane Mode.<br>2. Tap **OCR Text Extract**, pick scanned PDF.<br>3. Select **Plain Text (.txt)** → **Start Conversion**. | ML Kit bundled model extracts text from all 3 pages into `.txt` without network. | Pass if extracted text matches >= 95% of printed words with zero network prompt; Fail if model download error occurs. |
| **TC-FUNC-09** | FR-8 | Offline OCR on image → Searchable PDF | 1 PNG photo of printed document | 1. Tap **OCR Text Extract**, pick PNG.<br>2. Select **Searchable PDF** → **Start Conversion**.<br>3. Open output in PDF Viewer. | Generates PDF with selectable/searchable invisible text layer aligned to image text. | Pass if text can be searched/selected in viewer; Fail if output is flat unsearchable image. |
| **TC-FUNC-10** | FR-9 | Plain text to PDF (`.txt` & direct entry) | 1,200-word multi-paragraph text | 1. Tap **Text to PDF**.<br>2. Tap **Type or Paste Plain Text Directly**.<br>3. Enter title & text, select **A4**, convert. | Outputs multi-page PDF with title header and clean word-wrapped lines. | Pass if zero line clipping across pages; Fail on overflow/truncation. |
| **TC-FUNC-11** | FR-2 | Offline PDF Viewer navigation & pinch-to-zoom | 20-page PDF | 1. Open 20-page PDF in `PdfViewerScreen`.<br>2. Swipe pages 1 → 10.<br>3. Pinch to zoom in/out. | Page counter updates accurately (`Page 10 of 20`); zoom renders smoothly without flicker. | Pass if all pages render & zoom smoothly offline; Fail on blank tiles or crash. |
| **TC-FUNC-12** | FR-10, FR-11 | Local SQLite History (Open, Share, Delete) | 3 completed conversions | 1. Open **History** tab.<br>2. Tap **Open**, then **Share**, then **Delete** on an item.<br>3. Force-close & relaunch app. | Open/Share succeed; deleted item stays gone after restart. | Pass if SQLite state persists across restarts; Fail if deleted record reappears. |
| **TC-FUNC-13** | FR-13 | Light, Dark & System Theme switching | App running on Android light/dark | 1. Open **Settings**.<br>2. Switch **Light** (`#F8FAFC`) → **Dark** (`#0B0F19`) → **System**.<br>3. Navigate all tabs/screens. | Every screen, card, border, and text color updates immediately with high contrast. | Pass if contrast & 60-30-10 tokens apply everywhere; Fail on unreadable text. |
| **TC-FUNC-14** | NFR 4.4 | **3-Tap Usability Rule** audit across primary tools | 1 file (or 2 for Merge) already picked | Count user taps from end of SAF picker to conversion start for: Images→PDF, Merge, Split, Compress, PDF→Images, OCR. | Images→PDF (2–3 taps), Merge (2 taps), Split (3 taps), Compress (3 taps), PDF→Images (3 taps), OCR (3 taps). | Pass if **every** primary tool requires `<= 3` taps after picking files; Fail if `> 3` taps. |
| **TC-FUNC-15** | FR-12 | Live progress indicator updates smoothly | 50-page PDF Compress / Merge | 1. Start conversion.<br>2. Observe progress bar and percentage counter. | Progress bar advances monotonically (`0%` → `100%`) with current page label. | Pass if progress updates continuously; Fail if stuck at 0% until finish. |

---

### B. Boundary, Stress & Low-RAM Device Tests (`TC-PERF-01` to `TC-PERF-06`)

| Test ID | Linked Req | Test Scenario | Test Data / Input | Step-by-Step Execution | Expected Result | Pass/Fail Criteria |
|---|---|---|---|---|---|---|
| **TC-PERF-01** | NFR 4.1 | 20-Image Batch to PDF timing | 20 JPG/PNG photos (2–4 MB each) on mid-range device | 1. Select 20 images.<br>2. Set A4 and tap **Start Conversion**.<br>3. Measure elapsed wall-clock time. | Completes conversion and writes valid 20-page PDF. | Pass if duration `< 10.0 seconds`; Fail if `>= 10.0s` or OOM. |
| **TC-PERF-02** | NFR 4.1 | Merge two 100-page PDFs timing & 60 fps UI | Two 100-page PDFs (~10 MB each) on mid-range device | 1. Queue both 100-page PDFs.<br>2. Start merge.<br>3. Scroll UI / tap Cancel hover while Profile GPU Rendering is active. | Completes 200-page merge smoothly; UI thread stays responsive (`60 fps`, no ANR). | Pass if duration `< 15.0 seconds` and zero ANR/frame-freeze > 100ms; Fail otherwise. |
| **TC-PERF-03** | NFR 4.2, Sec 9 | **300+ Page PDF Compress** on 3 GB RAM device | 320-page scanned/mixed PDF on 3 GB RAM emulator/device | 1. Boot 3 GB RAM AVD (`-memory 3072`).<br>2. Compress 320-page PDF at **Medium**.<br>3. Monitor `adb dumpsys meminfo`. | Processes page-by-page recycling bitmaps; completes cleanly with size reduction. | Pass if **0 crashes / 0 OOM** and valid 320-page output; Fail on crash. |
| **TC-PERF-04** | NFR 4.2, Sec 9 | **300+ Page PDF-to-Images** on 3 GB RAM device | 300-page PDF, format JPG | 1. Run `PDF to Images` on 300-page PDF on 3 GB RAM device. | Exports 300 JPGs one page at a time; peak native heap stays stable. | Pass if all 300 JPGs export with **0 OOM**; Fail if process killed by LMK. |
| **TC-PERF-05** | NFR 4.2, Sec 9 | **300+ Page PDF Split** (`All Pages` & `Range`) | 300-page PDF | 1. Run `Split` (`1-50, 200-300`), then `All Pages` on 3 GB RAM device. | Produces valid extracted PDFs without memory spike. | Pass if 0 crashes and exact page counts match; Fail on OOM. |
| **TC-PERF-06** | Sec 9 | Oversized raw image input (`50+ MP / 25 MB`) | 1 raw `8192×6144` (50.3 MP, 26 MB) JPG | 1. Convert oversized image via **Images to PDF**.<br>2. Inspect output PDF and Logcat memory. | Safely downsamples/embeds without allocating unbounded raw bitmaps. | Pass if output PDF renders cleanly with 0 OOM; Fail on crash. |

---

### C. Negative, Edge-Case & Fault-Tolerance Tests (`TC-NEG-01` to `TC-NEG-08`)

| Test ID | Linked Req | Test Scenario | Test Data / Input | Step-by-Step Execution | Expected Result | Pass/Fail Criteria |
|---|---|---|---|---|---|---|
| **TC-NEG-01** | NFR 4.3, 4.4, Sec 9 | Password-protected PDF in Merge / Split / Compress / PDF→Img | AES-256 encrypted `.pdf` | 1. Attempt Merge, Split, Compress, and PDF→Images with encrypted PDF. | Immediately aborts with exact message `"This PDF is password protected."` | Pass if clear error shown and 0 crashes; Fail on raw stack trace or crash. |
| **TC-NEG-02** | FR-2, NFR 4.3, Sec 9 | Password-protected PDF in Viewer (ephemeral memory check) | Encrypted `.pdf` (password `secret123`) | 1. Open encrypted PDF in Viewer.<br>2. Enter wrong password, then `secret123`.<br>3. Exit Viewer, reopen same PDF.<br>4. Inspect SQLite DB, AsyncStorage, and Logcat. | Prompts locally; wrong password rejected; `secret123` unlocks view; reopening prompts again; 0 occurrences of `secret123` in DB/prefs/logs. | Pass if password is never persisted and wiped on exit; Fail if stored anywhere. |
| **TC-NEG-03** | NFR 4.2, Sec 9 | Corrupted / malformed `.pdf` file | Truncated `.pdf` (invalid header/EOF) | 1. Record SHA-256 of source file.<br>2. Run Split, Merge, Compress, and Viewer on corrupted file. | Shows `"Corrupted PDF file."`; original source file remains present and byte-identical. | Pass if graceful error shown & source SHA-256 unchanged; Fail if source deleted/altered. |
| **TC-NEG-04** | FR-1, NFR 4.2 | Zero-byte empty file input | `empty_0b.pdf` (0 bytes) | 1. Pick 0-byte file in SAF picker. | `useFilePicker` rejects before conversion with `"empty (0 B)"` message and cleans temp file. | Pass if blocked cleanly with user message; Fail if crash or 0-byte queued. |
| **TC-NEG-05** | FR-5, NFR 4.4 | Invalid Split Page Range inputs | 10-page PDF; inputs: `"999-1005"`, `"abc"`, `"5-2"`, `""` | 1. Open Split options on 10-page PDF.<br>2. Test each invalid range and tap **Start Conversion**. | Inline validation blocks conversion and displays clear range bounds/syntax error. | Pass if all 4 invalid inputs are caught inline; Fail if job starts or crashes. |
| **TC-NEG-06** | FR-12, NFR 4.2 | Mid-job cancellation at ~50% on 300-page export | 300-page PDF running Compress / PDF→Images | 1. Start job.<br>2. At ~50% progress, tap **Cancel** and measure stop latency.<br>3. Inspect `outputs/` and `CachesDirectoryPath`. | Worker halts within `<= 1.0 second`; partial outputs & temp files are deleted; source PDF intact. | Pass if stop `<= 1s`, 0 partial files remain, 0 SQLite orphan row; Fail otherwise. |
| **TC-NEG-07** | FR-4 | Merge with fewer than 2 PDFs | 1 PDF selected in Merge PDFs | 1. Pick 1 PDF in Merge.<br>2. Observe **Next: Options** CTA. | CTA stays disabled with hint `"Add at least 1 more PDF to merge."` | Pass if user cannot proceed with 1 PDF; Fail if conversion runs on 1 file. |
| **TC-NEG-08** | FR-9 | Plain Text to PDF with whitespace-only input | `"   \n  "` in Text to PDF | 1. Clear text input / enter spaces only.<br>2. Tap **Start Conversion**. | Displays inline validation `"Enter some text or pick a .txt file to convert."` | Pass if blocked inline; Fail if blank PDF created. |

---

### D. Privacy, Security & Storage Hygiene Tests (`TC-SEC-01` to `TC-SEC-05`)

| Test ID | Linked Req | Test Scenario | Test Data / Input | Step-by-Step Execution | Expected Result | Pass/Fail Criteria |
|---|---|---|---|---|---|---|
| **TC-SEC-01** | NFR 4.3, Sec 9 | Compiled release manifest `INTERNET` permission audit | Release `.aab` / `.apk` & merged `AndroidManifest.xml` | 1. Build release manifest (`./gradlew :app:processReleaseMainManifest`).<br>2. Run `scripts/verify-offline-manifest.sh` and `aapt2 dump permissions`. | `android.permission.INTERNET` and `ACCESS_NETWORK_STATE` are completely absent. | Pass if 0 network permissions found; **Hard Release Blocker** if any present. |
| **TC-SEC-02** | NFR 4.3 | Zero outbound network traffic & zero analytics/ad SDKs | Release APK installed on rooted/proxy-monitored test device | 1. Route device through mitmproxy / tcpdump.<br>2. Launch app and run all 7 tools including OCR. | Zero DNS lookups, zero HTTP/HTTPS packets, zero telemetry/ad SDK classes in APK. | Pass if 0 packets observed; Fail on any network attempt. |
| **TC-SEC-03** | NFR 4.3 | Automatic & cold-start temp cache cleanup (`CachesDirectoryPath`) | Sample PDFs & images across success, error, cancel, and forced-kill flows | 1. List `RNFS.CachesDirectoryPath` (`picked/`, `jobs/`).<br>2. Run 1 successful, 1 corrupted-fail, and 1 cancelled job.<br>3. Leave a synthetic stale file in `picked/`/`jobs/`, cold-start the app, and re-list `picked/`, `jobs/`, and `outputs/`. | Zero leftover temp working files remain after each job (`finally`) or cold launch (`clearStaleTempCaches`), while `outputs/` stays untouched. | Pass if 0 orphan cache files remain and `outputs/` is preserved; Fail if temp copies accumulate. |
| **TC-SEC-04** | FR-11, Sec 7 | SQLite `HistoryItem` schema, privacy opt-out & missing-file resilience | Completed record + `"Don't save history"` toggle + **Clear History** | 1. Toggle **"Don't save history"** on in Settings and run a conversion.<br>2. Re-enable saving, complete a job, and inspect `history_items` via SQLite.<br>3. Delete one output file externally and tap Open/Share; then tap **Clear History**. | Opt-out skips SQLite persistence across restarts; valid rows hold zero PII; missing file shows graceful prompt; **Clear History** purges all rows and internal output copies. | Pass if opt-out, schema, missing-file check, and purge all behave cleanly; Fail on crash or PII leak. |
| **TC-SEC-05** | NFR 4.2 | Original source file immutability check | Source PDFs & JPGs in device `Downloads/` | 1. Compute SHA-256 hashes of all source files.<br>2. Run Compress, Split, Merge, OCR, and a forced-cancel.<br>3. Recompute SHA-256 hashes. | All source file hashes and timestamps remain 100% identical. | Pass if all SHA-256 hashes match; Fail if any original file is altered/deleted. |

---

## 2. Requirements Traceability Matrix (RTM)

Every Functional Requirement (`FR-1`–`FR-13`) and Non-Functional Requirement (`NFR 4.1`–`4.5`) maps to explicit Use Cases and QA Test Cases:

| Requirement | Priority | Description Summary | Linked Use Case(s) | Linked Test Case(s) |
|---|---|---|---|---|
| **FR-1** | High | Pick single/multiple files via system SAF picker | UC-01, UC-02, UC-03, UC-04, UC-05, UC-06, UC-07 | TC-FUNC-01..10, TC-NEG-04 |
| **FR-2** | High | View PDF with page navigation and zoom | UC-08, UC-10 | TC-FUNC-11, TC-NEG-02 |
| **FR-3** | High | Convert JPG/PNG images to PDF (reorder + page size) | UC-01 | TC-FUNC-01, TC-FUNC-02, TC-PERF-01, TC-PERF-06 |
| **FR-4** | High | Merge multiple PDFs with drag-to-reorder | UC-02 | TC-FUNC-03, TC-PERF-02, TC-NEG-07 |
| **FR-5** | High | Split PDF by page range or single pages | UC-03 | TC-FUNC-04, TC-FUNC-05, TC-PERF-05, TC-NEG-05 |
| **FR-6** | Medium | Convert PDF pages to images (PNG/JPG) | UC-04 | TC-FUNC-06, TC-PERF-04 |
| **FR-7** | Medium | Compress PDF with quality levels & before/after size | UC-05 | TC-FUNC-07, TC-PERF-03 |
| **FR-8** | Medium | Offline OCR on image/scanned PDF → `.txt` or searchable PDF | UC-06 | TC-FUNC-08, TC-FUNC-09 |
| **FR-9** | Low | Convert plain text to PDF | UC-07 | TC-FUNC-10, TC-NEG-08 |
| **FR-10** | High | Share or save outputs via system Share Sheet | UC-01..07, UC-10 | TC-FUNC-01, TC-FUNC-12 |
| **FR-11** | Medium | Local history of conversions (open, share, delete) | UC-10 | TC-FUNC-12, TC-SEC-04 |
| **FR-12** | High | Show progress and allow cancelling long operations | UC-01..06, UC-09 | TC-FUNC-15, TC-NEG-06 |
| **FR-13** | Low | Light and dark theme | UC-10 | TC-FUNC-13 |
| **NFR 4.1** | High | Performance (20 imgs < 10s, 2×100 merge < 15s, 60 fps UI) | UC-01, UC-02, UC-09 | TC-PERF-01, TC-PERF-02 |
| **NFR 4.2** | High | Reliability (300-page on 3 GB RAM, originals untouched) | UC-02, UC-04, UC-05, UC-09 | TC-PERF-03..05, TC-NEG-03, TC-SEC-05 |
| **NFR 4.3** | High | Privacy & Security (no INTERNET, temp purge, ephemeral password) | UC-06, UC-08, UC-09 | TC-NEG-02, TC-SEC-01, TC-SEC-02, TC-SEC-03 |
| **NFR 4.4** | High | Usability (`<= 3` taps after picking, clear error messages) | UC-01..08 | TC-FUNC-14, TC-NEG-01, TC-NEG-03, TC-NEG-05 |
| **NFR 4.5** | High | Maintainability (service layer isolated, unit tests, TS strict, ESLint) | All | CI `tsc --noEmit`, `eslint`, `jest` suite |

---

## 3. Go / No-Go Release Sign-Off Gate

A release candidate (`.aab` / `.apk`) is **APPROVED FOR RELEASE (GO)** **only if ALL** of the following mandatory gates pass:

1. **100% High-Priority Functional Pass Rate:** All High-priority tests (`FR-1`, `FR-2`, `FR-3`, `FR-4`, `FR-5`, `FR-10`, `FR-12` across `TC-FUNC-01`..`05`, `TC-FUNC-11`, `TC-FUNC-12`, `TC-FUNC-14`, `TC-FUNC-15`) pass **100%** in Airplane Mode.
2. **100% Privacy & Zero-Network Gate (Zero Exceptions):** `TC-SEC-01` through `TC-SEC-05` pass **100%** — compiled release `AndroidManifest.xml` contains zero `INTERNET` or `ACCESS_NETWORK_STATE` permissions, zero outbound packets occur, and passwords never persist.
3. **Zero Crashes Across SRS Section 9 Test Dataset:** Zero unhandled exceptions, ANRs, or `OutOfMemoryError` crashes across scanned, password-protected, 300+ page, corrupted, and 50+ MP image test assets (`TC-PERF-03`..`06`, `TC-NEG-01`..`06`).
4. **Performance & Multi-Device Benchmark Gate:** `TC-PERF-01` (`< 10s`) and `TC-PERF-02` (`< 15s` at `60 fps`) pass on **at least two physical/emulator devices** (including a 3 GB RAM baseline), with results recorded in `README.md`.
5. **Static & Automated CI Gate:** `tsc --noEmit` (0 errors), `eslint` (0 errors), and all Jest unit/benchmark tests pass on the release commit.

> **NO-GO Trigger:** Any failure in `TC-SEC-01`, `TC-SEC-02`, `TC-NEG-02` (password persistence), `TC-SEC-05` (original file loss), or any crash on the 300+ page / 3 GB RAM corpus automatically blocks release until resolved and re-verified.

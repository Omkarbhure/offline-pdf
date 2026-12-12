# Formal Use Case Specifications — Offline-First PDF Converter

**Baseline:** SRS v1.0 (December 11, 2026) · Platform: Android 8.0+ (API 26+) · Framework: React Native + Kotlin  
**Global Constraint:** All use cases execute 100% locally on the device in Airplane Mode with zero `INTERNET` permission and zero remote servers.

---

## UC-01: Convert Multiple Images (JPG/PNG) to a Single PDF with Custom Reordering & Page Size

* **Use Case ID:** `UC-01`
* **Title:** Convert Multiple Images (JPG/PNG) to a Single PDF with Custom Reordering & Page Size
* **Linked Requirements:** `FR-1`, `FR-3`, `FR-10`, `FR-12`, `NFR 4.1`, `NFR 4.4`
* **Actor:** End User (Student / Professional)
* **Preconditions:**
  1. App is installed on Android 8.0+ (API 26+) with at least 3 GB RAM.
  2. One or more `.jpg` / `.jpeg` / `.png` images exist on local device storage.
  3. Device may be offline (Airplane Mode enabled).
* **Main Success Scenario:**
  1. User opens `HomeScreen` and taps the **Images to PDF** tool card.
  2. On `FileSelectionScreen`, user taps **Tap to Select from Storage**, invoking Android Storage Access Framework (SAF) via `react-native-document-picker` (`allowMultiSelection: true`).
  3. User picks 2 or more JPG/PNG images; `useFilePicker` copies them into `RNFS.CachesDirectoryPath/picked/` without altering original files.
  4. User drags rows via `ReorderableFileList` (or taps Move Up/Down arrows) to arrange image order, then taps **Next: Options** *(Tap 1 post-pick)*.
  5. On `ToolOptionsScreen`, user selects a Page Size (`A4`, `Letter`, or `Fit to Image`) *(Tap 2 post-pick)* and taps **Start Conversion** *(Tap 3 post-pick)*.
  6. `pdfService.imagesToPdf` embeds images sequentially one page at a time, updating progress (`0%–100%`) on `ProgressResultScreen`.
  7. Upon completion, the primary CTA morphs to Emerald Green (`#10B981`), the conversion is recorded in SQLite via `historyService`, and temporary picked copies in cache are deleted.
  8. User taps **Share** or **Save** (`FR-10`) to export via Android `FileProvider` and the system Share Sheet.
* **Alternative / Exception Flows:**
  * **A1 (Remove File):** In Step 4, user taps the `48dp` remove (`×`) button on an image; `useFilePicker` removes it from Zustand and unlinks its temp cache copy.
  * **E1 (Oversized / Unreadable Image):** If an image fails decoding or is 0 bytes, `useFilePicker` or `pdfService` aborts cleanly, displays a clear error banner, cleans up temp files in `finally`, and leaves original device images untouched.
  * **E2 (User Cancels Mid-Run):** User taps **Cancel** (`UC-09`); `AbortController` halts embedding and deletes any staging PDF.
* **Postconditions:**
  * A single valid `.pdf` file containing all ordered images is saved in `outputs/` (or exported via Share Sheet) and logged as an `IMAGES_TO_PDF` `HistoryItem` in SQLite.
  * Original images remain unmodified; temp cache files are purged.

---

## UC-02: Merge Multiple PDFs with Drag-to-Reorder

* **Use Case ID:** `UC-02`
* **Title:** Merge Multiple PDFs with Drag-to-Reorder
* **Linked Requirements:** `FR-1`, `FR-4`, `FR-10`, `FR-12`, `NFR 4.1`, `NFR 4.2`
* **Actor:** End User
* **Preconditions:**
  1. Two or more unencrypted `.pdf` files exist in device storage.
* **Main Success Scenario:**
  1. User selects **Merge PDFs** on `HomeScreen`.
  2. User selects 2 or more PDF files through the SAF picker (`FR-1`).
  3. User drags files in `ReorderableFileList` to define the final merge order (e.g., placing `Cover.pdf` before `Body.pdf`).
  4. User taps **Next: Options** *(Tap 1 post-pick)*, reviews the **Merge Order Confirmation** list on `ToolOptionsScreen`, and taps **Start Conversion** *(Tap 2 post-pick)*.
  5. `pdfService.mergePdfs` loads **one source PDF at a time**, copies its pages sequentially into the destination document, releases the source reference for garbage collection, and emits progress updates.
  6. Output PDF is written atomically to `outputs/`, logged to SQLite (`MERGE_PDF`), and ready for **Open in Viewer**, **Save**, or **Share**.
* **Alternative / Exception Flows:**
  * **A1 (Fewer than 2 PDFs):** **Next: Options** stays disabled with inline hint `"Add at least 1 more PDF to merge."` until >= 2 PDFs are queued.
  * **E1 (Encrypted Source PDF):** If any selected PDF requires a password, `mergePdfs` throws `"This PDF is password protected."`, aborts safely, deletes partial staging files, and preserves all source files.
  * **E2 (Corrupted Source PDF):** Throws `"Corrupted PDF file."` and cleans temp files in `finally`.
* **Postconditions:**
  * A single merged PDF containing all pages in user-specified order is saved locally and recorded in SQLite History; temp cache is empty.

---

## UC-03: Split a PDF by Custom Page Range or Single Pages

* **Use Case ID:** `UC-03`
* **Title:** Split a PDF by Custom Page Range or Single Pages
* **Linked Requirements:** `FR-1`, `FR-5`, `FR-10`, `FR-12`
* **Actor:** End User
* **Preconditions:**
  1. At least one valid multi-page `.pdf` file exists on the device.
* **Main Success Scenario:**
  1. User selects **Split PDF** on `HomeScreen` and picks a source PDF via SAF.
  2. User taps **Next: Options** *(Tap 1 post-pick)*.
  3. On `ToolOptionsScreen`, user chooses **Page Range** (default) and enters a range expression such as `"1-3, 5"` *(Tap 2 post-pick)*, or selects **All Pages** to burst every page into individual PDFs.
  4. User taps **Start Conversion** *(Tap 3 post-pick)*.
  5. `pdfService.splitPdf` validates syntax and page bounds via `parsePageRange`, extracts the requested pages sequentially, and saves the output PDF(s).
  6. Completed screen displays the resulting file(s), logs to SQLite (`SPLIT_PDF`), and exposes **Open**, **Save**, and **Share**.
* **Alternative / Exception Flows:**
  * **E1 (Invalid Range Syntax / Out-of-Bounds):** If input is `"abc"` or `"999-1005"` on a 10-page PDF, `ToolOptionsScreen` / `parsePageRange` rejects the input inline (`"Enter a valid page range such as '1-3, 5'."` or `"Range '999-1005' is out of bounds (1-10)."`) without crashing or mutating the original PDF.
  * **E2 (Password-Protected PDF):** Displays `"This PDF is password protected."` cleanly.
* **Postconditions:**
  * Extracted range PDF or individual single-page PDFs are saved locally; source PDF is untouched; temp staging files are removed.

---

## UC-04: Export PDF Pages to High-Resolution Images via Native PdfRenderer

* **Use Case ID:** `UC-04`
* **Title:** Export PDF Pages to High-Resolution Images via Native `PdfRenderer`
* **Linked Requirements:** `FR-1`, `FR-6`, `FR-10`, `FR-12`, `NFR 4.2`
* **Actor:** End User
* **Preconditions:**
  1. A valid `.pdf` file exists on device storage.
* **Main Success Scenario:**
  1. User taps **PDF to Images** on `HomeScreen` and selects a PDF via SAF.
  2. User taps **Next: Options** *(Tap 1 post-pick)*, chooses **PNG** or **JPG** *(Tap 2 post-pick)*, and taps **Start Conversion** *(Tap 3 post-pick)*.
  3. `nativePdfBridge.renderPdfToImages` invokes Kotlin `PdfRendererModule` on a background executor thread.
  4. For each page index `0..pageCount-1`, Kotlin opens `PdfRenderer.Page`, renders into a bounded `Bitmap`, compresses to PNG/JPG directly to disk, and immediately calls `bitmap.recycle()` and `page.close()` inside a `finally` block.
  5. Progress events (`onPdfProgress`) update the UI bar smoothly at 60 fps.
  6. On completion, user can preview, save, or share the generated images; job is logged as `PDF_TO_IMAGES`.
* **Alternative / Exception Flows:**
  * **E1 (Encrypted PDF):** `PdfRenderer` throws `SecurityException`, mapped to `"This PDF is password protected."`
  * **E2 (Low-Memory Guard):** On 300+ page PDFs on 3 GB RAM devices, max bitmap edge capping (`1800px`) and per-page `bitmap.recycle()` prevent `OutOfMemoryError`.
  * **E3 (Cancelled Mid-Export):** `@Volatile isCancelled` stops before the next page and deletes all partially exported images.
* **Postconditions:**
  * One PNG/JPG per page is saved in `outputs/`; native descriptors and bitmaps are closed/recycled; temp cache is cleared.

---

## UC-05: Compress a Large PDF with Quality Selection & Before/After Size Verification

* **Use Case ID:** `UC-05`
* **Title:** Compress a Large PDF with Quality Selection & Before/After Size Verification
* **Linked Requirements:** `FR-1`, `FR-7`, `FR-10`, `FR-12`, `NFR 4.2`, `NFR 4.4`
* **Actor:** End User
* **Preconditions:**
  1. A `.pdf` file (e.g., scanned or image-heavy document) is available on device storage.
* **Main Success Scenario:**
  1. User taps **Compress PDF** on `HomeScreen` and picks the target PDF via SAF.
  2. User taps **Next: Options** *(Tap 1 post-pick)*.
  3. User selects compression quality (**Low** = 80% JPEG, **Medium** = 60% JPEG, or **High** = 35% JPEG) *(Tap 2 post-pick)* and taps **Start Conversion** *(Tap 3 post-pick)*.
  4. Kotlin `PdfCompressorModule` renders each page via `PdfRenderer`, downsamples according to the selected tier, re-encodes as JPEG, writes onto a streaming `android.graphics.pdf.PdfDocument` page, and recycles bitmaps immediately.
  5. `ProgressResultScreen` transitions to Emerald Green (`#10B981`), displays **Before vs. After size** (e.g., `18.4 MB → 4.6 MB · 75% saved`), and logs `COMPRESS_PDF` to SQLite History.
  6. User taps **Open in Viewer**, **Save**, or **Share**.
* **Alternative / Exception Flows:**
  * **A1 (Already-Optimal PDF):** If `compressedSizeBytes >= originalSizeBytes`, UI notifies the user that the PDF is already compact and offers to keep the original size.
  * **E1 (Corrupted / Encrypted PDF):** Rejects with typed error (`"This PDF is password protected."` or `"Corrupted PDF file."`) and deletes any incomplete output file.
* **Postconditions:**
  * Compressed PDF is saved locally; original PDF remains unmodified; all bitmaps/streams are closed and temp cache is cleaned.

---

## UC-06: Run Offline OCR on Scanned PDF/Image and Export Text or Searchable PDF

* **Use Case ID:** `UC-06`
* **Title:** Run Offline OCR on Scanned PDF/Image and Export Text or Searchable PDF
* **Linked Requirements:** `FR-1`, `FR-8`, `FR-10`, `FR-12`, `NFR 4.3`
* **Actor:** End User
* **Preconditions:**
  1. A scanned PDF or JPG/PNG image containing printed text is available locally.
  2. ML Kit OCR model is bundled in the APK (`com.google.mlkit.vision.DEPENDENCIES="ocr"`).
* **Main Success Scenario:**
  1. User taps **OCR Text Extract** on `HomeScreen` and picks a scanned PDF or image via SAF.
  2. User taps **Next: Options** *(Tap 1 post-pick)*, chooses **Plain Text (.txt)** or **Searchable PDF** *(Tap 2 post-pick)*, and taps **Start Conversion** *(Tap 3 post-pick)*.
  3. If the input is a PDF, `ocrService` renders one page at a time to a temporary image (`PdfRendererModule`), runs `@react-native-ml-kit/text-recognition` completely on-device, and deletes the temporary page image immediately before advancing to the next page.
  4. For **Plain Text (.txt)**, recognized text is written to a `.txt` output file. For **Searchable PDF**, recognized text blocks are overlaid as an invisible aligned text layer onto each page via `pdf-lib`.
  5. Result screen allows viewing, copying/sharing `.txt` or opening the searchable `.pdf`, and logs `OCR_EXTRACT` to SQLite.
* **Alternative / Exception Flows:**
  * **A1 (No Text Detected):** Completes gracefully with an informational message (`"No readable text detected in document."`).
  * **E1 (Cancelled Mid-OCR):** Halts before the next page and deletes all temporary rendered page images.
* **Postconditions:**
  * `.txt` or searchable `.pdf` output is saved locally with zero network calls; all intermediate page bitmaps/images are deleted.

---

## UC-07: Convert Plain Text to PDF

* **Use Case ID:** `UC-07`
* **Title:** Convert Plain Text to PDF
* **Linked Requirements:** `FR-1`, `FR-9`, `FR-10`
* **Actor:** End User
* **Preconditions:**
  1. User has a `.txt` file on device storage OR wishes to type/paste plain text directly.
* **Main Success Scenario:**
  1. User selects **Text to PDF** on `HomeScreen`.
  2. User either picks a `.txt` file via SAF and taps **Next: Options**, OR taps **Type or Paste Plain Text Directly**.
  3. On `ToolOptionsScreen`, user selects Page Size (`A4` or `Letter`), edits/confirms the Document Title and Text Content, and taps **Start Conversion**.
  4. `pdfService.textToPdf` word-wraps paragraphs, draws the title and body text using embedded `StandardFonts.Helvetica` / `HelveticaBold`, paginates automatically, and writes the `.pdf` output.
  5. Output is logged (`TEXT_TO_PDF`) in SQLite History and ready to open or share.
* **Alternative / Exception Flows:**
  * **E1 (Blank Text):** Inline validation displays `"Enter some text or pick a .txt file to convert."` before starting conversion.
* **Postconditions:**
  * A cleanly paginated PDF is saved in `outputs/` and recorded in local history.

---

## UC-08: View Encrypted/Password-Protected PDF Offline

* **Use Case ID:** `UC-08`
* **Title:** View Encrypted/Password-Protected PDF Offline
* **Linked Requirements:** `FR-2`, `NFR 4.3`, `NFR 4.4`
* **Actor:** End User
* **Preconditions:**
  1. User opens an encrypted/password-protected `.pdf` in `PdfViewerScreen` (from History, Result screen, or viewer entry).
* **Main Success Scenario:**
  1. `PdfViewerScreen` loads the local file via `react-native-pdf`.
  2. `react-native-pdf` fires a password-required error (`"Password required or incorrect password"`).
  3. Viewer catches the error and renders a local **Password Prompt Modal** displaying `"This PDF is password protected."` with an empty masked password field (held strictly in local React component `useState`, never in Zustand persist, SQLite, or logs).
  4. User enters the password and taps **Unlock**.
  5. `react-native-pdf` decrypts and renders the PDF locally; user navigates pages (`Page X of Y`) and pinches to zoom (`FR-2`).
  6. When the user exits `PdfViewerScreen`, component unmount clears the password state from volatile memory.
* **Alternative / Exception Flows:**
  * **E1 (Incorrect Password):** Viewer keeps the modal open with `"Incorrect password. Please try again."` without crashing.
  * **A1 (User Cancels Prompt):** Closes modal and navigates back safely without leaving partial state.
* **Postconditions:**
  * User views the encrypted PDF offline; password is never written to persistent storage and is wiped from RAM on screen exit.

---

## UC-09: Cancel an Active Long-Running Operation Mid-Execution

* **Use Case ID:** `UC-09`
* **Title:** Cancel an Active Long-Running Operation Mid-Execution
* **Linked Requirements:** `FR-12`, `NFR 4.1`, `NFR 4.2`, `NFR 4.3`
* **Actor:** End User
* **Preconditions:**
  1. A multi-page conversion (e.g., 300-page PDF compression, merge, split, or OCR) is currently running on `ProgressResultScreen` (UI responsive at 60 fps).
* **Main Success Scenario:**
  1. User observes the live Trust Blue (`#2563EB`) progress bar and page counter.
  2. User taps the `48dp` **Cancel** button (`FR-12`).
  3. App immediately invokes `AbortController.abort()` (for JS `pdf-lib` tasks) and `nativePdfBridge.cancelCurrentJob()` (setting `@Volatile isCancelled = true` in Kotlin / locked flag in Swift).
  4. Active worker terminates within `<= 1 second` before starting the next page, deletes any partial output file and `cacheDir/jobs/` staging artifacts in `finally`, and transitions `useAppStore.job.status` to `'cancelled'`.
  5. UI displays `"Operation cancelled."` with an option to return cleanly.
* **Alternative / Exception Flows:**
  * **A1 (Job Completes Simultaneously):** If the final write already finished before cancellation arrived, result is presented normally without corrupting state.
* **Postconditions:**
  * Background thread/task is stopped; zero partial or corrupted outputs remain; original source files are completely untouched; no incomplete entry is added to SQLite History.

---

## UC-10: Manage Conversion History (Open, Share, Delete) & Switch Light/Dark Theme

* **Use Case ID:** `UC-10`
* **Title:** Manage Conversion History (Open, Share, Delete) & Switch Light/Dark Theme
* **Linked Requirements:** `FR-10`, `FR-11`, `FR-13`
* **Actor:** End User
* **Preconditions:**
  1. One or more conversions have been completed and persisted in SQLite (`history_items`).
* **Main Success Scenario:**
  1. User switches to the **History** bottom tab (`FR-11`).
  2. `HistoryScreen` displays `HistoryItem` entries sorted newest-first (`operationType`, `inputNames`, `outputSizeBytes`, `createdAt`).
  3. User taps an item's **Open** action → launches `PdfViewerScreen` offline (`FR-2`).
  4. User taps **Share** → exports the output via Android `FileProvider` and the system Share Sheet (`FR-10`).
  5. User taps **Delete** on an entry → `historyService.deleteHistoryItem(id)` removes the SQLite row and deletes the managed output file (if stored in app `outputs/`).
  6. User navigates to the **Settings** tab and toggles Appearance between **Light** (`#F8FAFC`), **Dark** (`#0B0F19`), and **System** (`FR-13`); all screens update immediately via `useAppStore` + `useTheme`.
* **Alternative / Exception Flows:**
  * **A1 (External Output File Missing):** If the user moved/deleted an output file outside the app, tapping **Open** or **Share** shows a clear message (`"Output file no longer exists on device."`) and offers to remove the stale History entry without crashing.
* **Postconditions:**
  * History database and app storage remain consistent; selected theme applies uniformly across Light and Dark palettes.

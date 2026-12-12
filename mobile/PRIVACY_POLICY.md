# Privacy Policy — OfflinePDF (Offline-First PDF Converter)

**Effective Date:** December 11, 2026  
**Applies To:** OfflinePDF for Android and iOS

## 1. Summary: Zero Data Collection
OfflinePDF is built on a strict **100% offline-first** architecture. We do not operate backend servers, we do not require user accounts, and we **do not collect, transmit, store, sell, or share any personal data or documents**.

## 2. How Your Files Are Processed
All document features run entirely on your own device using local CPU, memory, and on-device frameworks:
* **PDF Viewing, Merging, Splitting, Text & Annotations:** Processed locally on-device.
* **PDF Compression & PDF-to-Image Rendering:** Processed locally via native Android (`PdfRenderer` / `PdfDocument`) and iOS (`PDFKit` / `CoreGraphics`) APIs.
* **Optical Character Recognition (OCR):** Powered by bundled on-device Google ML Kit Text Recognition (`com.google.mlkit.vision.DEPENDENCIES="ocr"`). No images or text are sent to cloud servers.
* **Word & Excel to PDF Conversion:** Parsed locally on-device and rendered offline.
* **Digital Signatures:** Drawn and flattened locally onto your PDF. If you choose to save a reusable signature, it is stored locally in app-private encrypted storage and never synced to any cloud.

## 3. Technical Proof of Zero Network Transmission
* **No Internet Permission (Android):** Our Android release manifest explicitly removes `android.permission.INTERNET` and `android.permission.ACCESS_NETWORK_STATE` (`tools:node="remove"`), making network communication technically impossible at the operating system level.
* **No Analytics or Advertising SDKs:** OfflinePDF contains zero telemetry, zero crash-reporting trackers, and zero third-party ad networks.

## 4. Password-Protected PDFs
When you open or process an encrypted PDF, the app prompts you for the password locally:
* Your password is held **strictly in volatile device memory (RAM)** only while the file is active.
* Passwords are **never written** to SQLite, device storage, preferences, or logs, and are wiped immediately when you close the screen or finish the task.

## 5. Temporary Cache & Local History
* **Temporary Files:** Any temporary working copies created in the app cache during conversion are deleted automatically immediately after each operation completes, fails, or is cancelled. You can also purge all temporary cache manually at any time in **Settings → Clear Temp Cache**.
* **Local Conversion History:** The History tab stores only local file metadata (operation type, input filenames, output file path, file size, and timestamp) inside a local on-device SQLite database so you can reopen, share, or delete your converted files. Deleting an item removes it permanently from your device.
* **File Access (SAF):** On Android, files are accessed strictly via the system Storage Access Framework (SAF) only when you select them.

## 6. Children's Privacy
OfflinePDF collects no personal information from anyone, including children under 13.

## 7. Changes & Contact
If this Privacy Policy is updated for future offline features, the updated version will be published in the repository and bundled directly inside the app's Settings screen. For support or privacy questions, contact the maintainer via the official repository support channel listed on the app store page.

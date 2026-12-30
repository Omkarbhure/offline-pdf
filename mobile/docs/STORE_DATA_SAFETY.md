# Store Privacy Compliance: Google Play Data Safety & Apple App Privacy

This document contains the exact answers for the **Google Play Console Data Safety Form**, **Apple App Store Connect App Privacy Questionnaire**, and **Play Store Permissions Justification** aligned strictly with the app's zero-network architecture (`android.permission.INTERNET` stripped via `tools:node="remove"`).

---

## 1. Google Play Console — Data Safety Form

### Overview Questions
| Prompt | Exact Answer | Rationale |
|---|---|---|
| Does your app collect or share any of the required user data types? | **No** | All PDF, image, text, compression, and OCR operations execute 100% on-device. Zero network permission exists in the merged manifest. |
| Is all of the user data collected by your app encrypted in transit? | **Not applicable (No data collected)** | The app never transmits any data off the device. |
| Do you provide a way for users to request that their data is deleted? | **Not applicable (No data collected)** | No accounts, cloud storage, or remote logs exist. Users can also clear local SQLite history (**Clear History**) or enable **"Don't save history"** in Settings, and stale temp caches purge automatically on cold start. |

### Data Types Breakdown
* **Personal info** (Name, Email, User IDs, Phone, etc.): **Not collected / Not shared**
* **Financial info**: **Not collected / Not shared**
* **Photos and videos**: **Not collected / Not shared** *(User-selected images are read locally via SAF for on-device conversion and never leave the device.)*
* **Files and docs**: **Not collected / Not shared** *(User-selected PDFs, JPG/PNG images, and TXT files are processed strictly on-device.)*
* **App activity / Crash logs / Diagnostics / Device IDs**: **Not collected / Not shared** *(Zero analytics, crash-reporting, or ad SDKs are bundled.)*

### Security & Privacy Badges
* **Privacy Policy URL**: Host `PRIVACY_POLICY.md` via GitHub Pages (e.g., `https://<org>.github.io/offline-pdf-converter/privacy-policy`) and enter that URL in Play Console → App content → Privacy policy.
* **Independent Security Review**: Optional (N/A unless requested).

---

## 2. Apple App Store Connect — App Privacy Questionnaire

### Privacy Nutrition Label Selection
1. **Do you or your third-party partners collect data from this app?**
   - Answer: **No, we do not collect data from this app.**
2. **Resulting App Store Privacy Label**:
   - **Data Not Collected** — *"The developer does not collect any data from this app."*
3. **App Tracking Transparency (ATT)**:
   - Not required (`NSUserTrackingUsageDescription` omitted; zero IDFA usage, zero cross-app tracking, zero ad networks).
4. **iOS `Info.plist` Usage Descriptions**:
   - `UIFileSharingEnabled` / `LSSupportsOpeningDocumentsInPlace`: Enabled for user-controlled Files app access.

---

## 3. Google Play Permissions & Storage Policy Justification

### Network & Background Permissions (Explicitly Removed)
* `android.permission.INTERNET`: **Removed** via `tools:node="remove"` in `AndroidManifest.xml`.
* `android.permission.ACCESS_NETWORK_STATE`: **Removed** via `tools:node="remove"` in `AndroidManifest.xml`.
* `android.permission.ACCESS_WIFI_STATE`: **Removed** via `tools:node="remove"` in `AndroidManifest.xml`.
* `android.permission.DOWNLOAD_WITHOUT_NOTIFICATION`: **Removed** via `tools:node="remove"` in `AndroidManifest.xml`.
* `android.permission.WAKE_LOCK`: **Removed** via `tools:node="remove"` in `AndroidManifest.xml`.

### Storage Access Justification (Reviewer Note)
> **Copy/Paste for Google Play App Content / Reviewer Notes:**
>
> OfflinePDF does **not** request `MANAGE_EXTERNAL_STORAGE` (All Files Access).
>
> All document picking and saving on Android 10+ (API 29+) uses the system **Android Storage Access Framework (SAF)** (`ACTION_OPEN_DOCUMENT` to read, `ACTION_CREATE_DOCUMENT` to save outputs, and `FileProvider` `content://` URIs confined to `files/outputs/` for the system Share Sheet). The app only accesses specific files explicitly selected by the user through the Android system picker.
>
> `READ_EXTERNAL_STORAGE` (`android:maxSdkVersion="32"`) and `WRITE_EXTERNAL_STORAGE` (`android:maxSdkVersion="28"`) are strictly capped to legacy devices for backwards compatibility and are never requested on Android 13+ (API 33+).
>
> Furthermore, `android.permission.INTERNET`, `ACCESS_NETWORK_STATE`, and `ACCESS_WIFI_STATE` are explicitly stripped at manifest merge time (`tools:node="remove"`). Every feature—including PDF viewing, images-to-PDF, merging, splitting, compression, PDF-to-images, text-to-PDF, and bundled ML Kit on-device OCR—works 100% offline on the device.

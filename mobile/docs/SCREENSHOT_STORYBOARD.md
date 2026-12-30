# Store Screenshot Storyboard & App Icon Design Brief

Visual Identity: **60% Cool Alabaster (`#F8FAFC`) / Deep Obsidian (`#0B0F19`) · 30% Pure White (`#FFFFFF`) · 10% Trust Blue (`#2563EB`) & Emerald Green (`#10B981`)**.

---

## 1. 6-Slide Store Screenshot Storyboard (Android 1080×1920 & iOS 1290×2796)

### Slide 1 — Hero Privacy & Speed
* **Background:** Trust Blue (`#2563EB`) top gradient fading into Cool Alabaster (`#F8FAFC`).
* **Headline:** `Convert PDFs 100% Offline`
* **Sub-caption:** `Files Never Leave Your Phone — Zero Internet Permission`
* **UI Screen State:** `HomeScreen` showing the 2-column tool grid and the Emerald Green (`#10B981`) `"Offline & Private"` status badge highlighted at the top-right.
* **Visual Callouts:**
  - Floating Emerald pill badge: `"0 Network Permissions"`
  - Subtle dashed connector pointing to `"Images to PDF"` and `"Merge PDFs"` cards.

### Slide 2 — 3-Tap Conversion & Drag Reorder
* **Background:** Cool Alabaster (`#F8FAFC`) with crisp `#E2E8F0` accent grid.
* **Headline:** `Merge & Reorder in 3 Taps`
* **Sub-caption:** `Combine PDFs or JPG/PNG Photos Instantly On-Device`
* **UI Screen State:** `FileSelectionScreen` populated with 3 files (`Invoice_Q4.pdf`, `Receipt_Scan.jpg`, `Contract_Signed.pdf`) showing type pills, sizes, and active drag-to-reorder handle + sticky bottom Trust Blue `"Next: Options"` CTA.
* **Visual Callouts:**
  - Numbered 1–2–3 step pill callout: `Pick → Order → Convert`
  - Arrow pointing to the `48dp` sticky thumb-zone button.

### Slide 3 — On-Device OCR & Searchable PDFs
* **Background:** Soft Ice Blue (`#EFF6FF`) card backdrop with Deep Slate (`#0F172A`) typography.
* **Headline:** `Extract Text with Offline OCR`
* **Sub-caption:** `Turn Scans into Editable .TXT or Searchable PDFs`
* **UI Screen State:** `ToolOptionsScreen` with `OCR Text Extract` active and `"Searchable PDF"` radio card selected in Trust Blue (`#2563EB`), paired with an inset snippet of extracted text.
* **Visual Callouts:**
  - Pill badge: `"Bundled ML Kit · Works in Airplane Mode"`

### Slide 4 — Local Compression & Size Savings
* **Background:** Emerald Green (`#10B981`) accent glow over Cool Alabaster (`#F8FAFC`).
* **Headline:** `Shrink Heavy PDFs by up to 75% Locally`
* **Sub-caption:** `Choose Low, Medium, or High Compression with Live Savings`
* **UI Screen State:** `ProgressResultScreen` in **Completed State** showing the morphed Emerald Green (`#10B981`) badge, before/after comparison (`18.4 MB → 4.6 MB · 75% Saved`), and `Open in Viewer`, `Save` (SAF `ACTION_CREATE_DOCUMENT`), and `Share` (`FileProvider`) buttons.
* **Visual Callouts:**
  - Highlighted Emerald stat pill: `18.4 MB → 4.6 MB (-75%)`

### Slide 5 — Offline PDF Viewer & Volatile Password Lock
* **Background:** Cool Alabaster (`#F8FAFC`) with Trust Blue (`#2563EB`) frame.
* **Headline:** `Read & Unlock Encrypted PDFs Offline`
* **Sub-caption:** `Smooth Pinch-to-Zoom Viewing with Memory-Only Password Prompts`
* **UI Screen State:** `PdfViewerScreen` displaying a document page with the page counter badge (`Page 3 of 12`) and an inset callout of the local password modal noting passwords stay strictly in volatile RAM.
* **Visual Callouts:**
  - Pill badge: `"Volatile RAM Password · Never Saved"`

### Slide 6 — History Privacy Controls & Dark Mode
* **Background:** Deep Obsidian (`#0B0F19`) Dark Mode showcase (`FR-13`).
* **Headline:** `Full History Privacy & Dark Mode`
* **Sub-caption:** `Pause History Anytime, Clear Records in One Tap, or Use Dark Mode`
* **UI Screen State:** Split showcase featuring `HistoryScreen` in Dark Mode (`#161B26` cards, `Clear History`, Open/Share/Delete actions) alongside `SettingsScreen` showing Dark Theme + `"Don't save history"` + `0 Network Permissions` verified badge.
* **Visual Callouts:**
  - Pill badge: `"3 GB RAM Safe · Auto Cache Purge"`

---

## 2. App Icon Design Brief

* **Deliverables:**
  - **Android Adaptive Icon:** `512×512 px` Play Store high-res icon + `108×108 dp` adaptive foreground (`72×72 dp` safe zone) & solid background layer.
  - **iOS App Store Icon:** `1024×1024 px` flat opaque PNG (no alpha channel, no pre-baked rounded corners; iOS applies the squircle mask).
* **Color Specification:**
  - **Background Layer:** Solid Trust Blue (`#2563EB`) with subtle top-left radial highlight (`#3B82F6` at 25% opacity) for depth without busy gradients.
  - **Foreground Geometry:**
    - A crisp Pure White (`#FFFFFF`) document silhouette with a folded top-right corner (`2px` subtle shadow in `#1D4ED8`).
    - Inside the document, 3 horizontal rounded bars (`#EFF6FF` / `#CBD5E1`) representing clean structured pages, overlaid at the bottom-right corner by a circular Emerald Green (`#10B981`) shield-check or conversion arrow badge (`#FFFFFF` stroke) symbolizing **Verified Offline & Complete**.
* **Legibility Check:** Verify silhouette clarity down to `48×48 px` launcher size and monochrome Android themed-icon compatibility (`monochrome` layer vector).

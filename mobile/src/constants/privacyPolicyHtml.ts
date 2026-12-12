/**
 * Self-contained offline Privacy Policy sections and HTML representation
 * embedded directly in SettingsScreen so users can review privacy guarantees
 * with zero network access.
 */
export interface PrivacySection {
  heading: string;
  body: string;
}

export const PRIVACY_POLICY_EFFECTIVE_DATE = 'December 11, 2026';

export const PRIVACY_POLICY_SECTIONS: PrivacySection[] = [
  {
    heading: '1. Zero Data Collection',
    body: 'OfflinePDF runs 100% offline on your device. There are no user accounts, no cloud servers, no analytics SDKs, and no advertising trackers. Zero bytes leave your phone.',
  },
  {
    heading: '2. 100% On-Device Processing',
    body: 'All PDF conversions, merging, splitting, compression, Office (.docx/.xlsx) rendering, digital signatures, and bundled ML Kit OCR text extraction execute strictly locally on your device.',
  },
  {
    heading: '3. No INTERNET Permission',
    body: 'The Android release build explicitly removes android.permission.INTERNET and ACCESS_NETWORK_STATE at manifest merge time, making network transmission impossible at the OS level.',
  },
  {
    heading: '4. Password-Protected PDFs',
    body: 'Passwords entered for encrypted PDFs are held strictly in volatile RAM during viewing/processing and wiped immediately on close. Passwords are never saved to disk or logs.',
  },
  {
    heading: '5. Automatic Temp Cache Purge',
    body: 'Temporary cache files created during conversions are deleted automatically after every operation (whether completed, failed, or cancelled). History metadata stays strictly in local SQLite.',
  },
];

export const PRIVACY_POLICY_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>OfflinePDF Privacy Policy</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0F172A; background: #F8FAFC; padding: 20px; line-height: 1.6; }
  h1 { font-size: 20px; margin-bottom: 4px; }
  h2 { font-size: 15px; margin-top: 18px; color: #2563EB; }
  p { font-size: 14px; color: #334155; }
  .badge { display: inline-block; background: #ECFDF5; color: #059669; font-weight: 700; font-size: 12px; padding: 4px 10px; border-radius: 999px; margin-bottom: 12px; }
</style>
</head>
<body>
  <div class="badge">100% Offline · Zero Internet Permission</div>
  <h1>OfflinePDF Privacy Policy</h1>
  <p><strong>Effective Date:</strong> ${PRIVACY_POLICY_EFFECTIVE_DATE}</p>
  ${PRIVACY_POLICY_SECTIONS.map(
    (section) => `<h2>${section.heading}</h2><p>${section.body}</p>`,
  ).join('\n  ')}
</body>
</html>`;

describe('Offline-First PDF Converter E2E Flows', () => {
  beforeAll(async () => {
    await device.launchApp({ newInstance: true, delete: true });
  });

  beforeEach(async () => {
    await device.reloadReactNative();
  });

  describe('Core Tasks (<= 3 Taps After File Selection)', () => {
    it('completes Images to PDF in 3 taps or fewer after picking images', async () => {
      await expect(element(by.text('Offline & Private'))).toBeVisible();

      await element(by.text('Images to PDF')).tap();
      await element(by.id('saf-picker-trigger')).tap();
      // Fixture pre-loads 3 JPG images in debug/E2E SAF mock
      await expect(element(by.id('selected-file-0'))).toBeVisible();

      // Tap 1: Next: Options -> Tap 2: Select A4 -> Tap 3: Start Conversion
      await element(by.label('Next: Options')).tap();
      await element(by.text('A4')).tap();
      await element(by.label('Start Conversion')).tap();

      await waitFor(element(by.id('result-download-cta')))
        .toBeVisible()
        .withTimeout(15000);
      await expect(element(by.id('result-open-viewer'))).toBeVisible();
      await expect(element(by.id('result-share'))).toBeVisible();
    });

    it('completes Merge PDFs in 2 taps after picking PDFs', async () => {
      await element(by.text('Merge PDFs')).tap();
      await element(by.id('saf-picker-trigger')).tap();
      await expect(element(by.id('selected-file-0'))).toBeVisible();
      await expect(element(by.id('selected-file-1'))).toBeVisible();

      // Tap 1: Next: Options -> Tap 2: Start Conversion
      await element(by.label('Next: Options')).tap();
      await element(by.label('Start Conversion')).tap();

      await waitFor(element(by.id('result-download-cta')))
        .toBeVisible()
        .withTimeout(20000);
    });

    it('completes Split PDF by range in 3 taps after picking a PDF', async () => {
      await element(by.text('Split PDF')).tap();
      await element(by.id('saf-picker-trigger')).tap();
      await expect(element(by.id('selected-file-0'))).toBeVisible();

      // Tap 1: Next: Options -> Tap 2: Page Range input -> Tap 3: Start Conversion
      await element(by.label('Next: Options')).tap();
      await element(by.id('split-range-input')).replaceText('1-3, 5');
      await element(by.label('Start Conversion')).tap();

      await waitFor(element(by.id('result-download-cta')))
        .toBeVisible()
        .withTimeout(15000);
    });

    it('completes Compress PDF in 3 taps and displays before/after size savings', async () => {
      await element(by.text('Compress PDF')).tap();
      await element(by.id('saf-picker-trigger')).tap();
      await expect(element(by.id('selected-file-0'))).toBeVisible();

      // Tap 1: Next: Options -> Tap 2: Medium Compression -> Tap 3: Start Conversion
      await element(by.label('Next: Options')).tap();
      await element(by.text('Medium Compression')).tap();
      await element(by.label('Start Conversion')).tap();

      await waitFor(element(by.id('compression-savings-badge')))
        .toBeVisible()
        .withTimeout(20000);
      await expect(element(by.id('result-download-cta'))).toBeVisible();
    });
  });

  describe('SRS Section 9 Edge Cases & Reliability', () => {
    it('prompts locally for password-protected PDFs and never persists the password', async () => {
      await element(by.text('History')).tap();
      await element(by.id('fixture-encrypted-pdf-trigger')).tap();

      // Verify local password modal opens
      await waitFor(element(by.text('This PDF is password protected.')))
        .toBeVisible()
        .withTimeout(5000);

      await element(by.id('pdf-password-input')).typeText('secret123');
      await element(by.id('pdf-password-submit')).tap();

      await waitFor(element(by.id('pdf-page-counter')))
        .toBeVisible()
        .withTimeout(5000);

      // Leave viewer and reopen: password must be prompted again (never stored)
      await device.pressBack();
      await element(by.id('fixture-encrypted-pdf-trigger')).tap();

      await waitFor(element(by.text('This PDF is password protected.')))
        .toBeVisible()
        .withTimeout(5000);
    });

    it('handles corrupted files gracefully without deleting the original source file', async () => {
      await element(by.text('Split PDF')).tap();
      await element(by.id('fixture-corrupted-pdf-trigger')).tap();

      await element(by.label('Next: Options')).tap();
      await element(by.label('Start Conversion')).tap();

      await waitFor(element(by.text('Corrupted PDF file.')))
        .toBeVisible()
        .withTimeout(10000);

      // Original fixture remains intact and accessible
      await element(by.id('error-dismiss-back')).tap();
      await expect(element(by.id('selected-file-0'))).toBeVisible();
    });

    it('cancels an active 300-page conversion mid-progress cleanly', async () => {
      await element(by.text('Compress PDF')).tap();
      await element(by.id('fixture-300page-pdf-trigger')).tap();

      await element(by.label('Next: Options')).tap();
      await element(by.label('Start Conversion')).tap();

      await waitFor(element(by.id('conversion-cancel-button')))
        .toBeVisible()
        .withTimeout(5000);
      await element(by.id('conversion-cancel-button')).tap();

      await waitFor(element(by.text('Operation cancelled.')))
        .toBeVisible()
        .withTimeout(5000);
      await expect(element(by.id('result-download-cta'))).not.toBeVisible();
    });
  });
});

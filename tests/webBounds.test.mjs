import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
  MAX_WEB_CANVAS_EDGE,
  MAX_WEB_CANVAS_PIXELS,
  MAX_WEB_PDF_PAGES,
  assertJobNotAborted,
  assertPageCountWithinLimit,
  clampCanvasDimensions,
} from '../src/utils/pdfBounds.ts';

test('clampCanvasDimensions bounds absurd MediaBox dimensions safely', () => {
  const clampedSquare = clampCanvasDimensions(100_000, 100_000);
  assert.ok(clampedSquare.width <= MAX_WEB_CANVAS_EDGE);
  assert.ok(clampedSquare.height <= MAX_WEB_CANVAS_EDGE);
  assert.ok(clampedSquare.width * clampedSquare.height <= MAX_WEB_CANVAS_PIXELS);
  assert.ok(clampedSquare.scaleMultiplier < 1);

  const clampedStrip = clampCanvasDimensions(20_000, 100);
  assert.ok(clampedStrip.width <= MAX_WEB_CANVAS_EDGE);
  assert.ok(clampedStrip.height >= 1);
  assert.ok(clampedStrip.width * clampedStrip.height <= MAX_WEB_CANVAS_PIXELS);
});

test('assertPageCountWithinLimit rejects 0-page and oversized PDFs', () => {
  assert.throws(() => assertPageCountWithinLimit(0), /corrupted/i);
  assert.throws(() => assertPageCountWithinLimit(-3), /corrupted/i);
  assert.throws(
    () => assertPageCountWithinLimit(MAX_WEB_PDF_PAGES + 1),
    /exceeding the 200-page browser limit/i,
  );
  assert.doesNotThrow(() => assertPageCountWithinLimit(MAX_WEB_PDF_PAGES));
});

test('assertJobNotAborted distinguishes user cancellation from operation timeout', () => {
  const controller = new AbortController();
  controller.abort();
  assert.throws(() => assertJobNotAborted(controller.signal, Date.now() + 60_000), /cancelled/i);
  assert.throws(() => assertJobNotAborted(undefined, Date.now() - 5), /timed out/i);
});

test('corrupted bytes and oversized >200-page PDF trigger safe validation limits', async () => {
  await assert.rejects(
    PDFDocument.load(new TextEncoder().encode('not-a-pdf-header'), { ignoreEncryption: false }),
  );

  const bigDoc = await PDFDocument.create();
  for (let i = 0; i < MAX_WEB_PDF_PAGES + 5; i += 1) {
    bigDoc.addPage([200, 200]);
  }
  const bytes = await bigDoc.save();
  const loaded = await PDFDocument.load(bytes);
  assert.throws(
    () => assertPageCountWithinLimit(loaded.getPageCount()),
    /exceeding the 200-page browser limit/i,
  );
});

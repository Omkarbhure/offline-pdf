import { PDFDocument } from 'pdf-lib';
import RNFS from 'react-native-fs';
import {
  PdfAnnotation,
  applyAnnotationsToPdf,
  mapScreenPointToPdfPoint,
  mapScreenRectToPdfRect,
} from '../src/services/pdf/annotationService';
import { uint8ArrayToBase64 } from '../src/utils/base64';

describe('annotationService coordinate mapping & PDF flattening', () => {
  const viewport = { width: 400, height: 600 };
  const pageSize = { width: 595.28, height: 841.89 };

  it('maps top-left screen coordinates to bottom-left pdf-lib coordinates', () => {
    const topLeft = mapScreenPointToPdfPoint({ x: 0, y: 0 }, viewport, pageSize);
    expect(topLeft.x).toBeCloseTo(0, 2);
    expect(topLeft.y).toBeCloseTo(pageSize.height, 2);

    const bottomRight = mapScreenPointToPdfPoint({ x: 400, y: 600 }, viewport, pageSize);
    expect(bottomRight.x).toBeCloseTo(pageSize.width, 2);
    expect(bottomRight.y).toBeCloseTo(0, 2);

    const center = mapScreenPointToPdfPoint({ x: 200, y: 300 }, viewport, pageSize);
    expect(center.x).toBeCloseTo(pageSize.width / 2, 2);
    expect(center.y).toBeCloseTo(pageSize.height / 2, 2);
  });

  it('clamps out-of-bounds screen coordinates inside the PDF page', () => {
    const clamped = mapScreenPointToPdfPoint({ x: -40, y: 900 }, viewport, pageSize);
    expect(clamped.x).toBe(0);
    expect(clamped.y).toBe(0);
  });

  it('maps a screen rectangle to bottom-left PDF rectangle bounds', () => {
    const rect = mapScreenRectToPdfRect(
      { x: 100, y: 150, width: 200, height: 150 },
      viewport,
      pageSize,
    );

    expect(rect.x).toBeCloseTo(pageSize.width * 0.25, 2);
    expect(rect.width).toBeCloseTo(pageSize.width * 0.5, 2);
    expect(rect.height).toBeCloseTo(pageSize.height * 0.25, 2);
    // Screen y=150..300 (25%..50% from top) maps to 50%..75% from bottom
    expect(rect.y).toBeCloseTo(pageSize.height * 0.5, 2);
  });

  it('flattens draw strokes, text, and signatures onto a PDF file', async () => {
    const sourcePdf = await PDFDocument.create();
    sourcePdf.addPage([pageSize.width, pageSize.height]);
    const sourceBytes = await sourcePdf.save();

    const inputPath = `${RNFS.CachesDirectoryPath}/annotate_input_${Date.now()}.pdf`;
    await RNFS.writeFile(inputPath, uint8ArrayToBase64(sourceBytes), 'base64');

    const annotations: PdfAnnotation[] = [
      {
        id: 'draw-1',
        kind: 'draw',
        pageIndex: 0,
        colorHex: '#2563EB',
        strokeWidth: 3,
        points: [
          { x: 40, y: 60 },
          { x: 120, y: 120 },
        ],
      },
      {
        id: 'txt-1',
        kind: 'text',
        pageIndex: 0,
        position: { x: 80, y: 200 },
        text: 'Approved Offline',
        fontSize: 14,
        colorHex: '#0F172A',
      },
      {
        id: 'sig-1',
        kind: 'signature',
        pageIndex: 0,
        bounds: { x: 180, y: 420, width: 140, height: 60 },
        signature: {
          id: 'sig-vault-1',
          label: 'Test Sig',
          createdAt: Date.now(),
          canvasWidth: 300,
          canvasHeight: 150,
          strokes: [
            {
              colorHex: '#1E3A8A',
              strokeWidth: 3,
              points: [
                { x: 10, y: 75 },
                { x: 150, y: 40 },
                { x: 280, y: 90 },
              ],
            },
          ],
        },
      },
    ];

    const result = await applyAnnotationsToPdf(inputPath, annotations, viewport);
    expect(result.pageCount).toBe(1);
    expect(result.outputSizeBytes).toBeGreaterThan(0);

    await RNFS.unlink(inputPath);
    await RNFS.unlink(result.outputPath);
  });
});

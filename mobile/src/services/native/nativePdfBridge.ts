import {
  DeviceEventEmitter,
  EmitterSubscription,
  NativeEventEmitter,
  NativeModules,
  Platform,
} from 'react-native';
import { CompressionQuality, ImageExportFormat } from '../../types/models';

export interface NativePdfProgressEvent {
  jobId: string;
  currentPage: number;
  totalPages: number;
  progress: number;
  phase: string;
}

export interface RenderImagesResult {
  outputPaths: string[];
  pageCount: number;
}

export interface CompressPdfResult {
  outputPath: string;
  originalSizeBytes: number;
  compressedSizeBytes: number;
  pageCount: number;
}

export interface PrintHtmlResult {
  outputPath: string;
  outputSizeBytes: number;
  pageCount: number;
}

interface NativeRendererContract {
  renderPdfToImages(
    pdfPath: string,
    format: ImageExportFormat,
    quality: number,
  ): Promise<RenderImagesResult>;
  cancelCurrentJob(): Promise<boolean>;
}

interface NativeCompressorContract {
  compressPdf(
    pdfPath: string,
    qualityLevel: CompressionQuality,
  ): Promise<CompressPdfResult>;
  cancelCurrentJob(): Promise<boolean>;
}

interface NativeOfficePrintContract {
  printHtmlToPdf(htmlContent: string, outputFilename: string): Promise<PrintHtmlResult>;
}

interface NativeFolderWatcherContract {
  scheduleBackgroundWatch(folderUri: string, intervalMinutes: number): Promise<boolean>;
  cancelBackgroundWatch(): Promise<boolean>;
  consumePendingFiles?: () => Promise<string[]>;
}

const IOS_NATIVE = NativeModules.PdfNativeModule as
  | (NativeRendererContract & NativeCompressorContract & NativeOfficePrintContract)
  | undefined;

const ANDROID_RENDERER = NativeModules.PdfRendererModule as NativeRendererContract | undefined;
const ANDROID_COMPRESSOR = NativeModules.PdfCompressorModule as NativeCompressorContract | undefined;
const ANDROID_OFFICE_PRINT = NativeModules.OfficePrintModule as NativeOfficePrintContract | undefined;
const NATIVE_FOLDER_WATCHER = (
  Platform.OS === 'ios' ? NativeModules.FolderWatcherManager : NativeModules.FolderWatcherModule
) as NativeFolderWatcherContract | undefined;

function getRendererModule(): NativeRendererContract {
  const mod = Platform.OS === 'ios' ? IOS_NATIVE : ANDROID_RENDERER;
  if (!mod) {
    throw new Error('Native PDF renderer module is not linked in this build.');
  }
  return mod;
}

function getCompressorModule(): NativeCompressorContract {
  const mod = Platform.OS === 'ios' ? IOS_NATIVE : ANDROID_COMPRESSOR;
  if (!mod) {
    throw new Error('Native PDF compressor module is not linked in this build.');
  }
  return mod;
}

/**
 * Renders every page of a PDF to PNG or JPG images via Android PdfRenderer
 * or iOS PDFKit inside per-page memory pools.
 */
export async function renderPdfToImages(
  pdfPath: string,
  format: ImageExportFormat,
  quality = 90,
): Promise<RenderImagesResult> {
  return getRendererModule().renderPdfToImages(pdfPath, format, quality);
}

/**
 * Downsamples and JPEG-recompresses a PDF natively via Android PdfDocument
 * or iOS UIGraphicsPDFRenderer.
 */
export async function compressPdf(
  pdfPath: string,
  qualityLevel: CompressionQuality,
): Promise<CompressPdfResult> {
  return getCompressorModule().compressPdf(pdfPath, qualityLevel);
}

/**
 * Prints locally generated HTML/CSS to a PDF file via headless native WebView
 * (Android PrintDocumentAdapter / iOS UIPrintPageRenderer).
 */
export async function printHtmlToPdf(
  htmlContent: string,
  outputFilename: string,
): Promise<PrintHtmlResult> {
  const mod = Platform.OS === 'ios' ? IOS_NATIVE : ANDROID_OFFICE_PRINT;
  if (!mod) {
    throw new Error('Native headless PDF print bridge is not linked in this build.');
  }
  return mod.printHtmlToPdf(htmlContent, outputFilename);
}

/**
 * Signals active native Kotlin/Swift workers to abort safely before the next page.
 */
export async function cancelCurrentJob(): Promise<boolean> {
  if (Platform.OS === 'ios') {
    return IOS_NATIVE ? IOS_NATIVE.cancelCurrentJob() : false;
  }

  const results = await Promise.all([
    ANDROID_RENDERER ? ANDROID_RENDERER.cancelCurrentJob() : Promise.resolve(false),
    ANDROID_COMPRESSOR ? ANDROID_COMPRESSOR.cancelCurrentJob() : Promise.resolve(false),
  ]);
  return results.some(Boolean);
}

/**
 * Subscribes to native `onPdfProgress` events uniformly across Android and iOS.
 */
export function subscribePdfProgress(
  listener: (event: NativePdfProgressEvent) => void,
): EmitterSubscription {
  if (Platform.OS === 'ios' && NativeModules.PdfNativeModule) {
    const emitter = new NativeEventEmitter(NativeModules.PdfNativeModule);
    return emitter.addListener('onPdfProgress', listener);
  }
  return DeviceEventEmitter.addListener('onPdfProgress', listener);
}

export async function scheduleNativeFolderWatch(
  folderUri: string,
  intervalMinutes = 15,
): Promise<boolean> {
  if (!NATIVE_FOLDER_WATCHER) {
    return false;
  }
  return NATIVE_FOLDER_WATCHER.scheduleBackgroundWatch(folderUri, intervalMinutes);
}

export async function cancelNativeFolderWatch(): Promise<boolean> {
  if (!NATIVE_FOLDER_WATCHER) {
    return false;
  }
  return NATIVE_FOLDER_WATCHER.cancelBackgroundWatch();
}

export async function consumeNativePendingWatchFiles(): Promise<string[]> {
  if (!NATIVE_FOLDER_WATCHER?.consumePendingFiles) {
    return [];
  }
  return NATIVE_FOLDER_WATCHER.consumePendingFiles();
}

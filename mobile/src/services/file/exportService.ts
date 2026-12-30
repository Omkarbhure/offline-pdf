import { NativeModules, Platform, Share } from 'react-native';
import RNFS from 'react-native-fs';
import { ensureDirExists, normalizeFsPath } from '../../utils/tempCache';

export interface SaveDocumentNativeResult {
  cancelled: boolean;
  savedUri: string | null;
  filename: string | null;
}

interface NativeFileExportContract {
  shareFile(filePath: string, title: string): Promise<boolean>;
  saveDocument(sourcePath: string, targetFilename: string): Promise<SaveDocumentNativeResult>;
}

function getNativeFileExportModule(): NativeFileExportContract {
  const mod = NativeModules.FileExportModule as NativeFileExportContract | undefined;
  if (!mod) {
    throw new Error('Native Android FileExportModule is not linked in this build.');
  }
  return mod;
}

function toShareUri(pathOrUri: string): string {
  if (pathOrUri.startsWith('file://') || pathOrUri.startsWith('content://')) {
    return pathOrUri;
  }
  return `file://${pathOrUri}`;
}

/**
 * Strips path separators, traversal tokens, control characters, and OS-reserved
 * filename characters before exporting a converted file.
 */
export function sanitizeExportFilename(rawName?: string, fallbackName = 'document.pdf'): string {
  const candidate = (rawName ?? '')
    .replace(/\\/g, '/')
    .split('/')
    .pop() ?? '';

  const withoutControlChars = Array.from(candidate)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('');

  const cleaned = withoutControlChars
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/\.\.+/g, '_')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 120);

  if (!cleaned || /^[_.\s]+$/.test(cleaned)) {
    return fallbackName;
  }
  return cleaned;
}

/**
 * Saves a converted output file safely:
 * - Android: launches Storage Access Framework ACTION_CREATE_DOCUMENT picker (returns null if cancelled).
 * - iOS: saves into app Documents/Exports using a sanitized filename.
 */
export async function saveOutputToDownloads(
  sourcePath: string,
  targetFilename?: string,
): Promise<string | null> {
  const cleanSource = normalizeFsPath(sourcePath);
  if (!(await RNFS.exists(cleanSource))) {
    throw new Error('Output file no longer exists on device.');
  }

  const sourceBasename = cleanSource.split('/').pop() || `output_${Date.now()}.pdf`;
  const fallbackName = sanitizeExportFilename(sourceBasename, `output_${Date.now()}.pdf`);
  const safeFilename = sanitizeExportFilename(targetFilename || sourceBasename, fallbackName);

  if (Platform.OS === 'android') {
    const result = await getNativeFileExportModule().saveDocument(cleanSource, safeFilename);
    if (result.cancelled || !result.savedUri) {
      return null;
    }
    return result.savedUri;
  }

  const baseDir = `${RNFS.DocumentDirectoryPath}/Exports`;
  await ensureDirExists(baseDir);

  const destPath = `${baseDir}/${safeFilename}`;
  if (await RNFS.exists(destPath)) {
    await RNFS.unlink(destPath);
  }
  await RNFS.copyFile(cleanSource, destPath);
  return destPath;
}

/**
 * Invokes the native OS Share Sheet for a local converted file.
 * On Android, delegates to FileExportModule (FileProvider content:// URI + ACTION_SEND
 * with FLAG_GRANT_READ_URI_PERMISSION) so raw file:// paths are never exposed.
 */
export async function shareLocalFile(
  filePath: string,
  title = 'Share Converted Document',
): Promise<void> {
  const cleanPath = normalizeFsPath(filePath);
  if (!(await RNFS.exists(cleanPath))) {
    throw new Error('Output file no longer exists on device.');
  }

  if (Platform.OS === 'android') {
    await getNativeFileExportModule().shareFile(cleanPath, title);
    return;
  }

  const fileUri = toShareUri(cleanPath);
  await Share.share({ title, url: fileUri });
}

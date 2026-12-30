import { NativeModules, Platform, Share } from 'react-native';
import RNFS from 'react-native-fs';
import { ensureDirExists, normalizeFsPath } from '../../utils/tempCache';

interface NativeFileExportContract {
  shareFile(filePath: string, title: string): Promise<boolean>;
}

function getNativeFileExportModule(): NativeFileExportContract {
  const mod = NativeModules.FileExportModule as NativeFileExportContract | undefined;
  if (!mod) {
    throw new Error('Native Android FileProvider share module is not linked in this build.');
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
 * Copies a converted output file into the device Downloads directory (Android)
 * or Documents export directory (iOS) without altering the app history copy.
 */
export async function saveOutputToDownloads(
  sourcePath: string,
  targetFilename?: string,
): Promise<string> {
  const cleanSource = normalizeFsPath(sourcePath);
  if (!(await RNFS.exists(cleanSource))) {
    throw new Error('Output file no longer exists on device.');
  }

  const baseDir =
    Platform.OS === 'android' && RNFS.DownloadDirectoryPath
      ? `${RNFS.DownloadDirectoryPath}/OfflinePDF`
      : `${RNFS.DocumentDirectoryPath}/Exports`;

  await ensureDirExists(baseDir);

  const filename = targetFilename || cleanSource.split('/').pop() || `output_${Date.now()}.pdf`;
  const destPath = `${baseDir}/${filename}`;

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

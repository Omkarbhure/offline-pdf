import { Platform, Share } from 'react-native';
import RNFS from 'react-native-fs';
import { ensureDirExists, normalizeFsPath } from '../../utils/tempCache';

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
 */
export async function shareLocalFile(
  filePath: string,
  title = 'Share Converted Document',
): Promise<void> {
  const cleanPath = normalizeFsPath(filePath);
  if (!(await RNFS.exists(cleanPath))) {
    throw new Error('Output file no longer exists on device.');
  }

  const fileUri = toShareUri(cleanPath);
  await Share.share(
    Platform.OS === 'ios'
      ? { title, url: fileUri }
      : { title, message: fileUri, url: fileUri },
  );
}

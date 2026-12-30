import RNFS from 'react-native-fs';

export const TEMP_PICKER_DIR = `${RNFS.CachesDirectoryPath}/picked`;
export const TEMP_JOBS_DIR = `${RNFS.CachesDirectoryPath}/jobs`;
export const APP_OUTPUTS_DIR = `${RNFS.DocumentDirectoryPath}/outputs`;

/**
 * Ensures a local directory exists before writing temp or output files.
 */
export async function ensureDirExists(dirPath: string): Promise<void> {
  const exists = await RNFS.exists(dirPath);
  if (!exists) {
    await RNFS.mkdir(dirPath);
  }
}

/**
 * Generates a collision-resistant local filename preserving a safe extension.
 */
export function createUniqueFilename(prefix: string, extension: string): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).slice(2, 8);
  const safeExt = extension.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'bin';
  return `${prefix}_${timestamp}_${random}.${safeExt}`;
}

/**
 * Strips any file:// URI prefix so RNFS receives a plain filesystem path.
 */
export function normalizeFsPath(uriOrPath: string): string {
  return uriOrPath.startsWith('file://') ? uriOrPath.slice(7) : uriOrPath;
}

function toCompareKey(uriOrPath: string): string {
  return normalizeFsPath(uriOrPath).replace(/\\/g, '/');
}

/**
 * Deletes a list of temporary files or directories without throwing if missing.
 */
export async function cleanupTempPaths(paths: string[]): Promise<void> {
  await Promise.all(
    paths.map(async (targetPath) => {
      try {
        const cleanPath = normalizeFsPath(targetPath);
        if (await RNFS.exists(cleanPath)) {
          await RNFS.unlink(cleanPath);
        }
      } catch {
        // Best-effort cleanup of temp artifacts; never mask caller results
      }
    }),
  );
}

/**
 * Sweeps stale temporary artifacts inside picked/ and jobs/ on cold start
 * without touching saved outputs/ or any file currently referenced by an active job.
 */
export async function clearStaleTempCaches(
  protectedPaths: string[] = [],
  isJobActive = false,
): Promise<number> {
  if (isJobActive) {
    return 0;
  }

  const protectedSet = new Set(protectedPaths.map(toCompareKey));
  let removedCount = 0;

  for (const tempDir of [TEMP_PICKER_DIR, TEMP_JOBS_DIR]) {
    try {
      if (!(await RNFS.exists(tempDir))) {
        continue;
      }
      const entries = await RNFS.readDir(tempDir);
      for (const entry of entries) {
        if (protectedSet.has(toCompareKey(entry.path))) {
          continue;
        }
        try {
          await RNFS.unlink(entry.path);
          removedCount += 1;
        } catch {
          // Best-effort per-entry cleanup
        }
      }
    } catch {
      // Never block app startup on temp cache enumeration errors
    }
  }

  return removedCount;
}

import { useCallback, useState } from 'react';
import DocumentPicker, {
  DocumentPickerResponse,
  types as pickerTypes,
} from 'react-native-document-picker';
import RNFS from 'react-native-fs';
import { getToolById } from '../constants/tools';
import { useAppStore } from '../store/useAppStore';
import { SelectedFile, ToolId } from '../types/models';
import { formatBytes } from '../utils/formatters';
import {
  TEMP_PICKER_DIR,
  cleanupTempPaths,
  createUniqueFilename,
  ensureDirExists,
  normalizeFsPath,
} from '../utils/tempCache';

export interface PickedFileDisplay extends SelectedFile {
  formattedSize: string;
}

function resolveDocumentPickerTypes(acceptedMimeTypes: string[]): string[] {
  const mapped: string[] = [];
  for (const mime of acceptedMimeTypes) {
    if (mime === 'application/pdf') {
      mapped.push(pickerTypes.pdf);
    } else if (mime.startsWith('image/')) {
      if (!mapped.includes(pickerTypes.images)) {
        mapped.push(pickerTypes.images);
      }
    } else if (mime === 'text/plain') {
      mapped.push(pickerTypes.plainText);
    }
  }
  return mapped.length > 0 ? mapped : [pickerTypes.allFiles];
}

function inferExtension(name: string, mimeType: string): string {
  const dotIndex = name.lastIndexOf('.');
  if (dotIndex !== -1 && dotIndex < name.length - 1) {
    return name.slice(dotIndex + 1).toLowerCase();
  }
  if (mimeType === 'application/pdf') {
    return 'pdf';
  }
  if (mimeType === 'image/png') {
    return 'png';
  }
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return 'jpg';
  }
  if (mimeType === 'text/plain') {
    return 'txt';
  }
  return 'bin';
}

async function copyPickedFileToCache(item: DocumentPickerResponse): Promise<SelectedFile> {
  await ensureDirExists(TEMP_PICKER_DIR);

  const displayName = item.name ?? `document_${Date.now()}`;
  const mimeType = item.type ?? 'application/octet-stream';
  const ext = inferExtension(displayName, mimeType);
  const destPath = `${TEMP_PICKER_DIR}/${createUniqueFilename('input', ext)}`;

  const sourceUri = item.fileCopyUri ?? item.uri;
  const cleanSource = normalizeFsPath(sourceUri);

  // If DocumentPicker already created a cache copy, move/copy into our tracked temp file
  if (item.fileCopyUri && (await RNFS.exists(cleanSource))) {
    await RNFS.copyFile(cleanSource, destPath);
    if (cleanSource !== destPath) {
      await cleanupTempPaths([cleanSource]);
    }
  } else {
    await RNFS.copyFile(sourceUri, destPath);
  }

  const stat = await RNFS.stat(destPath);
  const sizeBytes = Number(stat.size) || item.size || 0;

  if (sizeBytes <= 0) {
    await cleanupTempPaths([destPath]);
    throw new Error(`"${displayName}" is empty (0 B) and cannot be processed.`);
  }

  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    uri: destPath,
    name: displayName,
    sizeBytes,
    mimeType,
  };
}

/**
 * Wraps Android Storage Access Framework (SAF) file picking via
 * react-native-document-picker, safely copying selections to app cache.
 */
export function useFilePicker(toolId: ToolId) {
  const tool = getToolById(toolId);
  const selectedFiles = useAppStore((state) => state.selectedFiles);
  const setSelectedFiles = useAppStore((state) => state.setSelectedFiles);
  const removeSelectedFile = useAppStore((state) => state.removeSelectedFile);
  const reorderSelectedFiles = useAppStore((state) => state.reorderSelectedFiles);
  const updateToolOptions = useAppStore((state) => state.updateToolOptions);

  const [picking, setPicking] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);

  const pickFiles = useCallback(async () => {
    setPickerError(null);
    setPicking(true);

    try {
      const results = await DocumentPicker.pick({
        type: resolveDocumentPickerTypes(tool.acceptedMimeTypes),
        allowMultiSelection: tool.allowMultiple,
        copyTo: 'cachesDirectory',
        mode: 'import',
      });

      const copiedFiles: SelectedFile[] = [];
      for (const item of results) {
        if (item.copyError) {
          throw new Error(`Could not access "${item.name ?? 'selected file'}".`);
        }
        const localFile = await copyPickedFileToCache(item);
        copiedFiles.push(localFile);
      }

      if (tool.id === 'text-to-pdf' && copiedFiles[0]) {
        const textContent = await RNFS.readFile(normalizeFsPath(copiedFiles[0].uri), 'utf8');
        const baseTitle = copiedFiles[0].name.replace(/\.txt$/i, '') || 'Document';
        updateToolOptions({
          plainTextTitle: baseTitle,
          plainTextContent: textContent,
        });
      }

      if (tool.allowMultiple) {
        setSelectedFiles([...selectedFiles, ...copiedFiles]);
      } else {
        const previousPaths = selectedFiles.map((f) => f.uri);
        setSelectedFiles(copiedFiles.slice(0, 1));
        await cleanupTempPaths(previousPaths);
      }
    } catch (error) {
      if (DocumentPicker.isCancel(error)) {
        return;
      }
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to pick files from device storage.';
      setPickerError(message);
    } finally {
      setPicking(false);
    }
  }, [
    selectedFiles,
    setSelectedFiles,
    tool.acceptedMimeTypes,
    tool.allowMultiple,
    tool.id,
    updateToolOptions,
  ]);

  const removeFile = useCallback(
    async (fileId: string) => {
      const target = selectedFiles.find((file) => file.id === fileId);
      removeSelectedFile(fileId);
      if (target) {
        await cleanupTempPaths([target.uri]);
      }
    },
    [removeSelectedFile, selectedFiles],
  );

  const formattedFiles: PickedFileDisplay[] = selectedFiles.map((file) => ({
    ...file,
    formattedSize: formatBytes(file.sizeBytes),
  }));

  return {
    files: formattedFiles,
    picking,
    pickerError,
    clearPickerError: () => setPickerError(null),
    pickFiles,
    removeFile,
    reorderFiles: reorderSelectedFiles,
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CompressionSettings,
  ConversionState,
  ConvertedOutput,
  OutputFormatId,
  SelectedFileInfo,
  ToastMessage,
} from '../types/converter';
import {
  getConversionStageLabel,
  toSelectedFileInfo,
  validateSelectedFile,
} from '../utils/fileHelpers';

export function usePdfConverter() {
  const [state, setState] = useState<ConversionState>('idle');
  const [selectedFiles, setSelectedFiles] = useState<SelectedFileInfo[]>([]);
  const [outputFormat, setOutputFormat] = useState<OutputFormatId>('docx');
  const [compressionSettings, setCompressionSettings] = useState<CompressionSettings>({
    preset: 'balanced',
    targetReductionPercent: 50,
  });
  const [progress, setProgress] = useState<number>(0);
  const [convertedOutput, setConvertedOutput] = useState<ConvertedOutput | null>(null);
  const [sessionHistory, setSessionHistory] = useState<ConvertedOutput[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const activeJobIdRef = useRef<number>(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const sessionUrlsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((message: string, variant: ToastMessage['variant'] = 'info') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), message, variant });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  useEffect(() => {
    return () => {
      activeJobIdRef.current += 1;
      abortControllerRef.current?.abort();
      sessionUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      sessionUrlsRef.current.clear();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const enrichPdfThumbnail = useCallback((info: SelectedFileInfo) => {
    if (info.kind !== 'pdf') return;
    void import('../services/pdfThumbnail')
      .then(({ generatePdfThumbnailAndMeta }) => generatePdfThumbnailAndMeta(info.file))
      .then((meta) => {
        setSelectedFiles((prev) =>
          prev.map((item) =>
            item.id === info.id
              ? { ...item, thumbnailUrl: meta.thumbnailUrl, pageCount: meta.pageCount }
              : item,
          ),
        );
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
        if (msg.includes('password') || msg.includes('encrypt')) {
          setSelectedFiles((prev) =>
            prev.map((item) => (item.id === info.id ? { ...item, isEncrypted: true } : item)),
          );
          setErrorMessage(
            'This PDF is password protected. Remove the password first—browser tools cannot decrypt encrypted PDFs.',
          );
        }
      });
  }, []);

  const addFiles = useCallback(
    (incoming: FileList | File[] | null | undefined, replaceExisting = false) => {
      if (!incoming || state === 'converting') return;
      const list = Array.from(incoming);
      if (list.length === 0) return;

      const validated: SelectedFileInfo[] = [];
      for (const file of list) {
        const err = validateSelectedFile(file);
        if (err) {
          setErrorMessage(err);
          return;
        }
        const info = toSelectedFileInfo(file);
        if (info.kind === 'image') {
          const thumbUrl = URL.createObjectURL(file);
          sessionUrlsRef.current.add(thumbUrl);
          info.thumbnailUrl = thumbUrl;
        }
        validated.push(info);
      }

      const hasImages = validated.some((f) => f.kind === 'image');
      const hasPdfs = validated.some((f) => f.kind === 'pdf');
      if (hasImages && hasPdfs) {
        setErrorMessage('Choose either PDF files or JPG/PNG images in one batch.');
        return;
      }

      activeJobIdRef.current += 1;
      setErrorMessage(null);
      setConvertedOutput(null);
      setProgress(0);

      setSelectedFiles((prev) => {
        const base = replaceExisting ? [] : prev;
        // Prevent mixing PDFs and images when appending
        if (base.length > 0 && base[0].kind !== validated[0].kind) {
          return validated;
        }
        const merged = [...base, ...validated];

        if (merged[0]?.kind === 'image') {
          setOutputFormat('images-to-pdf');
        } else if (merged.length >= 2) {
          setOutputFormat('merge');
        } else if (outputFormat === 'images-to-pdf' || outputFormat === 'merge') {
          setOutputFormat('docx');
        }
        return merged;
      });

      validated.forEach(enrichPdfThumbnail);
      setState('selected');
    },
    [enrichPdfThumbnail, outputFormat, state],
  );

  const selectFile = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      addFiles([file], true);
    },
    [addFiles],
  );

  const removeFile = useCallback(
    (fileId: string) => {
      if (state === 'converting') return;
      setSelectedFiles((prev) => {
        const next = prev.filter((item) => item.id !== fileId);
        if (next.length === 0) {
          setState('idle');
          setConvertedOutput(null);
          setProgress(0);
          setErrorMessage(null);
        } else if (next.length === 1 && next[0].kind === 'pdf' && outputFormat === 'merge') {
          setOutputFormat('docx');
        }
        return next;
      });
    },
    [outputFormat, state],
  );

  const reorderFile = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (state === 'converting') return;
      setSelectedFiles((prev) => {
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= prev.length ||
          toIndex >= prev.length ||
          fromIndex === toIndex
        ) {
          return prev;
        }
        const next = [...prev];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        return next;
      });
    },
    [state],
  );

  const reset = useCallback(() => {
    if (state === 'converting') return;
    activeJobIdRef.current += 1;
    setSelectedFiles([]);
    setConvertedOutput(null);
    setProgress(0);
    setErrorMessage(null);
    setState('idle');
  }, [state]);

  const cancelConversion = useCallback(() => {
    if (state !== 'converting') return;
    activeJobIdRef.current += 1;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setProgress(0);
    setErrorMessage(null);
    setState('selected');
    showToast('Conversion cancelled.', 'info');
  }, [showToast, state]);

  const startConversion = useCallback(() => {
    if (selectedFiles.length === 0 || state !== 'selected') return;

    const jobId = activeJobIdRef.current + 1;
    activeJobIdRef.current = jobId;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setErrorMessage(null);
    setProgress(5);
    setState('converting');

    void import('../services/webPdfConverter')
      .then(({ convertPdfLocally }) =>
        convertPdfLocally(
          selectedFiles,
          outputFormat,
          (pct) => {
            if (activeJobIdRef.current === jobId) {
              setProgress(pct);
            }
          },
          compressionSettings,
          controller.signal,
        ),
      )
      .then((output) => {
        if (activeJobIdRef.current !== jobId) {
          URL.revokeObjectURL(output.downloadUrl);
          return;
        }
        abortControllerRef.current = null;
        sessionUrlsRef.current.add(output.downloadUrl);
        setConvertedOutput(output);
        setSessionHistory((prev) => [output, ...prev].slice(0, 6));
        setProgress(100);
        setState('done');
      })
      .catch((error) => {
        if (activeJobIdRef.current !== jobId) return;
        abortControllerRef.current = null;
        const message =
          error instanceof Error
            ? error.message
            : 'Could not convert this file. Please try another document.';
        setErrorMessage(message);
        setProgress(0);
        setState('selected');
      });
  }, [compressionSettings, outputFormat, selectedFiles, state]);

  const triggerDownload = useCallback((output: ConvertedOutput) => {
    const anchor = document.createElement('a');
    anchor.href = output.downloadUrl;
    anchor.download = output.filename;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }, []);

  const downloadOutput = useCallback(() => {
    if (!convertedOutput) return;
    triggerDownload(convertedOutput);
  }, [convertedOutput, triggerDownload]);

  const removeSessionItem = useCallback((id: string) => {
    setSessionHistory((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.downloadUrl);
        sessionUrlsRef.current.delete(target.downloadUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  }, []);

  const shareOutput = useCallback(async () => {
    if (!convertedOutput) return;

    const shareTitle = convertedOutput.filename;
    const shareText = `Converted locally with LocalPDF (${convertedOutput.filename})`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const shareFile = new File([convertedOutput.blob], convertedOutput.filename, {
          type: convertedOutput.mimeType,
        });

        if (navigator.canShare?.({ files: [shareFile] })) {
          await navigator.share({
            title: shareTitle,
            text: shareText,
            files: [shareFile],
          });
          return;
        }

        await navigator.share({
          title: shareTitle,
          text: shareText,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareText);
        showToast('Web Share unavailable — file summary copied to clipboard.', 'info');
        return;
      } catch {
        // Clipboard permission denied; fall through
      }
    }

    showToast('Direct sharing is unavailable in this browser. Use Download File to save.', 'info');
  }, [convertedOutput, showToast]);

  return {
    state,
    selectedFiles,
    selectedFile: selectedFiles[0] ?? null,
    outputFormat,
    setOutputFormat,
    compressionSettings,
    setCompressionSettings,
    progress,
    statusLabel: getConversionStageLabel(progress),
    convertedOutput,
    sessionHistory,
    errorMessage,
    toast,
    showToast,
    dismissToast,
    selectFile,
    addFiles,
    removeFile,
    reorderFile,
    reset,
    startConversion,
    cancelConversion,
    downloadOutput,
    triggerDownload,
    removeSessionItem,
    shareOutput,
  };
}

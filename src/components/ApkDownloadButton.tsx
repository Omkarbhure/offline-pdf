import { useEffect, useState } from 'react';
import { Download, Loader2, Smartphone } from 'lucide-react';
import { APK_ARTIFACTS, APK_DOWNLOADS_ENABLED } from '../constants/apkDownloads';
import { formatFileSize } from '../utils/fileHelpers';

interface ApkDownloadButtonProps {
  onUnavailable?: (message: string) => void;
  variant?: 'hero' | 'banner';
}

const APK_PUBLIC_PATH = APK_ARTIFACTS.arm64.path;
const APK_DOWNLOAD_NAME = APK_ARTIFACTS.arm64.filename;

/**
 * Provides a direct local APK download button that verifies the compiled
 * .apk binary is served (never falling back to an HTML SPA page).
 * Hidden while stale APKs are awaiting fresh release-signed verification.
 */
export function ApkDownloadButton({
  onUnavailable,
  variant = 'hero',
}: ApkDownloadButtonProps) {
  const [apkSizeBytes, setApkSizeBytes] = useState<number | null>(
    APK_ARTIFACTS.arm64.sizeBytes,
  );
  const [checking, setChecking] = useState<boolean>(false);

  useEffect(() => {
    if (!APK_DOWNLOADS_ENABLED) return;
    let active = true;
    fetch(APK_PUBLIC_PATH, { method: 'HEAD' })
      .then((res) => {
        const contentType = res.headers.get('content-type') ?? '';
        const len = Number(res.headers.get('content-length') ?? '0');
        if (active && res.ok && !contentType.includes('text/html') && len > 100_000) {
          setApkSizeBytes(len);
        }
      })
      .catch(() => {
        // Keep fallback known APK size when proxy strips Content-Length
      });

    return () => {
      active = false;
    };
  }, []);

  if (!APK_DOWNLOADS_ENABLED) {
    return null;
  }

  const triggerNativeDownload = () => {
    const link = document.createElement('a');
    link.href = APK_PUBLIC_PATH;
    link.download = APK_DOWNLOAD_NAME;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadApk = async () => {
    setChecking(true);
    try {
      const res = await fetch(APK_PUBLIC_PATH, { method: 'HEAD' });
      const contentType = res.headers.get('content-type') ?? '';
      const len = Number(res.headers.get('content-length') ?? '0');

      if (!res.ok || contentType.includes('text/html') || (len > 0 && len <= 100_000)) {
        onUnavailable?.(
          'Android APK is not bundled yet. Build mobile/android (:app:assembleRelease) or check back once compilation finishes.',
        );
        return;
      }

      if (len > 100_000) {
        setApkSizeBytes(len);
      }
      triggerNativeDownload();
    } catch {
      triggerNativeDownload();
    } finally {
      setChecking(false);
    }
  };

  if (variant === 'banner') {
    return (
      <button
        type="button"
        onClick={() => void handleDownloadApk()}
        disabled={checking}
        className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2.5 rounded-xl bg-[#10B981] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#10B981]/30 ring-2 ring-[#34D399]/50 transition-all duration-150 hover:bg-[#059669] active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-2 disabled:opacity-70"
      >
        {checking ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Download className="h-4 w-4" aria-hidden="true" />
        )}
        <span>
          {apkSizeBytes
            ? `Download Android APK (${formatFileSize(apkSizeBytes)})`
            : 'Download Android APK'}
        </span>
      </button>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1.5 lg:items-start">
      <button
        type="button"
        onClick={() => void handleDownloadApk()}
        disabled={checking}
        className="group relative inline-flex min-h-12 items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-[#2563EB]/25 ring-2 ring-[#2563EB]/20 transition-all duration-200 hover:from-[#1D4ED8] hover:to-[#1E40AF] hover:shadow-xl hover:shadow-[#2563EB]/30 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:opacity-70"
      >
        <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
          <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-[#34D399]" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#10B981]" />
        </span>
        {checking ? (
          <Loader2 className="h-4 w-4 animate-spin text-white" aria-hidden="true" />
        ) : (
          <Smartphone className="h-4 w-4 text-white" aria-hidden="true" />
        )}
        <span>
          {apkSizeBytes
            ? `Download Android APK (${formatFileSize(apkSizeBytes)})`
            : 'Download Android APK'}
        </span>
        <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
          Offline
        </span>
        <Download className="h-4 w-4 text-[#A7F3D0] transition-transform duration-200 group-hover:translate-y-0.5" aria-hidden="true" />
      </button>

      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
        Recommended for most phones (64-bit) · Legacy/Emulator:{' '}
        <a
          href={APK_ARTIFACTS.arm32.path}
          download={APK_ARTIFACTS.arm32.filename}
          className="font-medium text-[#2563EB] underline-offset-2 hover:underline dark:text-[#60A5FA]"
        >
          {APK_ARTIFACTS.arm32.sizeBytes
            ? `Old 32-bit Phone (${formatFileSize(APK_ARTIFACTS.arm32.sizeBytes)})`
            : 'Old 32-bit Phone'}
        </a>
        {' · '}
        <a
          href={APK_ARTIFACTS.x86_64.path}
          download={APK_ARTIFACTS.x86_64.filename}
          className="font-medium text-[#2563EB] underline-offset-2 hover:underline dark:text-[#60A5FA]"
        >
          {APK_ARTIFACTS.x86_64.sizeBytes
            ? `PC Emulator x86_64 (${formatFileSize(APK_ARTIFACTS.x86_64.sizeBytes)})`
            : 'PC Emulator x86_64'}
        </a>
      </p>
    </div>
  );
}

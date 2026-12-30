import { ArrowRight, Download, Loader2, RotateCcw, Share2, X } from 'lucide-react';
import { ConversionState, ConvertedOutput, OutputFormatId } from '../types/converter';
import { formatFileSize } from '../utils/fileHelpers';

interface ActionFooterProps {
  state: ConversionState;
  outputFormat: OutputFormatId;
  sourceSizeBytes: number;
  convertedOutput: ConvertedOutput | null;
  onConvert: () => void;
  onCancel?: () => void;
  onDownload: () => void;
  onShare: () => void;
  onReset: () => void;
}

/**
 * Primary CTA block:
 * - Pins inside a sticky thumb-zone bar on mobile (< 640px) with backdrop fade
 * - Morphs smoothly from Trust Blue (#2563EB) to Emerald Green (#10B981) with an SVG animated checkmark
 * - Enforces >= 48px (min-h-12) interactive targets and active:scale-[0.98] tactile feedback
 */
export function ActionFooter({
  state,
  outputFormat,
  sourceSizeBytes,
  convertedOutput,
  onConvert,
  onCancel,
  onDownload,
  onShare,
  onReset,
}: ActionFooterProps) {
  if (state === 'idle') return null;

  const isDone = state === 'done';
  const isConverting = state === 'converting';

  const savingsPercent =
    convertedOutput &&
    outputFormat === 'compress' &&
    sourceSizeBytes > 0 &&
    convertedOutput.sizeBytes < sourceSizeBytes
      ? Math.round(((sourceSizeBytes - convertedOutput.sizeBytes) / sourceSizeBytes) * 100)
      : 0;

  return (
    <div className="sticky bottom-4 z-20 -mx-2 mt-5 rounded-2xl bg-gradient-to-t from-white via-white/95 to-white/75 px-2 pt-3 pb-1 backdrop-blur-xs dark:from-[#161B26] dark:via-[#161B26]/95 dark:to-[#161B26]/75 sm:static sm:mx-0 sm:bg-none sm:p-0 sm:backdrop-blur-none">
      {isDone && convertedOutput && (
        <div className="mb-3 rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-[#0F172A] dark:text-[#F8FAFC]">
          <div className="flex flex-wrap items-center justify-between gap-2 font-medium">
            <span className="truncate font-semibold">{convertedOutput.filename}</span>
            <span className="shrink-0 text-[#059669] dark:text-[#34D399]">
              {formatFileSize(convertedOutput.sizeBytes)}
              {savingsPercent > 0 ? ` (${savingsPercent}% smaller)` : ''}
            </span>
          </div>
          {convertedOutput.note && (
            <p className="mt-1 text-[11px] leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
              {convertedOutput.note}
            </p>
          )}
          {convertedOutput.mimeType === 'image/jpeg' && convertedOutput.downloadUrl && (
            <div className="mt-2 overflow-hidden rounded-lg border border-[#E2E8F0] bg-white dark:border-[#2D3748] dark:bg-[#0B0F19]">
              <img
                src={convertedOutput.downloadUrl}
                alt={`Preview of ${convertedOutput.filename}`}
                className="max-h-40 w-full object-contain"
              />
            </div>
          )}
        </div>
      )}

      <div className={isDone ? 'grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_auto]' : ''}>
        <button
          type="button"
          onClick={isDone ? onDownload : onConvert}
          disabled={isConverting}
          className={[
            'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-semibold text-white shadow-sm transition-colors duration-300 active:scale-[0.98]',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]',
            isDone
              ? 'bg-[#10B981] hover:bg-[#059669]'
              : 'bg-[#2563EB] hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:bg-[#2563EB]/75',
          ].join(' ')}
        >
          {isDone ? (
            <>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" className="opacity-35" />
                <path
                  d="M8.5 12.5l2.5 2.5 5-5.5"
                  className="animate-check-draw"
                  style={{ strokeDasharray: 24 }}
                />
              </svg>
              <span>Download File</span>
            </>
          ) : isConverting ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              <span>Converting...</span>
            </>
          ) : (
            <>
              <span>Convert Now</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>

        {isConverting && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="mt-2.5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] active:scale-[0.98] dark:border-[#2D3748] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
          >
            <X className="h-4 w-4 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
            <span>Cancel</span>
          </button>
        )}

        {isDone && (
          <button
            type="button"
            onClick={onShare}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-base font-medium text-[#0F172A] shadow-xs transition-all duration-150 hover:bg-[#F8FAFC] active:scale-[0.98] dark:border-[#2D3748] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
          >
            <Share2 className="h-4.5 w-4.5 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
            <span>Share</span>
          </button>
        )}
      </div>

      {isDone && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-center">
          <button
            type="button"
            onClick={onDownload}
            className="inline-flex min-h-10 items-center gap-1.5 text-xs font-medium text-[#64748B] transition-colors hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] sm:hidden"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save another copy</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-[#64748B] underline-offset-4 transition-colors hover:text-[#2563EB] hover:underline dark:text-[#94A3B8] dark:hover:text-[#60A5FA]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Convert another file</span>
          </button>
        </div>
      )}
    </div>
  );
}

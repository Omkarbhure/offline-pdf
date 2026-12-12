import { useEffect, useState } from 'react';
import { Eye, EyeOff, SlidersHorizontal } from 'lucide-react';
import { COMPRESSION_PRESETS } from '../constants/formats';
import { CompressionSettings } from '../types/converter';
import { formatFileSize } from '../utils/fileHelpers';
import { renderCompressionPreviewPair } from '../services/pdfThumbnail';

interface CompressionOptionsProps {
  sourceSizeBytes: number;
  sourceFile?: File | null;
  value: CompressionSettings;
  onChange: (settings: CompressionSettings) => void;
  disabled?: boolean;
}

/**
 * Interactive size-wise compression selector with presets, fine-grained % slider,
 * and an expandable live Before/After Page-1 quality preview.
 */
export function CompressionOptions({
  sourceSizeBytes,
  sourceFile = null,
  value,
  onChange,
  disabled = false,
}: CompressionOptionsProps) {
  const [showPreview, setShowPreview] = useState(false);
  const [splitPercent, setSplitPercent] = useState(50);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewPair, setPreviewPair] = useState<{
    originalDataUrl: string;
    compressedDataUrl: string;
  } | null>(null);

  const estimatedBytes = Math.max(
    1024,
    Math.round(sourceSizeBytes * (1 - value.targetReductionPercent / 100)),
  );

  useEffect(() => {
    setPreviewPair(null);
  }, [sourceFile]);

  useEffect(() => {
    if (!showPreview || !sourceFile) return;

    let cancelled = false;
    setIsLoadingPreview(true);
    const timer = window.setTimeout(() => {
      renderCompressionPreviewPair(sourceFile, value.targetReductionPercent)
        .then((pair) => {
          if (!cancelled) {
            setPreviewPair(pair);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setPreviewPair(null);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsLoadingPreview(false);
          }
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [showPreview, sourceFile, value.targetReductionPercent]);

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#2D3748] dark:bg-[#0F172A]/80">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]">
          <SlidersHorizontal className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
          <span>Compression Strength</span>
        </div>
        <span className="rounded-md bg-[#EFF6FF] px-2 py-0.5 text-xs font-semibold text-[#2563EB] dark:bg-[#1E293B] dark:text-[#60A5FA]">
          -{value.targetReductionPercent}% (~{formatFileSize(estimatedBytes)})
        </span>
      </div>

      {/* 3 Quick Presets */}
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Compression presets">
        {COMPRESSION_PRESETS.map((preset) => {
          const isActive = value.preset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={isActive}
              disabled={disabled}
              onClick={() =>
                onChange({
                  preset: preset.id,
                  targetReductionPercent: preset.reductionPercent,
                })
              }
              className={[
                'min-h-12 rounded-xl border px-2 py-2 text-center transition-all duration-150 active:scale-[0.98]',
                isActive
                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] shadow-xs dark:bg-[#1E293B] dark:text-[#60A5FA]'
                  : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#CBD5E1] dark:border-[#2D3748] dark:bg-[#161B26] dark:text-[#F8FAFC] dark:hover:border-[#475569]',
                disabled ? 'cursor-not-allowed opacity-60' : '',
              ].join(' ')}
            >
              <span className="block text-xs font-semibold">{preset.label}</span>
              <span className="mt-0.5 block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                -{preset.reductionPercent}% size
              </span>
            </button>
          );
        })}
      </div>

      {/* Fine-grained Size Reduction Slider */}
      <div className="mt-3">
        <div className="mb-1 flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
          <label htmlFor="compression-reduction-slider">Target Size Reduction</label>
          <span className="font-medium text-[#0F172A] dark:text-[#F8FAFC]">
            {formatFileSize(sourceSizeBytes)} → ~{formatFileSize(estimatedBytes)}
          </span>
        </div>
        <input
          id="compression-reduction-slider"
          type="range"
          min={15}
          max={85}
          step={5}
          disabled={disabled}
          value={value.targetReductionPercent}
          onChange={(e) => {
            const nextReduction = Number(e.target.value);
            const matchedPreset = COMPRESSION_PRESETS.find(
              (p) => p.reductionPercent === nextReduction,
            );
            onChange({
              preset: matchedPreset ? matchedPreset.id : 'custom',
              targetReductionPercent: nextReduction,
            });
          }}
          className="h-2 w-full cursor-pointer accent-[#2563EB] disabled:cursor-not-allowed disabled:opacity-60"
        />
        <div className="mt-1 flex justify-between text-[11px] text-[#64748B] dark:text-[#94A3B8]">
          <span>15% (Sharper)</span>
          <span>50% (Balanced)</span>
          <span>85% (Compact)</span>
        </div>
      </div>

      {/* Interactive Before / After Preview Toggle */}
      {sourceFile && (
        <div className="mt-3 border-t border-[#E2E8F0] pt-3 dark:border-[#2D3748]">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setShowPreview((prev) => !prev)}
            className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-[#2563EB] transition-colors hover:text-[#1D4ED8] disabled:opacity-50 dark:text-[#60A5FA]"
          >
            {showPreview ? (
              <>
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hide Before / After Quality Preview</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Preview Compression Quality (Page 1)</span>
              </>
            )}
          </button>

          {showPreview && (
            <div className="mt-2.5 space-y-2 rounded-xl border border-[#E2E8F0] bg-white p-2.5 dark:border-[#2D3748] dark:bg-[#161B26]">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                <span>Original (Left)</span>
                <span>{isLoadingPreview ? 'Rendering...' : 'Compressed Preview (Right)'}</span>
              </div>

              {previewPair ? (
                <div className="relative overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#2D3748] dark:bg-[#0B0F19]">
                  <img
                    src={previewPair.compressedDataUrl}
                    alt="Compressed page preview"
                    className="block max-h-56 w-full object-contain"
                  />
                  <div
                    className="pointer-events-none absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                  >
                    <img
                      src={previewPair.originalDataUrl}
                      alt="Original page preview"
                      className="block max-h-56 w-full object-contain"
                    />
                  </div>
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#2563EB] shadow-sm"
                    style={{ left: `${splitPercent}%` }}
                  />
                </div>
              ) : (
                <div className="flex h-36 items-center justify-center rounded-lg bg-[#F8FAFC] text-xs text-[#64748B] dark:bg-[#0B0F19] dark:text-[#94A3B8]">
                  {isLoadingPreview ? 'Rendering Page 1 preview locally...' : 'Preview unavailable for this file'}
                </div>
              )}

              <input
                type="range"
                aria-label="Comparison split slider"
                min={10}
                max={90}
                value={splitPercent}
                onChange={(e) => setSplitPercent(Number(e.target.value))}
                className="h-1.5 w-full cursor-ew-resize accent-[#2563EB]"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

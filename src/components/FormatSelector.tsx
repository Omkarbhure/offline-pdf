import { ChevronDown } from 'lucide-react';
import { OUTPUT_FORMATS } from '../constants/formats';
import { OutputFormatId } from '../types/converter';

interface FormatSelectorProps {
  value: OutputFormatId;
  onChange: (format: OutputFormatId) => void;
  fileKind: 'pdf' | 'image';
  fileCount: number;
  disabled?: boolean;
}

/**
 * Mobile-safe output format dropdown (>=16px font-size prevents iOS Safari auto-zoom).
 * Automatically adapts options when multiple PDFs or image files are queued.
 */
export function FormatSelector({
  value,
  onChange,
  fileKind,
  fileCount,
  disabled = false,
}: FormatSelectorProps) {
  const availableOptions = OUTPUT_FORMATS.filter((option) => {
    if (fileKind === 'image') {
      return option.mode === 'multi-image';
    }
    if (fileCount > 1) {
      return option.mode === 'multi-pdf';
    }
    return option.mode === 'single-pdf' || option.mode === 'multi-pdf';
  });

  const activeFormat =
    availableOptions.find((f) => f.id === value) ?? availableOptions[0];

  return (
    <div>
      <label
        htmlFor="output-format-select"
        className="mb-2 block text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]"
      >
        Output Format
      </label>

      <div className="relative">
        <select
          id="output-format-select"
          value={activeFormat.id}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value as OutputFormatId)}
          className="min-h-12 w-full appearance-none rounded-xl border border-[#E2E8F0] bg-white pr-11 pl-4 text-base font-medium text-[#0F172A] transition-colors focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F8FAFC] disabled:text-[#64748B] dark:border-[#2D3748] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:disabled:bg-[#161B26] dark:disabled:text-[#94A3B8]"
        >
          {availableOptions.map((format) => (
            <option key={format.id} value={format.id}>
              {format.label}
            </option>
          ))}
        </select>

        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3.5 h-5 w-5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]"
          aria-hidden="true"
        />
      </div>

      <p className="mt-1.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
        {activeFormat.id === 'merge' && fileCount < 2
          ? 'Use "Add PDF to Merge" above to queue 2 or more PDF files in order.'
          : activeFormat.description}
      </p>

      {(activeFormat.id === 'docx' || activeFormat.id === 'xlsx') && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/35 dark:text-amber-200">
          {activeFormat.id === 'docx'
            ? 'Text-layer extraction only: scanned/image PDFs (no OCR in browser) and complex layouts, images, or custom fonts are not preserved.'
            : 'Text-layer table detection only: scanned/image PDFs without selectable text produce placeholder rows (use Android Offline OCR for scans).'}
        </p>
      )}
    </div>
  );
}

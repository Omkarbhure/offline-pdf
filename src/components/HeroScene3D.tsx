import { MouseEvent, useState } from 'react';
import {
  FileImage,
  FileSpreadsheet,
  FileText,
  Layers,
  Minimize2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { OutputFormatId } from '../types/converter';

interface HeroScene3DProps {
  activeFormat?: OutputFormatId;
  onPreviewFormat?: (format: OutputFormatId) => void;
}

const PREVIEW_FORMATS: { id: OutputFormatId; label: string }[] = [
  { id: 'compress', label: 'Compress' },
  { id: 'docx', label: 'DOCX' },
  { id: 'jpg', label: 'JPG' },
  { id: 'xlsx', label: 'XLSX' },
  { id: 'merge', label: 'Merge' },
  { id: 'images-to-pdf', label: 'IMG→PDF' },
];

const FORMAT_BADGE_MAP: Record<
  OutputFormatId,
  { ext: string; title: string; badgeBg: string; accentText: string; metric: string }
> = {
  docx: {
    ext: '.DOCX',
    title: 'Word Document',
    badgeBg: 'bg-[#2563EB]',
    accentText: 'text-[#2563EB] dark:text-[#60A5FA]',
    metric: 'Editable Pages',
  },
  jpg: {
    ext: '.JPG',
    title: 'HD Image Export',
    badgeBg: 'bg-[#7C3AED]',
    accentText: 'text-[#7C3AED] dark:text-[#A78BFA]',
    metric: 'Crisp Raster',
  },
  xlsx: {
    ext: '.XLSX',
    title: 'Excel Workbook',
    badgeBg: 'bg-[#059669]',
    accentText: 'text-[#059669] dark:text-[#34D399]',
    metric: 'Detected Tables',
  },
  compress: {
    ext: '-50%',
    title: 'Size Optimizer',
    badgeBg: 'bg-[#10B981]',
    accentText: 'text-[#10B981] dark:text-[#34D399]',
    metric: 'Compact PDF',
  },
  merge: {
    ext: 'MERGE',
    title: 'Combined PDF',
    badgeBg: 'bg-[#0284C7]',
    accentText: 'text-[#0284C7] dark:text-[#38BDF8]',
    metric: 'Ordered Queue',
  },
  'images-to-pdf': {
    ext: 'IMG→PDF',
    title: 'Photo Album PDF',
    badgeBg: 'bg-[#D97706]',
    accentText: 'text-[#D97706] dark:text-[#FBBF24]',
    metric: 'JPG / PNG Stack',
  },
};

/**
 * Interactive pointer-reactive 3D floating document scene for the Hero section.
 * Morphs dynamically as the user switches the active output format.
 */
export function HeroScene3D({
  activeFormat = 'compress',
  onPreviewFormat,
}: HeroScene3DProps) {
  const [rotation, setRotation] = useState({ x: 8, y: -12 });
  const badge = FORMAT_BADGE_MAP[activeFormat];

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    setRotation({
      x: Number((8 - ny * 14).toFixed(2)),
      y: Number((-12 + nx * 18).toFixed(2)),
    });
  };

  const handleMouseLeave = () => {
    setRotation({ x: 8, y: -12 });
  };

  return (
    <div className="mx-auto hidden max-w-[440px] select-none sm:block lg:mx-0">
      {onPreviewFormat && (
        <div
          className="mb-3 flex flex-wrap items-center justify-center gap-1.5 lg:justify-start"
          role="group"
          aria-label="Preview conversion modes"
        >
          {PREVIEW_FORMATS.map((item) => {
            const active = item.id === activeFormat;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onPreviewFormat(item.id)}
                className={[
                  'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all duration-200 active:scale-[0.96]',
                  active
                    ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] shadow-xs dark:border-[#60A5FA] dark:bg-[#1E293B] dark:text-[#60A5FA]'
                    : 'border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#CBD5E1] hover:text-[#0F172A] dark:border-[#2D3748] dark:bg-[#161B26] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]',
                ].join(' ')}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      <div
        className="relative h-[265px] w-full"
        style={{ perspective: '1200px' }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        aria-hidden="true"
      >
        {/* Ambient Trust Blue + Emerald aura */}
        <div className="pointer-events-none absolute top-10 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-[#2563EB]/12 blur-3xl transition-opacity duration-500 dark:bg-[#2563EB]/25" />
        <div className="pointer-events-none absolute right-6 bottom-8 h-40 w-40 rounded-full bg-[#10B981]/12 blur-3xl transition-opacity duration-500 dark:bg-[#10B981]/20" />

        {/* 3D Isometric Stage */}
        <div
          className="relative h-full w-full transition-transform duration-300 ease-out"
          style={{
            transformStyle: 'preserve-3d',
            transform: `rotateX(${rotation.x}deg) rotateY(${rotation.y}deg)`,
          }}
        >
          {/* Back layer: Raw PDF Sheet */}
          <div className="animate-float-slow absolute top-3 left-2 w-56 rounded-2xl border border-[#E2E8F0] bg-white/95 p-4 shadow-lg backdrop-blur-xs transition-all duration-300 dark:border-[#2D3748] dark:bg-[#161B26]/95">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#EFF6FF] px-2 py-1 text-[11px] font-bold text-[#2563EB] dark:bg-[#1E293B] dark:text-[#60A5FA]">
                <FileText className="h-3.5 w-3.5" />
                SOURCE.PDF
              </span>
              <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                100% Local
              </span>
            </div>
            <div className="mt-4 space-y-2">
              <div className="h-2.5 w-4/5 rounded-full bg-[#E2E8F0] dark:bg-[#2D3748]" />
              <div className="h-2.5 w-full rounded-full bg-[#F1F5F9] dark:bg-[#1E293B]" />
              <div className="h-2.5 w-2/3 rounded-full bg-[#F1F5F9] dark:bg-[#1E293B]" />
            </div>

            {/* Animated local transfer track between Source & Engine */}
            <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[#EFF6FF] dark:bg-[#1E293B]">
              <div className="animate-data-stream h-full w-1/2 rounded-full bg-gradient-to-r from-[#2563EB] via-[#3B82F6] to-[#10B981]" />
            </div>
          </div>

          {/* Middle layer: Morphed Output Engine Card */}
          <div className="animate-float-reverse absolute top-14 right-2 w-60">
            <div
              key={activeFormat}
              className="animate-hero-enter rounded-2xl border border-[#2563EB]/25 bg-white p-4 shadow-xl transition-all duration-300 dark:border-[#3B82F6]/30 dark:bg-[#161B26]"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-xs transition-colors duration-300 ${badge.badgeBg}`}
                  >
                    {activeFormat === 'jpg' ? (
                      <FileImage className="h-4.5 w-4.5" />
                    ) : activeFormat === 'xlsx' ? (
                      <FileSpreadsheet className="h-4.5 w-4.5" />
                    ) : activeFormat === 'compress' ? (
                      <Minimize2 className="h-4.5 w-4.5" />
                    ) : activeFormat === 'merge' ? (
                      <Layers className="h-4.5 w-4.5" />
                    ) : (
                      <FileText className="h-4.5 w-4.5" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {badge.title}
                    </p>
                    <p className={`text-[11px] font-semibold ${badge.accentText}`}>
                      {badge.metric}
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold text-white transition-colors duration-300 ${badge.badgeBg}`}
                >
                  {badge.ext}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-1.5">
                <div className="rounded-lg bg-[#F8FAFC] p-2 text-center dark:bg-[#0B0F19]">
                  <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">Network</p>
                  <p className="text-xs font-bold text-[#10B981]">0 B</p>
                </div>
                <div className="rounded-lg bg-[#F8FAFC] p-2 text-center dark:bg-[#0B0F19]">
                  <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">Engine</p>
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Browser</p>
                </div>
                <div className="rounded-lg bg-[#F8FAFC] p-2 text-center dark:bg-[#0B0F19]">
                  <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">Upload</p>
                  <p className="text-xs font-bold text-[#2563EB] dark:text-[#60A5FA]">None</p>
                </div>
              </div>
            </div>
          </div>

        {/* Front floating pill: Zero-Upload Verification */}
        <div
          className="animate-float-slow absolute bottom-3 left-6 flex items-center gap-2.5 rounded-2xl border border-[#10B981]/30 bg-white/95 px-4 py-2.5 shadow-lg backdrop-blur-sm dark:border-[#10B981]/35 dark:bg-[#161B26]/95"
        >
          <div className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-[#10B981]/15 text-[#10B981]">
            <span className="animate-pulse-ring absolute inset-0 rounded-xl border border-[#10B981]/50" />
            <ShieldCheck className="h-4.5 w-4.5" />
          </div>
          <div>
            <p className="flex items-center gap-1 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              <span>Verified Offline Pipeline</span>
              <Sparkles className="h-3 w-3 text-[#2563EB] dark:text-[#60A5FA]" />
            </p>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              RAM-only processing • Instant cleanup
            </p>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}

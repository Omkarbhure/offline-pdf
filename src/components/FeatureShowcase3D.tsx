import { MouseEvent, ReactNode, useState } from 'react';
import {
  ArrowUpRight,
  FileImage,
  FileSpreadsheet,
  FileText,
  Images,
  Layers,
  Minimize2,
} from 'lucide-react';
import { OutputFormatId } from '../types/converter';
import { RevealOnScroll } from './RevealOnScroll';

interface FeatureShowcase3DProps {
  onSelectTool: (format: OutputFormatId) => void;
}

interface TiltCardProps {
  children: ReactNode;
  onClick: () => void;
  ariaLabel: string;
}

function Tilt3DCard({ children, onClick, ariaLabel }: TiltCardProps) {
  const [transform, setTransform] = useState(
    'perspective(900px) rotateX(0deg) rotateY(0deg) translateZ(0px)',
  );

  const handleMouseMove = (event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    const rx = (-y * 9).toFixed(2);
    const ry = (x * 9).toFixed(2);
    setTransform(
      `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateZ(8px)`,
    );
  };

  const handleMouseLeave = () => {
    setTransform(
      'perspective(900px) rotateX(0deg) rotateY(0deg) translateZ(0px)',
    );
  };

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      aria-label={ariaLabel}
      style={{ transform }}
      className="group flex h-full w-full flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 text-left shadow-sm transition-all duration-200 hover:border-[#2563EB]/45 hover:shadow-xl active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] dark:border-[#2D3748] dark:bg-[#161B26] dark:hover:border-[#3B82F6]/60"
    >
      {children}
    </button>
  );
}

const TOOL_CARDS = [
  {
    id: 'jpg' as OutputFormatId,
    title: 'PDF to JPG (ZIP)',
    badge: 'Per-Page JPGs',
    description:
      'Render every page one at a time at crisp resolution and export all JPGs together in a ZIP archive.',
    icon: FileImage,
    accentBg: 'bg-[#EFF6FF] text-[#2563EB] dark:bg-[#1E293B] dark:text-[#60A5FA]',
  },
  {
    id: 'docx' as OutputFormatId,
    title: 'PDF to DOCX',
    badge: 'Editable Word',
    description:
      'Extract paragraphs and clean layout structure directly into a valid Word document without server queues.',
    icon: FileText,
    accentBg: 'bg-[#EFF6FF] text-[#2563EB] dark:bg-[#1E293B] dark:text-[#60A5FA]',
  },
  {
    id: 'xlsx' as OutputFormatId,
    title: 'PDF to XLSX',
    badge: 'Excel Tables',
    description:
      'Detect X/Y tabular columns from reports and invoices into clean Microsoft Excel worksheets.',
    icon: FileSpreadsheet,
    accentBg: 'bg-[#ECFDF5] text-[#059669] dark:bg-[#064E3B]/50 dark:text-[#34D399]',
  },
  {
    id: 'compress' as OutputFormatId,
    title: 'Size-Wise Compress',
    badge: '15% – 85% Smaller',
    description:
      'Pick Light, Balanced, or Extreme targets—or scrub the custom size slider with live quality preview.',
    icon: Minimize2,
    accentBg: 'bg-[#ECFDF5] text-[#059669] dark:bg-[#064E3B]/50 dark:text-[#34D399]',
  },
  {
    id: 'merge' as OutputFormatId,
    title: 'Merge PDFs',
    badge: 'Multi-File Queue',
    description:
      'Queue 2 or more PDF documents, reorder pages up or down, and fuse them into a single clean file.',
    icon: Layers,
    accentBg: 'bg-[#EFF6FF] text-[#2563EB] dark:bg-[#1E293B] dark:text-[#60A5FA]',
  },
  {
    id: 'images-to-pdf' as OutputFormatId,
    title: 'Images to PDF',
    badge: 'JPG & PNG',
    description:
      'Combine scans, receipts, and photos in order into a neat A4 PDF document completely offline.',
    icon: Images,
    accentBg: 'bg-[#FEF3C7] text-[#B45309] dark:bg-[#78350F]/40 dark:text-[#FBBF24]',
  },
];

/**
 * Interactive 3D tilt card showcase highlighting every local PDF tool.
 */
export function FeatureShowcase3D({ onSelectTool }: FeatureShowcase3DProps) {
  return (
    <section
      id="tools"
      className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-18"
      aria-labelledby="tools-heading"
    >
      <RevealOnScroll>
        <div className="mb-10 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="inline-flex items-center rounded-full border border-[#2563EB]/20 bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#2563EB] dark:border-[#3B82F6]/30 dark:bg-[#1E293B] dark:text-[#60A5FA]">
              6 Client-Side Tools
            </span>
            <h2
              id="tools-heading"
              className="mt-3 text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-3xl"
            >
              Built for speed, precision, and zero uploads
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
            Click any tool below to jump straight into the converter with that output mode pre-selected.
          </p>
        </div>
      </RevealOnScroll>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {TOOL_CARDS.map((item, idx) => {
          const Icon = item.icon;
          return (
            <RevealOnScroll key={item.id} delayMs={idx * 60}>
              <Tilt3DCard
                onClick={() => onSelectTool(item.id)}
                ariaLabel={`Select ${item.title} converter tool`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-xl ${item.accentBg}`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#64748B] dark:border-[#2D3748] dark:bg-[#0B0F19] dark:text-[#94A3B8]">
                      {item.badge}
                    </span>
                  </div>

                  <h3 className="mt-4 text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                    {item.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center gap-1 text-xs font-semibold text-[#2563EB] transition-transform duration-150 group-hover:translate-x-0.5 dark:text-[#60A5FA]">
                  <span>Use tool</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </Tilt3DCard>
            </RevealOnScroll>
          );
        })}
      </div>

      <p className="mt-6 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs leading-relaxed text-[#64748B] dark:border-[#2D3748] dark:bg-[#161B26] dark:text-[#94A3B8]">
        <strong className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
          Web vs. Mobile capabilities:
        </strong>{' '}
        Browser tools handle PDF→DOCX, PDF→JPG (ZIP), PDF→XLSX, Size-Wise Compress, Merge, and Images→PDF (for unencrypted PDFs; DOCX/XLSX require a selectable text layer). Split PDF, Text→PDF, Offline ML Kit OCR, and local encrypted PDF viewing are available in the Android app.
      </p>
    </section>
  );
}

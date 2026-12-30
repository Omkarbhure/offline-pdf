import { Cpu, HardDrive, Lock, ShieldCheck, Smartphone, WifiOff } from 'lucide-react';
import { APK_DOWNLOADS_ENABLED } from '../constants/apkDownloads';
import { ApkDownloadButton } from './ApkDownloadButton';
import { RevealOnScroll } from './RevealOnScroll';

interface PrivacyArchitecture3DProps {
  onJumpToConverter: () => void;
}

const PRIVACY_PILLARS = [
  {
    icon: WifiOff,
    title: 'Zero Server Uploads',
    description:
      'Every PDF, DOCX, XLSX, JPG, and merged output is generated inside local browser RAM—no remote endpoints or queues.',
  },
  {
    icon: Lock,
    title: 'No Accounts or Sign-Up',
    description:
      'Start converting immediately without email verification, passwords, OAuth tokens, or cloud storage quotas.',
  },
  {
    icon: Cpu,
    title: 'Volatile RAM Lifecycle',
    description:
      'Object URLs and canvas bitmaps are revoked and cleared when you reset, switch files, or close the browser tab.',
  },
  {
    icon: HardDrive,
    title: 'Original Files Untouched',
    description:
      'We read a temporary copy inside memory and output a fresh download, leaving your source documents unchanged.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Select PDF or Images',
    detail: 'Drop single PDFs, multiple PDFs to merge, or JPG/PNG scans into the local dropzone.',
  },
  {
    step: '02',
    title: 'Choose Format or Size Target',
    detail: 'Pick DOCX, JPG, XLSX, Merge, Images-to-PDF, or scrub the compression preview slider.',
  },
  {
    step: '03',
    title: 'Download & Share Instantly',
    detail: 'Save the verified file straight to your device or open your native OS Share Sheet.',
  },
];

/**
 * Architectural Trust & Privacy band + 3-step workflow + Android APK download banner.
 */
export function PrivacyArchitecture3D({ onJumpToConverter }: PrivacyArchitecture3DProps) {
  return (
    <>
      {/* Privacy & Security Section */}
      <section
        id="privacy"
        className="border-y border-[#E2E8F0] bg-white py-14 dark:border-[#2D3748] dark:bg-[#161B26]/55 sm:py-18"
        aria-labelledby="privacy-heading"
      >
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1.15fr_0.85fr]">
          <RevealOnScroll>
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-3 py-1 text-xs font-semibold text-[#059669] dark:text-[#34D399]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Zero-Trust Security Architecture
              </span>
              <h2
                id="privacy-heading"
                className="mt-3 text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-3xl"
              >
                Your contracts, IDs, and invoices stay on your hardware
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                Traditional online converters upload private documents to remote servers. LocalPDF compiles WebAssembly &amp; JavaScript document engines directly inside your device.
              </p>

              <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {PRIVACY_PILLARS.map((pillar) => {
                  const Icon = pillar.icon;
                  return (
                    <div
                      key={pillar.title}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#2D3748] dark:bg-[#0B0F19]"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB] dark:bg-[#1E293B] dark:text-[#60A5FA]">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {pillar.title}
                        </h3>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                        {pillar.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </RevealOnScroll>

          {/* Telemetry Inspection Card */}
          <RevealOnScroll delayMs={120}>
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#0F172A] p-6 text-white shadow-xl dark:border-[#2D3748] dark:bg-[#0B0F19]">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <span className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
                  Live Network Telemetry Audit
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981]/20 px-2.5 py-1 text-xs font-semibold text-[#34D399]">
                  <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                  Verified Local
                </span>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-4">
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-slate-400">Bytes Uploaded</p>
                  <p className="mt-1 text-2xl font-bold text-[#34D399]">0 B</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-slate-400">Auth / Trackers</p>
                  <p className="mt-1 text-2xl font-bold text-white">None</p>
                </div>
              </div>

              <div className="mt-4 space-y-2.5 rounded-xl border border-white/10 bg-white/5 p-4 text-xs text-slate-300">
                <div className="flex items-center justify-between">
                  <span>Web Processing Engine</span>
                  <span className="font-mono text-[#60A5FA]">pdf.js + pdf-lib + xlsx</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Android Native Modules</span>
                  <span className="font-mono text-[#34D399]">PdfRenderer + ML Kit</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>INTERNET Permission</span>
                  <span className="font-mono text-[#34D399]">0 (Removed at build)</span>
                </div>
              </div>

              <button
                type="button"
                onClick={onJumpToConverter}
                className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#2563EB] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] active:scale-[0.98]"
              >
                Try Offline Converter Now
              </button>
            </div>
          </RevealOnScroll>
        </div>
      </section>

      {/* How It Works Section */}
      <section
        id="how-it-works"
        className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-18"
        aria-labelledby="how-heading"
      >
        <RevealOnScroll>
          <div className="text-center">
            <h2
              id="how-heading"
              className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-3xl"
            >
              Three steps from file selection to verified download
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm text-[#64748B] dark:text-[#94A3B8]">
              Engineered around mobile thumb reach and instant desktop drag-and-drop.
            </p>
          </div>
        </RevealOnScroll>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          {WORKFLOW_STEPS.map((item, idx) => (
            <RevealOnScroll key={item.step} delayMs={idx * 90}>
              <div className="h-full rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs dark:border-[#2D3748] dark:bg-[#161B26]">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-xs font-bold text-[#2563EB] dark:bg-[#1E293B] dark:text-[#60A5FA]">
                  {item.step}
                </span>
                <h3 className="mt-4 text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {item.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                  {item.detail}
                </p>
              </div>
            </RevealOnScroll>
          ))}
        </div>

        {/* Dedicated Android App Download Banner (hidden until new signed APKs are verified) */}
        {APK_DOWNLOADS_ENABLED && (
          <RevealOnScroll delayMs={140}>
            <div className="mt-12 flex flex-col items-start justify-between gap-6 rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#0F172A] via-[#161B26] to-[#1E3A8A]/70 p-6 text-white shadow-xl sm:flex-row sm:items-center sm:p-8">
              <div className="max-w-xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#10B981]/30 bg-[#10B981]/15 px-3 py-1 text-xs font-semibold text-[#34D399]">
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Android Native Companion (Airplane-Mode Ready)</span>
                </div>
                <h3 className="mt-3 text-xl font-bold sm:text-2xl">
                  Need Split PDF, Offline OCR &amp; Text to PDF?
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
                  Install the signed release Android APK locally for Images to PDF, Merge, Split, Compress, PDF to Images, Offline OCR, and Text to PDF—runs with zero INTERNET permission using Kotlin PdfRenderer &amp; on-device ML Kit.
                </p>
              </div>

              <div className="w-full shrink-0 sm:w-auto">
                <ApkDownloadButton variant="banner" />
              </div>
            </div>
          </RevealOnScroll>
        )}
      </section>
    </>
  );
}

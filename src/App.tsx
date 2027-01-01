import { AlertCircle, CheckCircle2, Lock, WifiOff } from 'lucide-react';
import { useRef } from 'react';
import { APK_DOWNLOADS_ENABLED } from './constants/apkDownloads';
import { ActionFooter } from './components/ActionFooter';
import { ApkDownloadButton } from './components/ApkDownloadButton';
import { CompressionOptions } from './components/CompressionOptions';
import { ConversionProgress } from './components/ConversionProgress';
import { Dropzone } from './components/Dropzone';
import { FeatureShowcase3D } from './components/FeatureShowcase3D';
import { FileCard } from './components/FileCard';
import { FormatSelector } from './components/FormatSelector';
import { Header } from './components/Header';
import { HeroScene3D } from './components/HeroScene3D';
import { PrivacyArchitecture3D } from './components/PrivacyArchitecture3D';
import { SessionHistoryStrip } from './components/SessionHistoryStrip';
import { Toast } from './components/Toast';
import { usePdfConverter } from './hooks/usePdfConverter';
import { useThemeMode } from './hooks/useThemeMode';
import { OutputFormatId } from './types/converter';

export default function App() {
  const { theme, toggleTheme } = useThemeMode();
  const {
    state,
    selectedFiles,
    selectedFile,
    outputFormat,
    setOutputFormat,
    compressionSettings,
    setCompressionSettings,
    progress,
    statusLabel,
    convertedOutput,
    sessionHistory,
    errorMessage,
    toast,
    dismissToast,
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
  } = usePdfConverter();

  const converterCardRef = useRef<HTMLDivElement | null>(null);
  const isConverting = state === 'converting';

  const scrollToConverterWithFormat = (format?: OutputFormatId) => {
    if (format) {
      setOutputFormat(format);
    }
    converterCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div
      id="top"
      className="min-h-screen overflow-x-clip bg-white text-[#0F172A] transition-colors duration-200 dark:bg-[#0B0F19] dark:text-[#F8FAFC]"
    >
      <Header theme={theme} onToggleTheme={toggleTheme} />

      <main>
        {/* Dynamic Interactive Hero + Centered Working Converter */}
        <section className="relative overflow-hidden border-b border-[#E2E8F0] bg-white pt-8 pb-14 dark:border-[#2D3748] dark:bg-[#0B0F19] sm:pt-12 sm:pb-20">

          <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1.05fr_0.95fr]">
            {/* Left column: Headline, trust markers & 3D floating preview */}
            <div className="text-center lg:text-left">
              <h1 className="animate-hero-enter font-display text-4xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-5xl sm:leading-[1.08]">
                Convert &amp; compress PDFs{' '}
                <span className="animate-gradient-text bg-gradient-to-r from-[#2563EB] via-[#1D4ED8] to-[#10B981] bg-clip-text text-transparent dark:from-[#60A5FA] dark:via-[#3B82F6] dark:to-[#34D399]">
                  100% locally.
                </span>
              </h1>

              <p className="animate-hero-enter hero-delay-1 mx-auto mt-4 max-w-xl text-sm leading-relaxed text-[#64748B] dark:text-[#94A3B8] sm:text-base lg:mx-0">
                Turn PDFs into DOCX, JPG, or Excel spreadsheets, merge multiple documents, turn photos into PDFs, or shrink heavy files with live quality preview—zero cloud uploads.
              </p>

              <div className="animate-hero-enter hero-delay-2 mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-[#64748B] dark:text-[#94A3B8] lg:justify-start">
                <span className="inline-flex items-center gap-1.5 transition-transform duration-200 hover:-translate-y-0.5">
                  <CheckCircle2 className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                  No account required
                </span>
                <span className="inline-flex items-center gap-1.5 transition-transform duration-200 hover:-translate-y-0.5">
                  <WifiOff className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
                  Works offline in browser
                </span>
                <span className="inline-flex items-center gap-1.5 transition-transform duration-200 hover:-translate-y-0.5">
                  <Lock className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                  Files stay on your device
                </span>
              </div>

              {APK_DOWNLOADS_ENABLED && (
                <div className="animate-hero-enter hero-delay-3 mt-6 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
                  <ApkDownloadButton variant="hero" />
                </div>
              )}

              {/* 3D Floating Isometric Scene reactive to outputFormat */}
              <div className="animate-hero-enter hero-delay-4 mt-6">
                <HeroScene3D activeFormat={outputFormat} onPreviewFormat={setOutputFormat} />
              </div>
            </div>

            {/* Right column: Main Responsive Converter Card + Volatile Session Drawer */}
            <div id="converter" ref={converterCardRef} className="animate-hero-enter hero-delay-2 scroll-mt-24">
              <div className="mx-auto w-[92vw] max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_20px_50px_-15px_rgba(15,23,42,0.12)] transition-shadow duration-300 hover:shadow-[0_24px_60px_-15px_rgba(37,99,235,0.16)] dark:border-[#2D3748] dark:bg-[#161B26] dark:shadow-[0_20px_50px_-15px_rgba(0,0,0,0.45)] sm:w-full sm:p-8">
                {errorMessage && (
                  <div
                    role="alert"
                    className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {state === 'idle' && (
                  <Dropzone onFilesSelect={(files) => addFiles(files, true)} disabled={isConverting} />
                )}

                {state !== 'idle' && selectedFile && (
                  <div className="space-y-4">
                    <FileCard
                      files={selectedFiles}
                      onRemove={removeFile}
                      onReorder={reorderFile}
                      onAddMore={(incoming) => addFiles(incoming, false)}
                      disabled={isConverting}
                    />

                    <FormatSelector
                      value={outputFormat}
                      onChange={setOutputFormat}
                      fileKind={selectedFile.kind}
                      fileCount={selectedFiles.length}
                      disabled={isConverting || state === 'done'}
                    />

                    {outputFormat === 'compress' && selectedFile.kind === 'pdf' && (
                      <CompressionOptions
                        sourceSizeBytes={selectedFile.sizeBytes}
                        sourceFile={selectedFile.file}
                        value={compressionSettings}
                        onChange={setCompressionSettings}
                        disabled={isConverting || state === 'done'}
                      />
                    )}

                    {state === 'converting' && (
                      <ConversionProgress progress={progress} statusLabel={statusLabel} />
                    )}

                    <ActionFooter
                      state={state}
                      outputFormat={outputFormat}
                      sourceSizeBytes={selectedFiles.reduce((sum, f) => sum + f.sizeBytes, 0)}
                      convertedOutput={convertedOutput}
                      onConvert={startConversion}
                      onCancel={cancelConversion}
                      onDownload={downloadOutput}
                      onShare={shareOutput}
                      onReset={reset}
                    />
                  </div>
                )}
              </div>

              <SessionHistoryStrip
                items={sessionHistory}
                onDownloadItem={triggerDownload}
                onRemoveItem={removeSessionItem}
              />

              <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                <Lock className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                <span>100% browser-based workflow • Zero file uploads • No account required</span>
              </p>
            </div>
          </div>
        </section>

        <FeatureShowcase3D onSelectTool={(fmt) => scrollToConverterWithFormat(fmt)} />
        <PrivacyArchitecture3D onJumpToConverter={() => scrollToConverterWithFormat()} />
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white py-6 dark:border-[#2D3748] dark:bg-[#161B26]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-[#64748B] dark:text-[#94A3B8] sm:flex-row sm:px-6">
          <span>
            LocalPDF • Omkar Bhure •{' '}
            <a
              href="mailto:Omkarbhure18@gmail.com"
              className="transition-colors hover:text-[#2563EB] hover:underline dark:hover:text-[#60A5FA]"
            >
              Omkarbhure18@gmail.com
            </a>
          </span>
          <span>Runs completely locally in your browser RAM</span>
        </div>
      </footer>

      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}

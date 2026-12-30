import { ShieldCheck, FileText, Sun, Moon, Smartphone } from 'lucide-react';
import { APK_ARTIFACTS, APK_DOWNLOADS_ENABLED } from '../constants/apkDownloads';
import { WebThemeMode } from '../hooks/useThemeMode';

interface HeaderProps {
  theme: WebThemeMode;
  onToggleTheme: () => void;
}

/**
 * Minimal top bar with brand logo, smooth anchor links, theme toggle,
 * APK download action, and local-processing trust badge.
 */
export function Header({ theme, onToggleTheme }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#E2E8F0] bg-white/85 backdrop-blur-md transition-colors duration-200 dark:border-[#2D3748] dark:bg-[#0B0F19]/85">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <a href="#top" className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-sm shadow-[#2563EB]/25">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="block truncate text-base font-semibold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              LocalPDF
            </span>
          </div>
        </a>

        <nav className="hidden items-center gap-6 text-sm font-medium text-[#64748B] dark:text-[#94A3B8] md:flex" aria-label="Primary">
          <a href="#converter" className="transition-colors hover:text-[#0F172A] dark:hover:text-[#F8FAFC]">
            Converter
          </a>
          <a href="#tools" className="transition-colors hover:text-[#0F172A] dark:hover:text-[#F8FAFC]">
            Tools
          </a>
          <a href="#privacy" className="transition-colors hover:text-[#0F172A] dark:hover:text-[#F8FAFC]">
            Security &amp; Privacy
          </a>
          <a href="#how-it-works" className="transition-colors hover:text-[#0F172A] dark:hover:text-[#F8FAFC]">
            How It Works
          </a>
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <div
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#0F172A] shadow-xs dark:border-[#2D3748] dark:bg-[#161B26] dark:text-[#F8FAFC] sm:px-3"
            aria-label="Privacy-first local processing"
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#10B981]" aria-hidden="true" />
            <span className="hidden sm:inline">Privacy-first / Local processing</span>
            <span className="sm:hidden">Local</span>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#0F172A] shadow-xs transition-all duration-150 hover:bg-[#F8FAFC] active:scale-[0.98] dark:border-[#2D3748] dark:bg-[#161B26] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4.5 w-4.5 text-[#FBBF24]" aria-hidden="true" />
            ) : (
              <Moon className="h-4.5 w-4.5 text-[#64748B]" aria-hidden="true" />
            )}
          </button>

          {APK_DOWNLOADS_ENABLED && (
            <a
              href={APK_ARTIFACTS.arm64.path}
              download={APK_ARTIFACTS.arm64.filename}
              aria-label="Download OfflinePDF Android APK"
              className="hidden min-h-12 items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 text-xs font-semibold text-white shadow-xs transition-all duration-150 hover:bg-[#1D4ED8] active:scale-[0.98] sm:inline-flex"
            >
              <Smartphone className="h-4 w-4" aria-hidden="true" />
              <span>Android APK</span>
            </a>
          )}
        </div>
      </div>
    </header>
  );
}

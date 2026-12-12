import { Info, X } from 'lucide-react';
import { ToastMessage } from '../types/converter';

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

/**
 * Lightweight accessible toast for Web Share fallbacks and transient notices.
 */
export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-1/2 z-50 flex w-[90vw] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#0F172A] px-4 py-3 text-sm text-white shadow-lg"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Info className="h-4 w-4 shrink-0 text-[#60A5FA]" aria-hidden="true" />
        <p className="leading-snug">{toast.message}</p>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

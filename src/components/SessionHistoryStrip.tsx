import { Clock, Download, Trash2 } from 'lucide-react';
import { ConvertedOutput } from '../types/converter';
import { formatFileSize } from '../utils/fileHelpers';

interface SessionHistoryStripProps {
  items: ConvertedOutput[];
  onDownloadItem: (item: ConvertedOutput) => void;
  onRemoveItem: (id: string) => void;
}

/**
 * Volatile in-memory session drawer displayed below the converter card once
 * at least one file has been processed in the current tab.
 */
export function SessionHistoryStrip({
  items,
  onDownloadItem,
  onRemoveItem,
}: SessionHistoryStripProps) {
  if (items.length === 0) return null;

  return (
    <section
      aria-label="Recent session conversions"
      className="mx-auto mt-4 w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white/95 p-4 shadow-sm backdrop-blur-xs dark:border-[#2D3748] dark:bg-[#161B26]/95 lg:mx-0"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#0F172A] uppercase dark:text-[#F8FAFC]">
          <Clock className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
          <span>Session History (RAM only)</span>
        </div>
        <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
          {items.length} {items.length === 1 ? 'output' : 'outputs'}
        </span>
      </div>

      <ul className="space-y-2">
        {items.map((item) => {
          const savedPct =
            item.formatId === 'compress' &&
            item.sourceSizeBytes > 0 &&
            item.sizeBytes < item.sourceSizeBytes
              ? Math.round(
                  ((item.sourceSizeBytes - item.sizeBytes) / item.sourceSizeBytes) * 100,
                )
              : 0;

          return (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 dark:border-[#2D3748] dark:bg-[#0B0F19]/80"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {item.filename}
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {item.formatId.toUpperCase()} • {formatFileSize(item.sizeBytes)}
                  {savedPct > 0 ? ` (-${savedPct}%)` : ''}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onDownloadItem(item)}
                  aria-label={`Download ${item.filename}`}
                  className="inline-flex h-10 items-center gap-1 rounded-lg bg-[#10B981]/15 px-2.5 text-xs font-semibold text-[#059669] transition-colors hover:bg-[#10B981]/25 dark:text-[#34D399]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveItem(item.id)}
                  aria-label={`Remove ${item.filename} from session history`}
                  className="flex h-10 w-9 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#E2E8F0] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

import { ChangeEvent, useRef } from 'react';
import { ArrowDown, ArrowUp, FileText, Image as ImageIcon, Plus, X } from 'lucide-react';
import { SelectedFileInfo } from '../types/converter';
import { formatFileSize } from '../utils/fileHelpers';

interface FileCardProps {
  files: SelectedFileInfo[];
  onRemove: (fileId: string) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onAddMore: (files: FileList | File[]) => void;
  disabled?: boolean;
}

/**
 * Displays the selected file queue with live PDF page-1 / image thumbnails,
 * page counts, truncated filenames, reorder controls, and 44x44px remove triggers.
 */
export function FileCard({
  files,
  onRemove,
  onReorder,
  onAddMore,
  disabled = false,
}: FileCardProps) {
  const addInputRef = useRef<HTMLInputElement | null>(null);
  const primaryKind = files[0]?.kind ?? 'pdf';
  const totalBytes = files.reduce((acc, item) => acc + item.sizeBytes, 0);

  const handleAddInput = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      onAddMore(event.target.files);
    }
    event.target.value = '';
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
          {files.length === 1
            ? 'Selected file'
            : `${files.length} files queued (${formatFileSize(totalBytes)})`}
        </span>

        <button
          type="button"
          onClick={() => addInputRef.current?.click()}
          disabled={disabled}
          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-semibold text-[#2563EB] transition-colors hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#2D3748] dark:bg-[#0F172A] dark:text-[#60A5FA] dark:hover:bg-[#1E293B]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{primaryKind === 'image' ? 'Add Images' : 'Add PDF to Merge'}</span>
        </button>

        <input
          ref={addInputRef}
          type="file"
          multiple
          accept={
            primaryKind === 'image'
              ? '.jpg,.jpeg,.png,image/jpeg,image/png'
              : '.pdf,application/pdf'
          }
          onChange={handleAddInput}
          className="sr-only"
          aria-hidden="true"
          tabIndex={-1}
        />
      </div>

      <ul className="space-y-2">
        {files.map((file, index) => (
          <li
            key={file.id}
            className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 transition-colors dark:border-[#2D3748] dark:bg-[#0F172A]/80"
          >
            {/* 48x64 live PDF thumbnail or image preview */}
            <div className="relative flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#E2E8F0] bg-white shadow-xs dark:border-[#2D3748] dark:bg-[#161B26]">
              {file.thumbnailUrl ? (
                <img
                  src={file.thumbnailUrl}
                  alt={`Preview of ${file.name}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-0.5 text-[#2563EB] dark:text-[#60A5FA]">
                  {file.kind === 'image' ? (
                    <ImageIcon className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  )}
                  <span className="text-[10px] font-bold leading-none tracking-wider">
                    {file.extension}
                  </span>
                </div>
              )}

              <span className="absolute right-0.5 bottom-0.5 rounded bg-[#0F172A]/80 px-1 py-0.5 text-[9px] font-semibold leading-none text-white">
                {file.extension}
              </span>
            </div>

            {/* Filename + metadata (min-w-0 required for flex truncate) */}
            <div className="min-w-0 flex-1">
              <p
                className="truncate text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
                title={file.name}
              >
                {file.name}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                <span>{formatFileSize(file.sizeBytes)}</span>
                {typeof file.pageCount === 'number' && (
                  <span className="rounded-md bg-[#EFF6FF] px-1.5 py-0.5 font-medium text-[#2563EB] dark:bg-[#1E293B] dark:text-[#60A5FA]">
                    {file.pageCount} {file.pageCount === 1 ? 'page' : 'pages'}
                  </span>
                )}
                {file.isEncrypted && (
                  <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    Password protected (unlock before converting)
                  </span>
                )}
              </div>
            </div>

            {/* Reorder controls when 2+ files are queued */}
            {files.length > 1 && (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onReorder(index, index - 1)}
                  disabled={disabled || index === 0}
                  aria-label={`Move ${file.name} up`}
                  className="flex h-11 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] transition-colors hover:text-[#0F172A] disabled:opacity-35 dark:border-[#2D3748] dark:bg-[#161B26] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onReorder(index, index + 1)}
                  disabled={disabled || index === files.length - 1}
                  aria-label={`Move ${file.name} down`}
                  className="flex h-11 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] transition-colors hover:text-[#0F172A] disabled:opacity-35 dark:border-[#2D3748] dark:bg-[#161B26] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                >
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* 44px × 44px accessible remove button */}
            <button
              type="button"
              onClick={() => onRemove(file.id)}
              disabled={disabled}
              aria-label={`Remove ${file.name}`}
              title={`Remove ${file.name}`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#64748B] transition-colors hover:bg-[#E2E8F0]/70 hover:text-[#0F172A] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-40 dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

import { ChangeEvent, DragEvent, useRef, useState } from 'react';
import { UploadCloud, FileUp, Lock } from 'lucide-react';
import { useTouchDevice } from '../hooks/useTouchDevice';

interface DropzoneProps {
  onFilesSelect: (files: FileList | File[]) => void;
  disabled?: boolean;
}

/**
 * Adaptive file dropzone:
 * - Idle: 2px dashed #CBD5E1 border
 * - Desktop drag-over: scale-[1.015], solid #2563EB border, #EFF6FF tint
 * - Touch screens: adapts prompt copy to "Tap to select a file"
 * - Multi-file aware: supports single PDF, multiple PDFs (Merge), or JPG/PNG photos (Images to PDF)
 */
export function Dropzone({ onFilesSelect, disabled = false }: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const isTouch = useTouchDevice();

  const openFilePicker = () => {
    if (disabled) return;
    inputRef.current?.click();
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      onFilesSelect(files);
    }
    event.target.value = '';
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (disabled) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (disabled) return;
    event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (disabled) return;

    const files = event.dataTransfer.files;
    if (files && files.length > 0) {
      onFilesSelect(files);
    }
  };

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label={isTouch ? 'Tap to select PDF or image files' : 'Drag and drop PDF or image files here or click to browse'}
      onClick={openFilePicker}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openFilePicker();
        }
      }}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={[
        'group relative flex min-h-[216px] cursor-pointer flex-col items-center justify-center rounded-xl px-4 py-8 text-center transition-all duration-200 select-none',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]',
        isDragging
          ? 'scale-[1.015] border-2 border-solid border-[#2563EB] bg-[#EFF6FF] shadow-md dark:bg-[#1E293B]'
          : 'border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC]/60 hover:border-[#2563EB]/60 hover:bg-[#EFF6FF]/45 dark:border-[#334155] dark:bg-[#0F172A]/45 dark:hover:border-[#3B82F6]/60 dark:hover:bg-[#1E293B]/60',
        disabled ? 'pointer-events-none opacity-60' : '',
      ].join(' ')}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,application/pdf,.jpg,.jpeg,.png,image/jpeg,image/png"
        onChange={handleInputChange}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />

      <div
        className={[
          'mb-4 flex h-14 w-14 items-center justify-center rounded-2xl transition-colors duration-200',
          isDragging
            ? 'bg-[#2563EB] text-white'
            : 'bg-[#EFF6FF] text-[#2563EB] group-hover:bg-[#2563EB] group-hover:text-white dark:bg-[#1E293B] dark:text-[#60A5FA]',
        ].join(' ')}
      >
        {isTouch ? (
          <FileUp className="h-7 w-7" aria-hidden="true" />
        ) : (
          <UploadCloud className="h-7 w-7" aria-hidden="true" />
        )}
      </div>

      <p className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
        {isDragging
          ? 'Release to load files'
          : isTouch
            ? 'Tap to select a file'
            : 'Drag & drop your file(s) here'}
      </p>

      <p className="mt-1.5 text-sm text-[#64748B] dark:text-[#94A3B8]">
        {isTouch
          ? 'PDF, JPG, or PNG • up to 100 MB'
          : 'or click to browse • PDF (single/merge), JPG or PNG'}
      </p>

      <div className="mt-5 inline-flex min-h-12 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-medium text-[#0F172A] shadow-xs transition-transform duration-150 group-active:scale-[0.98] dark:border-[#2D3748] dark:bg-[#161B26] dark:text-[#F8FAFC]">
        {isTouch ? 'Choose Files' : 'Browse Computer'}
      </div>

      <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
        <Lock className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
        <span>Files stay strictly inside your browser</span>
      </p>
    </div>
  );
}

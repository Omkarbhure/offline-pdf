import { Check, Loader2 } from 'lucide-react';

interface ConversionProgressProps {
  progress: number;
  statusLabel: string;
}

const STEPPER_NODES = [
  { id: 'read', label: 'Read', threshold: 0 },
  { id: 'process', label: 'Process', threshold: 34 },
  { id: 'package', label: 'Package', threshold: 74 },
] as const;

/**
 * State 3 visual progress indicator with a 3-node pipeline stepper,
 * Trust Blue (#2563EB) shimmer fill, and dynamic status copy.
 */
export function ConversionProgress({ progress, statusLabel }: ConversionProgressProps) {
  const clampedProgress = Math.min(100, Math.max(0, Math.round(progress)));

  return (
    <div
      className="rounded-xl border border-[#E2E8F0] bg-[#EFF6FF]/65 p-4 dark:border-[#2D3748] dark:bg-[#1E293B]/65"
      role="status"
      aria-live="polite"
    >
      {/* 3-Node Pipeline Stepper */}
      <div className="mb-3.5 grid grid-cols-3 gap-2">
        {STEPPER_NODES.map((node, idx) => {
          const nextThreshold = STEPPER_NODES[idx + 1]?.threshold ?? 101;
          const isCompleted = clampedProgress >= nextThreshold || clampedProgress === 100;
          const isActive = !isCompleted && clampedProgress >= node.threshold;

          return (
            <div key={node.id} className="flex items-center gap-2">
              <div
                className={[
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition-colors duration-200',
                  isCompleted
                    ? 'bg-[#10B981] text-white'
                    : isActive
                      ? 'bg-[#2563EB] text-white ring-4 ring-[#2563EB]/20'
                      : 'border border-[#CBD5E1] bg-white text-[#64748B] dark:border-[#334155] dark:bg-[#161B26] dark:text-[#94A3B8]',
                ].join(' ')}
              >
                {isCompleted ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  idx + 1
                )}
              </div>
              <span
                className={[
                  'truncate text-xs font-medium',
                  isActive || isCompleted
                    ? 'text-[#0F172A] dark:text-[#F8FAFC]'
                    : 'text-[#64748B] dark:text-[#94A3B8]',
                ].join(' ')}
              >
                {node.label}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mb-2 flex items-center justify-between gap-2 text-sm">
        <span className="inline-flex items-center gap-2 font-medium text-[#0F172A] dark:text-[#F8FAFC]">
          <Loader2 className="h-4 w-4 animate-spin text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
          <span>{statusLabel}</span>
        </span>
        <span className="font-semibold tabular-nums text-[#2563EB] dark:text-[#60A5FA]">
          {clampedProgress}%
        </span>
      </div>

      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#0B0F19]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clampedProgress}
      >
        <div
          className="relative h-full overflow-hidden rounded-full bg-[#2563EB] transition-[width] duration-150 ease-out"
          style={{ width: `${clampedProgress}%` }}
        >
          <span
            aria-hidden="true"
            className="animate-progress-shimmer absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent"
          />
        </div>
      </div>
    </div>
  );
}

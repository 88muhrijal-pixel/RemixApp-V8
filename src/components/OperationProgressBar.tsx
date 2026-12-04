import { AnimatePresence, motion } from 'motion/react';

export type ProgressTone = 'mint' | 'blue' | 'amber';

interface OperationProgressBarProps {
  active: boolean;
  label: string;
  progress?: number | null;
  tone?: ProgressTone;
  variant?: 'banner' | 'inline';
  className?: string;
}

const TONE_STYLES: Record<
  ProgressTone,
  {
    border: string;
    bg: string;
    track: string;
    fill: string;
    spinner: string;
    text: string;
  }
> = {
  mint: {
    border: 'border-emerald-200/90 dark:border-emerald-900/60',
    bg: 'bg-white dark:bg-slate-900',
    track: 'bg-emerald-100 dark:bg-emerald-950/60',
    fill: 'bg-gradient-to-r from-[#0EB983] via-[#1ED79C] to-[#00A65A]',
    spinner: 'border-emerald-500 border-t-transparent',
    text: 'text-emerald-700 dark:text-emerald-400',
  },
  blue: {
    border: 'border-sky-200/90 dark:border-sky-900/60',
    bg: 'bg-white dark:bg-slate-900',
    track: 'bg-sky-100 dark:bg-sky-950/60',
    fill: 'bg-gradient-to-r from-[#367FA9] via-[#3C8DBC] to-[#56A8D8]',
    spinner: 'border-[#3C8DBC] border-t-transparent dark:border-sky-400 dark:border-t-transparent',
    text: 'text-[#367FA9] dark:text-sky-400',
  },
  amber: {
    border: 'border-amber-200/90 dark:border-amber-900/60',
    bg: 'bg-white dark:bg-slate-900',
    track: 'bg-amber-100 dark:bg-amber-950/60',
    fill: 'bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FBBF24]',
    spinner: 'border-amber-500 border-t-transparent',
    text: 'text-amber-700 dark:text-amber-400',
  },
};

export function OperationProgressBar({
  active,
  label,
  progress = null,
  tone = 'blue',
  variant = 'banner',
  className = '',
}: OperationProgressBarProps) {
  const styles = TONE_STYLES[tone];
  const isDeterminate =
    typeof progress === 'number' && !Number.isNaN(progress);
  const clamped = isDeterminate
    ? Math.max(0, Math.min(100, Math.round(progress)))
    : 0;

  return (
    <AnimatePresence initial={false}>
      {active && (
        <motion.div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={isDeterminate ? clamped : undefined}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className={
            variant === 'banner'
              ? `no-print rounded-2xl border ${styles.border} ${styles.bg} px-4 py-3 shadow-xs ${className}`
              : `no-print border-b border-slate-100 bg-slate-50/80 px-5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40 ${className}`
          }
        >
          <div className="mb-2 flex items-center justify-between gap-3 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`inline-block h-3 w-3 shrink-0 animate-spin rounded-full border-2 ${styles.spinner}`}
                aria-hidden="true"
              />
              <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                {label}
              </span>
            </div>
            <span
              className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${styles.text}`}
            >
              {isDeterminate ? `${clamped}%` : 'Memproses...'}
            </span>
          </div>

          <div
            className={`relative h-1.5 w-full overflow-hidden rounded-full ${styles.track}`}
          >
            {isDeterminate ? (
              <motion.div
                className={`h-full rounded-full ${styles.fill}`}
                initial={{ width: '0%' }}
                animate={{ width: `${clamped}%` }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
              />
            ) : (
              <motion.div
                className={`absolute inset-y-0 w-2/5 rounded-full ${styles.fill}`}
                initial={{ x: '-100%' }}
                animate={{ x: ['-100%', '260%'] }}
                transition={{
                  duration: 1.15,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
              />
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

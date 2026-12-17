import React from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, Sparkles, XCircle } from 'lucide-react';
import { useReducedMotion } from '../../hooks/useMotion';

interface GenerationProgressProps {
  isGenerating: boolean;
  progress: number;
  generatedCount: number;
  totalRequested: number;
  statusMessage: string;
  error: string | null;
  warning?: string | null;
  onCancel: () => void;
  onRetry?: () => void;
}

export const GenerationProgress: React.FC<GenerationProgressProps> = ({
  isGenerating,
  progress,
  generatedCount,
  totalRequested,
  statusMessage,
  error,
  warning,
  onCancel,
  onRetry,
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (!isGenerating && !error && !warning && generatedCount === 0 && !statusMessage) {
    return null;
  }

  const clampedProgress = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
      role="status"
      aria-live="polite"
      className="rounded-2xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-4 sm:p-5 shadow-xs space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {isGenerating ? (
            <div className="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-950/40 text-brand-red flex items-center justify-center shrink-0">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            </div>
          ) : error ? (
            <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <AlertCircle className="w-4 h-4" aria-hidden="true" />
            </div>
          ) : (
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              {generatedCount > 0 ? (
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              )}
            </div>
          )}

          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
              {isGenerating
                ? 'Streaming AI Questions...'
                : error
                ? 'Generation Failed'
                : 'Generation Status'}
            </div>
            <p className="text-xs text-slate-500 dark:text-[#A7AFBD] truncate">
              {error || warning || statusMessage}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {totalRequested > 0 && (
            <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#15171C] text-slate-700 dark:text-slate-200">
              {generatedCount} / {totalRequested} Qs
            </span>
          )}

          {isGenerating && (
            <button
              type="button"
              onClick={onCancel}
              className="no-min-touch inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors"
            >
              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          )}

          {!isGenerating && error && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="no-min-touch inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-red text-white text-xs font-bold hover:bg-brand-darkred transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div className="space-y-1">
        <div
          role="progressbar"
          aria-valuenow={clampedProgress}
          aria-valuemin={0}
          aria-valuemax={100}
          className="w-full h-2 rounded-full bg-slate-100 dark:bg-[#1A1D23] overflow-hidden"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-300 ease-out ${
              error ? 'bg-rose-500' : isGenerating ? 'bg-brand-red' : 'bg-emerald-500'
            }`}
            style={{ width: `${clampedProgress}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] font-medium text-slate-400 dark:text-[#7F8795]">
          <span>{isGenerating ? 'Live SSE stream active' : error ? 'Interrupted' : 'Ready'}</span>
          <span>{clampedProgress}%</span>
        </div>
      </div>
    </motion.div>
  );
};

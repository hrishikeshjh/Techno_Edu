import React from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import { motion } from 'framer-motion';

export interface LockOverlayProps {
  requirement: string;
  title?: string;
  compact?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export const LockOverlay: React.FC<LockOverlayProps> = ({
  requirement,
  title = 'Locked Content',
  compact = false,
  actionLabel,
  onAction,
  className = '',
}) => {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={`flex flex-col items-center justify-center text-center bg-gray-900/80 backdrop-blur-[2px] text-white ${
        compact ? 'p-3 gap-1.5' : 'p-5 gap-2.5'
      } ${className}`}
      role="status"
      aria-label={`${title}: ${requirement}`}
    >
      <div
        className={`${
          compact ? 'w-8 h-8' : 'w-11 h-11'
        } rounded-full bg-gray-800/90 border border-gray-600 flex items-center justify-center text-gray-200`}
      >
        <Lock className={compact ? 'w-4 h-4' : 'w-5 h-5'} aria-hidden="true" />
      </div>
      {!compact && (
        <div className="text-xs font-extrabold tracking-tight text-white">{title}</div>
      )}
      <p
        className={`${
          compact ? 'text-[10px]' : 'text-xs'
        } text-gray-200 leading-snug max-w-[260px] flex items-center justify-center gap-1`}
      >
        {!compact && <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />}
        <span>{requirement}</span>
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 px-3 py-1.5 rounded-lg bg-brand-red hover:bg-brand-darkred text-white text-[11px] font-bold transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </motion.div>
  );
};

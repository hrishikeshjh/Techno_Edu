import React from 'react';
import { motion } from 'framer-motion';
import { formatDurationSeconds } from '../../lib/roadmapApi';

export interface ProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  locked?: boolean;
  completed?: boolean;
  watchTimeSeconds?: number;
  durationSeconds?: number;
  label?: string;
  showPercentText?: boolean;
  className?: string;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  percent,
  size = 44,
  strokeWidth = 4,
  locked = false,
  completed = false,
  watchTimeSeconds,
  durationSeconds,
  label,
  showPercentText = true,
  className = '',
}) => {
  const clamped = Math.min(100, Math.max(0, Math.round(completed ? 100 : percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  const isDone = completed || clamped >= 100;
  const strokeColorClass = locked
    ? 'text-gray-400 dark:text-gray-600'
    : isDone
    ? 'text-green-500'
    : 'text-blue-500';

  const trackColorClass = locked
    ? 'text-gray-200 dark:text-gray-700'
    : isDone
    ? 'text-green-100 dark:text-green-900/50'
    : 'text-blue-100 dark:text-blue-900/40';

  const tooltip =
    typeof watchTimeSeconds === 'number' && typeof durationSeconds === 'number' && durationSeconds > 0
      ? `${formatDurationSeconds(watchTimeSeconds)} / ${formatDurationSeconds(durationSeconds)} watched`
      : `${clamped}% completed`;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || tooltip}
      title={tooltip}
    >
      <svg className="-rotate-90" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className={trackColorClass}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className={strokeColorClass}
        />
      </svg>
      {showPercentText && (
        <span
          className={`absolute text-[10px] font-bold tabular-nums ${
            locked
              ? 'text-gray-400 dark:text-gray-500'
              : isDone
              ? 'text-green-600 dark:text-green-400'
              : 'text-blue-600 dark:text-blue-400'
          }`}
        >
          {clamped}%
        </span>
      )}
    </div>
  );
};

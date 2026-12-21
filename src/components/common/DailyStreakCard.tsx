import React from 'react';
import { motion } from 'framer-motion';
import { Award, Star } from 'lucide-react';

export interface DailyStreakDay {
  date: string;
  label: string;
  active: boolean;
  isToday?: boolean;
}

export interface DailyStreakData {
  currentStreak: number;
  longestStreak: number;
  totalStars: number;
  activeToday: boolean;
  last7Days: DailyStreakDay[];
  milestoneNext: number;
}

interface DailyStreakCardProps {
  streak?: DailyStreakData | null;
  compact?: boolean;
  className?: string;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const DailyStreakCard: React.FC<DailyStreakCardProps> = ({
  streak,
  compact = false,
  className = '',
}) => {
  if (!streak) return null;

  const progressRatio =
    streak.milestoneNext > 0
      ? Math.min(1, Math.max(0, streak.currentStreak / streak.milestoneNext))
      : 0;
  const barScale = Math.max(progressRatio, streak.currentStreak > 0 ? 0.06 : 0);

  if (compact) {
    return (
      <motion.div
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.96 }}
        transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
        title={`${streak.currentStreak}-day streak • ${streak.totalStars} star${streak.totalStars === 1 ? '' : 's'} earned`}
        aria-label={`${streak.currentStreak}-day star streak`}
        className={`no-min-touch inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-amber-200/90 dark:border-amber-800/60 bg-amber-50/90 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-extrabold tabular-nums shadow-xs hover:shadow-sm hover:border-amber-300 dark:hover:border-amber-700 transition-colors ${className}`}
      >
        <Star
          className={`w-3.5 h-3.5 fill-amber-400 text-amber-500 shrink-0 ${
            streak.activeToday ? 'drop-shadow-[0_0_6px_rgba(251,191,36,0.65)]' : ''
          }`}
          aria-hidden="true"
        />
        <span>{streak.currentStreak}</span>
      </motion.div>
    );
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
      aria-label="Daily Star Streak"
      className={`relative overflow-hidden bg-white dark:bg-[#111318] border border-amber-200/80 dark:border-amber-900/40 rounded-3xl p-5 sm:p-6 shadow-sm hover:shadow-md transition-shadow ${className}`}
    >
      {/* Subtle warm ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -left-10 w-44 h-44 rounded-full bg-amber-400/12 dark:bg-amber-500/10 blur-3xl"
      />

      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
        {/* Left: Star Streak Headline */}
        <div className="flex items-center gap-4">
          <motion.div
            initial={{ scale: 0.85, rotate: -10 }}
            animate={{ scale: 1, rotate: 0 }}
            whileHover={{ scale: 1.07, rotate: 6 }}
            transition={{ type: 'spring', stiffness: 320, damping: 18 }}
            className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 via-yellow-400 to-amber-500 flex items-center justify-center shadow-[0_6px_18px_-4px_rgba(245,158,11,0.45)] shrink-0 cursor-default"
          >
            <Star className="w-7 h-7 fill-white text-white" aria-hidden="true" />
          </motion.div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-[#F8FAFC] tabular-nums leading-none">
                {streak.currentStreak}
              </span>
              <span className="text-sm font-bold text-amber-600 dark:text-amber-400">
                Day Star Streak
              </span>
              {streak.activeToday && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.18, type: 'spring', stiffness: 360, damping: 20 }}
                  className="text-[10px] font-extrabold uppercase tracking-wide px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/50"
                >
                  ★ Earned today
                </motion.span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-[#A7AFBD] mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1">
              <span className="inline-flex items-center gap-1 font-semibold">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                {streak.totalStars} total star{streak.totalStars === 1 ? '' : 's'}
              </span>
              <span className="inline-flex items-center gap-1 font-semibold">
                <Award className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                Best: {streak.longestStreak} day{streak.longestStreak === 1 ? '' : 's'}
              </span>
            </p>
          </div>
        </div>

        {/* Right: 7-Day Star Strip */}
        <div className="flex items-center gap-2 sm:gap-2.5 overflow-x-auto pb-1">
          {streak.last7Days.map((day, idx) => (
            <motion.div
              key={day.date}
              initial={{ opacity: 0, y: 8, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              whileHover={{ y: -2 }}
              transition={{
                duration: 0.28,
                delay: idx * 0.04,
                ease: EASE_OUT_EXPO,
              }}
              title={`${day.date}${day.active ? ' — Star earned!' : ' — Missed'}`}
              className={`flex flex-col items-center justify-center w-10 sm:w-11 py-2 rounded-2xl border transition-colors shrink-0 ${
                day.active
                  ? day.isToday
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 dark:border-amber-600 ring-2 ring-amber-400/25 shadow-sm'
                    : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/70'
                  : day.isToday
                  ? 'bg-slate-50 dark:bg-[#15171C] border-dashed border-amber-400 dark:border-amber-600'
                  : 'bg-slate-50/70 dark:bg-[#15171C]/60 border-slate-200/70 dark:border-[#252932]'
              }`}
            >
              <Star
                className={`w-4 h-4 sm:w-5 sm:h-5 ${
                  day.active
                    ? 'fill-amber-400 text-amber-500 drop-shadow-[0_1px_4px_rgba(245,158,11,0.45)]'
                    : 'text-slate-300 dark:text-slate-600'
                }`}
                aria-hidden="true"
              />
              <span
                className={`text-[10px] font-bold mt-1 ${
                  day.isToday
                    ? 'text-amber-600 dark:text-amber-400'
                    : day.active
                    ? 'text-slate-700 dark:text-slate-200'
                    : 'text-slate-400 dark:text-[#737B89]'
                }`}
              >
                {day.isToday ? 'Today' : day.label}
              </span>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Milestone Progress Bar */}
      <div className="relative z-10 mt-4 pt-3 border-t border-slate-100 dark:border-[#1E222B] space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-[#A7AFBD]">
          <span>Next milestone: {streak.milestoneNext}-star streak</span>
          <span className="tabular-nums font-bold text-amber-600 dark:text-amber-400">
            {streak.currentStreak} / {streak.milestoneNext} ★
          </span>
        </div>
        <div className="h-2 rounded-full bg-slate-100 dark:bg-[#1E222B] overflow-hidden">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: barScale }}
            transition={{ duration: 0.7, delay: 0.12, ease: EASE_OUT_EXPO }}
            className="h-full w-full origin-left rounded-full bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500"
          />
        </div>
      </div>
    </motion.section>
  );
};

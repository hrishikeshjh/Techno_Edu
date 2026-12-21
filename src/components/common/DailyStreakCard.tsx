import React from 'react';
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

export const DailyStreakCard: React.FC<DailyStreakCardProps> = ({
  streak,
  compact = false,
  className = '',
}) => {
  if (!streak) return null;

  const progressPct =
    streak.milestoneNext > 0
      ? Math.min(100, Math.round((streak.currentStreak / streak.milestoneNext) * 100))
      : 0;

  if (compact) {
    return (
      <div
        title={`${streak.currentStreak}-day streak • ${streak.totalStars} star${streak.totalStars === 1 ? '' : 's'} earned`}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-extrabold tabular-nums ${className}`}
      >
        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500 shrink-0" aria-hidden="true" />
        <span>{streak.currentStreak}</span>
      </div>
    );
  }

  return (
    <div
      className={`bg-white dark:bg-[#111318] border border-amber-200/80 dark:border-amber-900/40 rounded-3xl p-5 sm:p-6 shadow-sm ${className}`}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
        {/* Left: Star Streak Headline */}
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 via-yellow-400 to-amber-500 flex items-center justify-center shadow-sm shrink-0">
            <Star className="w-7 h-7 fill-white text-white" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-[#F8FAFC] tabular-nums">
                {streak.currentStreak}
              </span>
              <span className="text-sm font-bold text-amber-600 dark:text-amber-400">
                Day Star Streak
              </span>
              {streak.activeToday && (
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                  ★ Earned today
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-[#A7AFBD] mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1 font-semibold">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                {streak.totalStars} total star{streak.totalStars === 1 ? '' : 's'}
              </span>
              <span className="inline-flex items-center gap-1 font-semibold">
                <Award className="w-3.5 h-3.5 text-amber-500" />
                Best: {streak.longestStreak} day{streak.longestStreak === 1 ? '' : 's'}
              </span>
            </p>
          </div>
        </div>

        {/* Right: 7-Day Star Strip */}
        <div className="flex items-center gap-2 sm:gap-2.5 overflow-x-auto pb-1">
          {streak.last7Days.map((day) => (
            <div
              key={day.date}
              title={`${day.date}${day.active ? ' — Star earned!' : ' — Missed'}`}
              className={`flex flex-col items-center justify-center w-10 sm:w-11 py-2 rounded-2xl border transition-colors shrink-0 ${
                day.active
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/70'
                  : day.isToday
                  ? 'bg-slate-50 dark:bg-[#15171C] border-dashed border-amber-400 dark:border-amber-600'
                  : 'bg-slate-50/70 dark:bg-[#15171C]/60 border-slate-200/70 dark:border-[#252932]'
              }`}
            >
              <Star
                className={`w-4 h-4 sm:w-5 sm:h-5 ${
                  day.active
                    ? 'fill-amber-400 text-amber-500 drop-shadow-xs'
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
            </div>
          ))}
        </div>
      </div>

      {/* Milestone Progress Bar */}
      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#1E222B] space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-[#A7AFBD]">
          <span>Next milestone: {streak.milestoneNext}-star streak</span>
          <span className="tabular-nums font-bold text-amber-600 dark:text-amber-400">
            {streak.currentStreak} / {streak.milestoneNext} ★
          </span>
        </div>
        <div className="h-2 rounded-full bg-slate-100 dark:bg-[#1E222B] overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-500 transition-all duration-500"
            style={{ width: `${Math.max(progressPct, streak.currentStreak > 0 ? 6 : 0)}%` }}
          />
        </div>
      </div>
    </div>
  );
};

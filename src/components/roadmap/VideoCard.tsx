import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, Lock, Play, Star, Unlock } from 'lucide-react';
import type { VideoProgress } from '../../types/roadmap';
import { formatCompactViews, formatDurationSeconds } from '../../lib/roadmapApi';
import { getYouTubeThumbnailUrl, handleYouTubeThumbnailError } from '../../utils/youtubeThumb';
import { ProgressRing } from './ProgressRing';
import { LockOverlay } from './LockOverlay';

export interface VideoCardProps {
  video: VideoProgress;
  examId: string;
  nodeId: string;
  isActive?: boolean;
  onSelect?: (video: VideoProgress) => void;
}

export const VideoCard: React.FC<VideoCardProps> = ({
  video,
  examId,
  nodeId,
  isActive = false,
  onSelect,
}) => {
  const duration = Math.max(0, video.duration || 0);
  const watchTime = video.completed ? duration : Math.min(duration || video.watchTime, video.watchTime || 0);
  const percent =
    typeof video.percent === 'number'
      ? video.percent
      : video.completed
      ? 100
      : duration > 0
      ? Math.min(100, Math.round((watchTime / duration) * 100))
      : 0;

  const isStarted = !video.completed && watchTime > 0;
  const rating = video.qualityScore
    ? (3.8 + Math.min(1, video.qualityScore) * 1.1).toFixed(1)
    : '4.7';

  const watchUrl = `/watch/${encodeURIComponent(video.videoId)}?examId=${encodeURIComponent(
    examId
  )}&nodeId=${encodeURIComponent(nodeId)}`;

  return (
    <motion.article
      layout
      whileHover={video.locked ? undefined : { y: -3 }}
      transition={{ duration: 0.18 }}
      className={`group rounded-2xl border overflow-hidden flex flex-col justify-between transition-all ${
        video.locked
          ? 'bg-gray-100/80 dark:bg-[#0D0F14] border-gray-200 dark:border-[#1E222B] opacity-85'
          : isActive
          ? 'bg-white dark:bg-[#15171C] border-blue-500 ring-2 ring-blue-500/20 shadow-md'
          : video.completed
          ? 'bg-white dark:bg-[#111318] border-green-300 dark:border-green-900/50 shadow-sm hover:shadow-md'
          : 'bg-white dark:bg-[#111318] border-slate-200 dark:border-[#252932] shadow-sm hover:shadow-md'
      }`}
    >
      {/* Thumbnail + Lock Overlay */}
      <div className="relative aspect-video bg-slate-900 overflow-hidden">
        <img
          src={getYouTubeThumbnailUrl(video.videoId, video.thumbnail)}
          onError={(e) => handleYouTubeThumbnailError(e, video.videoId)}
          alt={video.title}
          loading="lazy"
          className={`w-full h-full object-cover transition-transform duration-300 ${
            video.locked ? 'grayscale blur-[1px] scale-100' : 'group-hover:scale-105'
          }`}
        />

        {/* Order badge */}
        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/75 text-white text-[10px] font-bold">
          #{video.order}
        </span>

        {/* Duration badge */}
        <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/80 text-white text-[10px] font-bold tabular-nums">
          {video.durationFormatted || formatDurationSeconds(duration)}
        </span>

        {video.locked && (
          <LockOverlay
            compact
            requirement={video.unlockRequirement || 'Complete previous video (≥90%) to unlock'}
            className="absolute inset-0"
          />
        )}
      </div>

      {/* Card Body */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
        <div className="space-y-2.5">
          {/* Top row: Progress ring + Lock status + Title */}
          <div className="flex items-start gap-3">
            <ProgressRing
              percent={percent}
              size={42}
              strokeWidth={4}
              locked={video.locked}
              completed={video.completed}
              watchTimeSeconds={watchTime}
              durationSeconds={duration}
              label={`${video.title} progress`}
            />

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 mb-0.5">
                {video.locked ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-gray-500 dark:text-gray-400">
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    Locked
                  </span>
                ) : video.completed ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 dark:text-green-400">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    Completed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 dark:text-blue-400">
                    <Unlock className="w-3 h-3" aria-hidden="true" />
                    {isStarted ? 'In Progress' : 'Unlocked'}
                  </span>
                )}
              </div>

              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-[#F8FAFC] line-clamp-2 leading-snug">
                {video.title}
              </h3>
            </div>
          </div>

          {/* Progress Bar + Time */}
          <div className="space-y-1">
            <div className="w-full h-1.5 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
              <motion.div
                className={`h-full rounded-full ${
                  video.locked
                    ? 'bg-gray-400'
                    : video.completed
                    ? 'bg-green-500'
                    : 'bg-blue-500'
                }`}
                initial={{ width: 0 }}
                animate={{ width: `${percent}%` }}
                transition={{ duration: 0.4, ease: 'easeOut' }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-[#A7AFBD] tabular-nums">
              <span>
                {formatDurationSeconds(watchTime)} / {formatDurationSeconds(duration)}
              </span>
              <span>{percent}%</span>
            </div>
          </div>

          {/* Channel + Stats */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#7F8795]">
            <span className="font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[140px]">
              {video.channel}
            </span>
            {typeof video.viewCount === 'number' && video.viewCount > 0 && (
              <>
                <span>•</span>
                <span>{formatCompactViews(video.viewCount)}</span>
              </>
            )}
            <span>•</span>
            <span className="inline-flex items-center gap-0.5 text-amber-500 font-semibold">
              {rating}
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" aria-hidden="true" />
            </span>
          </div>
        </div>

        {/* Action Row */}
        <div className="pt-2 border-t border-slate-100 dark:border-[#252932] flex items-center justify-between gap-2">
          {video.locked ? (
            <button
              type="button"
              onClick={() => onSelect?.(video)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-300 text-xs font-bold cursor-not-allowed"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Locked: Complete Previous</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onSelect?.(video)}
                className={`btn-press flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors ${
                  video.completed
                    ? 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 hover:bg-green-200/70'
                    : 'bg-blue-500 hover:bg-blue-600 text-white shadow-xs'
                }`}
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>{video.completed ? 'Rewatch' : isStarted ? 'Continue' : 'Watch Lecture'}</span>
              </button>
              <Link
                to={watchUrl}
                className="btn-press px-3 py-2 rounded-xl border border-slate-200 dark:border-[#252932] text-xs font-bold text-slate-600 dark:text-[#A7AFBD] hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                title="Open full-screen Watch studio"
              >
                Studio
              </Link>
            </>
          )}
        </div>
      </div>
    </motion.article>
  );
};

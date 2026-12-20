import React from 'react';
import { CheckCircle2, Clock, Lock, PlayCircle } from 'lucide-react';
import type { VideoProgress } from '../../types/roadmap';
import { formatDurationSeconds } from '../../lib/roadmapApi';

export interface VideoQueueProps {
  videos: VideoProgress[];
  activeVideoId?: string | null;
  onSelectVideo: (video: VideoProgress) => void;
  title?: string;
}

export const VideoQueue: React.FC<VideoQueueProps> = ({
  videos,
  activeVideoId,
  onSelectVideo,
  title = 'Lecture Queue',
}) => {
  const completedCount = videos.filter((v) => v.completed).length;

  return (
    <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl overflow-hidden shadow-sm">
      <div className="px-4 py-3.5 border-b border-slate-100 dark:border-[#252932] flex items-center justify-between">
        <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
          {title}
        </h3>
        <span className="text-[11px] font-bold text-slate-500 dark:text-[#A7AFBD]">
          {completedCount}/{videos.length} done
        </span>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-[#252932] max-h-[420px] overflow-y-auto">
        {videos.map((vid, idx) => {
          const isCurrent = vid.videoId === activeVideoId;
          const pct = vid.completed
            ? 100
            : vid.duration > 0
            ? Math.min(100, Math.round(((vid.watchTime || 0) / vid.duration) * 100))
            : 0;

          return (
            <button
              key={vid.videoId}
              type="button"
              onClick={() => onSelectVideo(vid)}
              className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors ${
                vid.locked
                  ? 'opacity-65 bg-gray-50/60 dark:bg-[#0C0E13] cursor-not-allowed'
                  : isCurrent
                  ? 'bg-blue-50/70 dark:bg-blue-950/25'
                  : 'hover:bg-slate-50 dark:hover:bg-[#15171C]'
              }`}
            >
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                  vid.locked
                    ? 'bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400'
                    : vid.completed
                    ? 'bg-green-500 text-white'
                    : isCurrent
                    ? 'bg-blue-500 text-white'
                    : 'bg-slate-100 dark:bg-[#1E222B] text-slate-600 dark:text-slate-300'
                }`}
              >
                {vid.locked ? (
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                ) : vid.completed ? (
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                ) : isCurrent ? (
                  <PlayCircle className="w-4 h-4" aria-hidden="true" />
                ) : (
                  idx + 1
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC] line-clamp-2 leading-snug">
                  {vid.title}
                </div>

                <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-[#7F8795]">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    {vid.durationFormatted || formatDurationSeconds(vid.duration)}
                  </span>
                  <span>•</span>
                  <span className="truncate">{vid.channel}</span>
                </div>

                {vid.locked ? (
                  <p className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                    {vid.unlockRequirement || 'Complete previous lecture to unlock'}
                  </p>
                ) : (
                  <div className="w-full h-1 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${vid.completed ? 'bg-green-500' : 'bg-blue-500'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

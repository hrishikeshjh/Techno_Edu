import React from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  Unlock,
} from 'lucide-react';
import type { RoadmapNode as RoadmapNodeType, VideoProgress } from '../../types/roadmap';
import { ProgressRing } from './ProgressRing';
import { VideoCard } from './VideoCard';
import { LockOverlay } from './LockOverlay';

export interface RoadmapNodeProps {
  node: RoadmapNodeType;
  examId: string;
  activeVideoId?: string | null;
  onSelectVideo: (node: RoadmapNodeType, video: VideoProgress) => void;
  showHeaderLink?: boolean;
}

export const RoadmapNode: React.FC<RoadmapNodeProps> = ({
  node,
  examId,
  activeVideoId,
  onSelectVideo,
  showHeaderLink = true,
}) => {
  const completedCount = node.videos.filter((v) => v.completed).length;

  return (
    <section
      className="relative bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl overflow-hidden shadow-sm"
      aria-label={`Module ${node.order}: ${node.title}`}
    >
      {/* Header */}
      <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-[#252932] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4 min-w-0">
          <ProgressRing
            percent={node.completionPercent}
            size={54}
            strokeWidth={5}
            locked={node.isLocked}
            completed={node.completed}
            label={`${node.title} completion`}
          />

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#1E222B] text-slate-700 dark:text-slate-300">
                Module {node.order}
              </span>
              {node.difficulty && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-red-50 dark:bg-brand-red/15 text-brand-red">
                  {node.difficulty}
                </span>
              )}
              {node.isLocked ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-gray-500 dark:text-gray-400">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  Locked
                </span>
              ) : node.completed ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 dark:text-green-400">
                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                  Module Complete
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 dark:text-blue-400">
                  <Unlock className="w-3 h-3" aria-hidden="true" />
                  Unlocked
                </span>
              )}
            </div>

            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-[#F8FAFC] leading-snug">
              {node.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#A7AFBD] line-clamp-2">
              {node.description}
            </p>
          </div>
        </div>

        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 text-xs font-semibold text-slate-500 dark:text-[#A7AFBD]">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              {node.estimatedHours}h
            </span>
            <span>
              {completedCount}/{node.videos.length} lectures
            </span>
          </div>

          {showHeaderLink && !node.isLocked && (
            <Link
              to={`/roadmap/${encodeURIComponent(examId)}/node/${encodeURIComponent(node.id)}`}
              className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
            >
              <span>Open Module View</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          )}
        </div>
      </div>

      {/* Node Progress Bar */}
      <div className="px-5 sm:px-6 pt-3">
        <div className="w-full h-1.5 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              node.isLocked
                ? 'bg-gray-400'
                : node.completed
                ? 'bg-green-500'
                : 'bg-blue-500'
            }`}
            style={{ width: `${node.completionPercent}%` }}
          />
        </div>
      </div>

      {/* Videos Grid or Locked Node Overlay */}
      <div className="relative p-5 sm:p-6">
        {node.isLocked && (
          <LockOverlay
            title={`Module ${node.order} Locked`}
            requirement={
              node.unlockReason ||
              'Complete at least 80% of the previous module to unlock these lectures.'
            }
            className="rounded-2xl mb-4"
          />
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {node.videos.map((video) => (
            <VideoCard
              key={video.videoId}
              video={video}
              examId={examId}
              nodeId={node.id}
              isActive={video.videoId === activeVideoId}
              onSelect={(vid) => onSelectVideo(node, vid)}
            />
          ))}
        </div>

        {/* Supplementary Node Study Resources */}
        {node.resources && node.resources.length > 0 && !node.isLocked && (
          <div className="mt-6 pt-5 border-t border-slate-100 dark:border-[#252932]">
            <div className="flex items-center gap-2 text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-3">
              <BookOpen className="w-4 h-4 text-brand-red" aria-hidden="true" />
              <span>Companion Notes &amp; Study Resources</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {node.resources.map((res) => (
                <div
                  key={res.id}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {res.title}
                    </span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-white dark:bg-[#111318] text-slate-500">
                      {res.type.replace('_', ' ')}
                    </span>
                  </div>
                  {res.summary && (
                    <p className="text-[11px] text-slate-600 dark:text-[#A7AFBD] leading-relaxed">
                      {res.summary}
                    </p>
                  )}
                  {res.keyPoints && res.keyPoints.length > 0 && (
                    <ul className="text-[11px] text-slate-600 dark:text-[#A7AFBD] list-disc pl-4 space-y-0.5">
                      {res.keyPoints.slice(0, 3).map((pt, i) => (
                        <li key={i}>{pt}</li>
                      ))}
                    </ul>
                  )}
                  {res.url && (
                    <a
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-red hover:underline pt-1"
                    >
                      <span>Open Resource</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

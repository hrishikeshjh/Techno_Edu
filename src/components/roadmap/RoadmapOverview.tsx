import React from 'react';
import { Award, CheckCircle2, Clock, Lock, PlayCircle } from 'lucide-react';
import type { ExamRoadmapTree, RoadmapNode as RoadmapNodeType, VideoProgress } from '../../types/roadmap';
import { ProgressRing } from './ProgressRing';
import { RoadmapNode } from './RoadmapNode';
import { LockOverlay } from './LockOverlay';

export interface RoadmapOverviewProps {
  roadmap: ExamRoadmapTree;
  activeNodeId?: string | null;
  activeVideoId?: string | null;
  onSelectNode: (node: RoadmapNodeType) => void;
  onSelectVideo: (node: RoadmapNodeType, video: VideoProgress) => void;
  onEnrollExam?: () => void;
}

export const RoadmapOverview: React.FC<RoadmapOverviewProps> = ({
  roadmap,
  activeNodeId,
  activeVideoId,
  onSelectNode,
  onSelectVideo,
  onEnrollExam,
}) => {
  const activeNode =
    roadmap.nodes.find((n) => n.id === activeNodeId) || roadmap.nodes[0] || null;

  return (
    <div className="space-y-6">
      {/* Top Coursera-style Progress Banner */}
      <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <ProgressRing
              percent={roadmap.overallCompletionPercent}
              size={68}
              strokeWidth={6}
              locked={roadmap.examLocked}
              completed={roadmap.overallCompletionPercent >= 100}
              label={`${roadmap.courseName} overall completion`}
            />

            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-md bg-brand-red text-white text-[10px] font-extrabold uppercase">
                  {roadmap.shortCode}
                </span>
                <span className="text-xs font-semibold text-slate-500 dark:text-[#A7AFBD]">
                  {roadmap.completedNodes} of {roadmap.totalNodes} modules complete
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                {roadmap.courseName} Video Roadmap
              </h1>
              <p className="text-xs text-slate-500 dark:text-[#A7AFBD] mt-0.5 max-w-2xl">
                {roadmap.tagline}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932]">
              <div className="text-[10px] font-bold uppercase text-slate-400">Lectures</div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC] mt-0.5 flex items-center gap-1">
                <PlayCircle className="w-3.5 h-3.5 text-blue-500" />
                {roadmap.completedVideos}/{roadmap.totalVideos}
              </div>
            </div>
            <div className="px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932]">
              <div className="text-[10px] font-bold uppercase text-slate-400">Remaining</div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC] mt-0.5 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                {roadmap.remainingHours}h
              </div>
            </div>
            <div className="px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932]">
              <div className="text-[10px] font-bold uppercase text-slate-400">Mastery</div>
              <div className="text-sm font-extrabold text-green-600 dark:text-green-400 mt-0.5 flex items-center gap-1">
                <Award className="w-3.5 h-3.5" />
                {roadmap.overallCompletionPercent}%
              </div>
            </div>
          </div>
        </div>

        {/* Overall Progress Bar */}
        <div className="mt-5 space-y-1.5">
          <div className="w-full h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                roadmap.overallCompletionPercent >= 100 ? 'bg-green-500' : 'bg-blue-500'
              }`}
              style={{ width: `${roadmap.overallCompletionPercent}%` }}
            />
          </div>
          <div className="flex justify-between text-[11px] font-medium text-slate-500 dark:text-[#7F8795]">
            <span>Watch ≥90% of each lecture to unlock the next</span>
            <span>Complete ≥80% of a module to unlock the next module</span>
          </div>
        </div>
      </div>

      {/* Exam Enrollment Gate if locked */}
      {roadmap.examLocked && (
        <LockOverlay
          title={`${roadmap.shortCode} Roadmap Locked`}
          requirement="Enroll in this exam goal to track progress and unlock sequential video lectures."
          actionLabel={onEnrollExam ? `Enroll in ${roadmap.shortCode}` : undefined}
          onAction={onEnrollExam}
          className="rounded-3xl"
        />
      )}

      {/* Horizontal Module Stepper Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {roadmap.nodes.map((node) => {
          const isSelected = activeNode?.id === node.id;
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => onSelectNode(node)}
              className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition-all ${
                node.isLocked
                  ? 'border-gray-200 dark:border-[#252932] bg-gray-100 dark:bg-[#0D0F14] text-gray-500'
                  : isSelected
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300'
                  : 'border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] text-slate-700 dark:text-slate-200 hover:border-blue-400'
              }`}
            >
              {node.isLocked ? (
                <Lock className="w-3.5 h-3.5 text-gray-400" aria-hidden="true" />
              ) : node.completed ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-green-500" aria-hidden="true" />
              ) : (
                <span className="w-4 h-4 rounded-full bg-blue-500 text-white text-[10px] flex items-center justify-center">
                  {node.order}
                </span>
              )}
              <span className="max-w-[180px] truncate">{node.title}</span>
              <span className="text-[10px] opacity-75">{node.completionPercent}%</span>
            </button>
          );
        })}
      </div>

      {/* Active Node Detail */}
      {activeNode && (
        <RoadmapNode
          node={activeNode}
          examId={roadmap.examId}
          activeVideoId={activeVideoId}
          onSelectVideo={onSelectVideo}
        />
      )}
    </div>
  );
};

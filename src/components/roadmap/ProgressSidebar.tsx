import React from 'react';
import { CheckCircle2, Clock, Layers, Lock, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { ExamRoadmapTree, RoadmapExamSummary, RoadmapNode } from '../../types/roadmap';
import { ProgressRing } from './ProgressRing';
import { RoadmapSelector } from './RoadmapSelector';

export interface ProgressSidebarProps {
  exams: RoadmapExamSummary[];
  roadmap: ExamRoadmapTree | null;
  activeExamId: string;
  activeNodeId?: string | null;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onSelectExam: (examId: string) => void;
  onSelectNode: (node: RoadmapNode) => void;
}

export const ProgressSidebar: React.FC<ProgressSidebarProps> = ({
  exams,
  roadmap,
  activeExamId,
  activeNodeId,
  collapsed = false,
  onToggleCollapse,
  onSelectExam,
  onSelectNode,
}) => {
  if (collapsed) {
    return (
      <aside className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-2 flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand roadmap sidebar"
          className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#1E222B] text-slate-600 dark:text-slate-300"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>
        {roadmap && (
          <ProgressRing
            percent={roadmap.overallCompletionPercent}
            size={40}
            strokeWidth={4}
            completed={roadmap.overallCompletionPercent >= 100}
          />
        )}
      </aside>
    );
  }

  return (
    <aside
      className="w-full lg:w-[300px] shrink-0 bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-4 sm:p-5 space-y-5 shadow-sm"
      aria-label="Roadmap navigation sidebar"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-brand-red" aria-hidden="true" />
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Learning Path
          </h2>
        </div>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse roadmap sidebar"
            className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Exam -> Roadmap Picker */}
      <RoadmapSelector
        exams={exams}
        activeExamId={activeExamId}
        onSelectExam={onSelectExam}
      />

      {/* Overall Progress Summary */}
      {roadmap && (
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932] flex items-center gap-3.5">
          <ProgressRing
            percent={roadmap.overallCompletionPercent}
            size={48}
            strokeWidth={4}
            locked={roadmap.examLocked}
            completed={roadmap.overallCompletionPercent >= 100}
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-extrabold text-slate-900 dark:text-[#F8FAFC] truncate">
              {roadmap.shortCode} Progress
            </div>
            <div className="text-[11px] text-slate-500 dark:text-[#A7AFBD]">
              {roadmap.completedVideos}/{roadmap.totalVideos} videos · {roadmap.remainingHours}h left
            </div>
          </div>
        </div>
      )}

      {/* Node Tree */}
      {roadmap && (
        <nav aria-label="Roadmap modules" className="space-y-2">
          {roadmap.nodes.map((node) => {
            const isSelected = node.id === activeNodeId;
            const completedVids = node.videos.filter((v) => v.completed).length;

            return (
              <button
                key={node.id}
                type="button"
                onClick={() => onSelectNode(node)}
                className={`w-full text-left p-3 rounded-2xl border transition-all flex items-start gap-2.5 ${
                  node.isLocked
                    ? 'border-gray-200/80 dark:border-[#1E222B] bg-gray-50/70 dark:bg-[#0D0F14] opacity-75 cursor-not-allowed'
                    : isSelected
                    ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/25 shadow-xs'
                    : 'border-slate-200/80 dark:border-[#252932] bg-white dark:bg-[#15171C] hover:border-blue-400'
                }`}
              >
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5 ${
                    node.isLocked
                      ? 'bg-gray-200 dark:bg-gray-700 text-gray-500'
                      : node.completed
                      ? 'bg-green-500 text-white'
                      : isSelected
                      ? 'bg-blue-500 text-white'
                      : 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300'
                  }`}
                >
                  {node.isLocked ? (
                    <Lock className="w-3 h-3" aria-hidden="true" />
                  ) : node.completed ? (
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    node.order
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC] leading-snug line-clamp-2">
                    {node.title}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-[#7F8795]">
                    <span>
                      {completedVids}/{node.videos.length} lectures
                    </span>
                    <span className="inline-flex items-center gap-0.5">
                      <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                      {node.estimatedHours}h
                    </span>
                  </div>
                  <div className="w-full h-1 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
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
              </button>
            );
          })}
        </nav>
      )}
    </aside>
  );
};

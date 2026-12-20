import React from 'react';
import { CheckCircle2, Compass, Lock } from 'lucide-react';
import type { RoadmapExamSummary } from '../../types/roadmap';

export interface RoadmapSelectorProps {
  exams: RoadmapExamSummary[];
  activeExamId: string;
  onSelectExam: (examId: string) => void;
}

export const RoadmapSelector: React.FC<RoadmapSelectorProps> = ({
  exams,
  activeExamId,
  onSelectExam,
}) => {
  const current = exams.find((e) => e.examId === activeExamId);

  return (
    <div className="space-y-2">
      <label
        htmlFor="roadmap-exam-picker"
        className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A7AFBD]"
      >
        <Compass className="w-3.5 h-3.5 text-brand-red" aria-hidden="true" />
        <span>Select Exam Roadmap</span>
      </label>

      <select
        id="roadmap-exam-picker"
        value={activeExamId}
        onChange={(e) => onSelectExam(e.target.value)}
        className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#15171C] text-xs font-bold text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        {exams.map((ex) => (
          <option key={ex.examId} value={ex.examId}>
            {ex.shortCode} — {ex.courseName} ({ex.completionPercent}%)
            {!ex.isEnrolled ? ' [Locked]' : ''}
          </option>
        ))}
      </select>

      {current && (
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-[#7F8795] px-0.5">
          <span>
            {current.completedNodes}/{current.nodeCount} modules
          </span>
          {current.isEnrolled ? (
            <span className="inline-flex items-center gap-1 text-green-600 dark:text-green-400 font-semibold">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              Enrolled
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
              <Lock className="w-3 h-3" aria-hidden="true" />
              Enroll to unlock
            </span>
          )}
        </div>
      )}
    </div>
  );
};

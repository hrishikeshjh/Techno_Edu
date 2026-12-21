import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Lock, Settings } from 'lucide-react';
import { COURSE_CONFIGS } from '../../lib/personalization/courseConfig';

interface CourseLockedGateProps {
  requestedName?: string;
  activeCourseId?: string | null;
}

/**
 * Rendered whenever a signed-in student tries to view an exam/course they have
 * not enrolled in yet via their Learning Personalization Settings.
 */
export const CourseLockedGate: React.FC<CourseLockedGateProps> = ({
  requestedName,
  activeCourseId,
}) => {
  const activeConfig = activeCourseId ? COURSE_CONFIGS[activeCourseId] : null;
  const backPath = activeCourseId ? `/roadmaps/${encodeURIComponent(activeCourseId)}` : '/dashboard';

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16 bg-slate-50 dark:bg-[#08090B] text-slate-900 dark:text-[#F8FAFC]">
      <div className="max-w-lg w-full bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-7 sm:p-9 text-center shadow-sm space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 dark:bg-[#1A1D23] border border-slate-200 dark:border-[#252932] flex items-center justify-center text-slate-500 dark:text-slate-300">
          <Lock className="w-6 h-6" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            {requestedName ? `${requestedName} is Locked` : 'Course Not Enrolled'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-[#A7AFBD] leading-relaxed">
            Your workspace stays strictly focused on your enrolled course
            {activeConfig ? (
              <>
                {' '}
                (<strong>{activeConfig.name}</strong>)
              </>
            ) : null}
            . To view {requestedName || 'another exam'}, add it inside your Student Personalization
            Settings first.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
          <Link
            to="/settings/learning"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-brand-red hover:bg-brand-darkred text-white text-xs font-bold transition-colors shadow-xs"
          >
            <Settings className="w-4 h-4" />
            <span>Open Personalization Settings</span>
          </Link>
          <Link
            to={backPath}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#15171C] text-slate-700 dark:text-slate-200 text-xs font-bold hover:border-slate-300 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to {activeConfig?.shortCode || 'Dashboard'}</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

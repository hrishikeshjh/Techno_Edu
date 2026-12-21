import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Lock, Settings } from 'lucide-react';
import { COURSE_CONFIGS } from '../../lib/personalization/courseConfig';

interface CourseLockedGateProps {
  requestedName?: string;
  activeCourseId?: string | null;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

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
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.38, ease: EASE_OUT_EXPO }}
        className="relative overflow-hidden max-w-lg w-full bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-7 sm:p-9 text-center shadow-sm space-y-5"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-56 h-32 rounded-full bg-brand-red/8 blur-3xl"
        />

        <motion.div
          initial={{ scale: 0.78, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.08, type: 'spring', stiffness: 320, damping: 20 }}
          className="relative z-10 w-14 h-14 mx-auto rounded-2xl bg-slate-100 dark:bg-[#1A1D23] border border-slate-200 dark:border-[#252932] flex items-center justify-center text-slate-500 dark:text-slate-300 shadow-xs"
        >
          <Lock className="w-6 h-6" aria-hidden="true" />
        </motion.div>

        <div className="relative z-10 space-y-2">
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

        <div className="relative z-10 flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
          <Link
            to="/settings/learning"
            className="btn-interactive w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-brand-red hover:bg-brand-darkred text-white text-xs font-bold shadow-red-glow"
          >
            <Settings className="w-4 h-4" />
            <span>Open Personalization Settings</span>
          </Link>
          <Link
            to={backPath}
            className="btn-press w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#15171C] text-slate-700 dark:text-slate-200 text-xs font-bold hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to {activeConfig?.shortCode || 'Dashboard'}</span>
          </Link>
        </div>
      </motion.div>
    </div>
  );
};

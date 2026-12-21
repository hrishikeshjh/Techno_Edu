import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Clock, Lock, Search, Settings, ShieldCheck } from 'lucide-react';
import {
  ALL_EXAM_BLUEPRINTS,
  EXAM_GROUPS,
  type ExamGroupId,
} from '../data/blueprints';
import { fetchAllBlueprintSummaries, type BlueprintSummaryItem } from '../lib/blueprintApi';
import { useAuth } from '../context/AuthContext';
import { isAdminRole, isExamAllowedForUser } from '../lib/personalization/enrollmentScope';
import { Breadcrumb } from '../components/common/Breadcrumb';

export const RoadmapsDirectoryPage: React.FC = () => {
  const { isAuthenticated, user, enrollments, activeCourseId } = useAuth();
  const [groupFilter, setGroupFilter] = useState<'all' | ExamGroupId>('all');
  const [query, setQuery] = useState('');
  const [progressMap, setProgressMap] = useState<Record<string, BlueprintSummaryItem>>({});
  const isScoped = isAuthenticated && !isAdminRole(user);

  useEffect(() => {
    fetchAllBlueprintSummaries()
      .then((list) => {
        const next: Record<string, BlueprintSummaryItem> = {};
        for (const item of list) next[item.examId] = item;
        setProgressMap(next);
      })
      .catch(() => {});
  }, []);

  const allowedBlueprints = useMemo(() => {
    if (!isScoped) return ALL_EXAM_BLUEPRINTS;
    return ALL_EXAM_BLUEPRINTS.filter((bp) =>
      isExamAllowedForUser(bp.examId, { isAuthenticated, user, enrollments, activeCourseId })
    );
  }, [isScoped, isAuthenticated, user, enrollments, activeCourseId]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXAM_GROUPS.filter((g) => groupFilter === 'all' || g.id === groupFilter)
      .map((group) => ({
        group,
        exams: allowedBlueprints.filter((bp) => {
          if (bp.group !== group.id) return false;
          if (!q) return true;
          return (
            bp.name.toLowerCase().includes(q) ||
            bp.shortCode.toLowerCase().includes(q) ||
            bp.kidSummary.toLowerCase().includes(q)
          );
        }),
      }))
      .filter((entry) => entry.exams.length > 0);
  }, [allowedBlueprints, groupFilter, query]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#08090B] text-slate-900 dark:text-[#F8FAFC] pt-6 pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <Breadcrumb items={[{ label: 'All Exam Roadmaps' }]} />

        {/* Friendly Hero */}
        <div className="rounded-3xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] p-6 sm:p-8 shadow-sm space-y-5">
          <div className="max-w-3xl space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 dark:bg-red-950/40 text-brand-red text-xs font-bold">
              🗺️ {allowedBlueprints.length} {isScoped ? 'Enrolled' : 'Separate'} Exam Roadmap{allowedBlueprints.length === 1 ? '' : 's'} • 2025–2026 Patterns
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Pick Your Exam. Follow Step 1 → Step 2 → Win!
            </h1>
            <p className="text-sm text-slate-600 dark:text-[#A7AFBD] leading-relaxed">
              Every exam has its own super-simple path. You <strong>can’t skip ahead</strong> — finish each topic’s checklist, pass its mini proctored CBT test, and watch the next step unlock!
            </p>
            {isScoped && (
              <div className="pt-1">
                <Link
                  to="/settings/learning"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-red hover:underline"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Want another exam? Add it in Student Personalization Settings →</span>
                </Link>
              </div>
            )}
          </div>

          {/* 3-Step Visual Explainer */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 flex items-center gap-3">
              <span className="w-8 h-8 rounded-xl bg-blue-600 text-white font-extrabold flex items-center justify-center shrink-0">1</span>
              <div>
                <div className="font-bold text-slate-900 dark:text-white">Finish 3 Easy Tasks</div>
                <div className="text-slate-600 dark:text-[#A7AFBD]">Read, learn &amp; tick each box.</div>
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/40 flex items-center gap-3">
              <span className="w-8 h-8 rounded-xl bg-amber-500 text-white font-extrabold flex items-center justify-center shrink-0">2</span>
              <div>
                <div className="font-bold text-slate-900 dark:text-white">Pass Mini CBT Test</div>
                <div className="text-slate-600 dark:text-[#A7AFBD]">Fullscreen • 3 chances • 60%+ to pass.</div>
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/40 flex items-center gap-3">
              <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white font-extrabold flex items-center justify-center shrink-0">3</span>
              <div>
                <div className="font-bold text-slate-900 dark:text-white">Next Topic Unlocks!</div>
                <div className="text-slate-600 dark:text-[#A7AFBD]">No jumping ahead until you master it.</div>
              </div>
            </div>
          </div>

          {/* Search & Group Pills */}
          <div className="flex flex-col md:flex-row gap-3 pt-1">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any exam (JEE, NEET, SSC, WBCS, CAT, SAT, TOEFL...)"
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-slate-50 dark:bg-[#0E1015] border border-slate-200 dark:border-[#252932] text-xs sm:text-sm focus:outline-none focus:border-brand-red"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setGroupFilter('all')}
                className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                  groupFilter === 'all'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-transparent'
                    : 'bg-white dark:bg-[#15171C] border-slate-200 dark:border-[#252932] text-slate-600 dark:text-[#A7AFBD]'
                }`}
              >
                All ({allowedBlueprints.length})
              </button>
              {EXAM_GROUPS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGroupFilter(g.id)}
                  className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                    groupFilter === g.id
                      ? 'bg-brand-red text-white border-brand-red'
                      : 'bg-white dark:bg-[#15171C] border-slate-200 dark:border-[#252932] text-slate-600 dark:text-[#A7AFBD]'
                  }`}
                >
                  {g.emoji} {g.shortTitle}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Clearly Separated Sections per Category */}
        {filteredGroups.length === 0 ? (
          <div className="text-center py-12 text-sm text-slate-400">
            No exam roadmaps matched &ldquo;{query}&rdquo;.
          </div>
        ) : (
          filteredGroups.map(({ group, exams }) => (
            <section key={group.id} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-[#252932] pb-3">
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold flex items-center gap-2">
                    <span>{group.emoji}</span>
                    <span>{group.title}</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-[#A7AFBD] mt-0.5">{group.description}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-slate-200/70 dark:bg-[#1E222B] text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  {exams.length} exam{exams.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {exams.map((bp) => {
                  const prog = progressMap[bp.examId];
                  const passed = prog?.passedSteps || 0;
                  const total = bp.steps.length;
                  const pct = prog?.progressPercent || 0;

                  return (
                    <Link
                      key={bp.examId}
                      to={`/roadmaps/${encodeURIComponent(bp.examId)}`}
                      className="card-interactive group bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] hover:border-brand-red/60 rounded-3xl p-5 flex flex-col justify-between gap-4 shadow-xs"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${bp.badgeColor} text-white text-xl flex items-center justify-center shrink-0 shadow-sm`}>
                            {bp.emoji}
                          </div>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#1E222B] text-[10px] font-bold text-slate-600 dark:text-slate-300">
                            <Lock className="w-3 h-3" /> {total} Locked Steps
                          </span>
                        </div>

                        <div>
                          <h3 className="text-base font-extrabold text-slate-900 dark:text-[#F8FAFC] group-hover:text-brand-red transition-colors">
                            {bp.name}
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-[#A7AFBD] mt-1 leading-relaxed">
                            {bp.kidSummary}
                          </p>
                        </div>

                        {/* Pattern Mini-Badges */}
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932] text-slate-700 dark:text-slate-300">
                            <Clock className="w-3 h-3" /> {bp.durationLabel}
                          </span>
                          <span className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932] text-slate-700 dark:text-slate-300">
                            {bp.questionsLabel}
                          </span>
                          <span className="px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/30 text-brand-red">
                            {bp.markingLabel}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-[#1E222B]">
                        <div className="flex items-center justify-between text-[11px] font-semibold">
                          <span className="text-slate-500 flex items-center gap-1">
                            {passed >= total && total > 0 ? (
                              <><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Complete!</>
                            ) : (
                              <><ShieldCheck className="w-3.5 h-3.5 text-blue-500" /> {passed}/{total} steps unlocked</>
                            )}
                          </span>
                          <span className="text-brand-red font-bold inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                            Full Map &amp; Syllabus <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-[#1E222B] overflow-hidden">
                          <motion.div
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: Math.max(0, Math.min(1, pct / 100)) }}
                            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                            className="h-full w-full origin-left rounded-full bg-gradient-to-r from-brand-red to-emerald-500"
                          />
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
};

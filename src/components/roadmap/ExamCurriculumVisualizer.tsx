import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flag,
  Layers,
  Library,
  Lightbulb,
  Lock,
  ShieldCheck,
  Sparkles,
  Trophy,
  Unlock,
} from 'lucide-react';
import type { BlueprintStep, ExamBlueprint } from '../../data/blueprints';
import type { BlueprintStepProgress } from '../../lib/blueprintApi';
import { examsData } from '../../data/examsData';
import { COURSE_CONFIGS } from '../../lib/personalization/courseConfig';
import type { ExamInfo } from '../../types';

const BAR_COLORS = [
  'bg-blue-500',
  'bg-indigo-500',
  'bg-violet-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-emerald-500',
];

function findMatchingExamInfo(examId: string): ExamInfo | null {
  const aliases: Record<string, string> = {
    'upsc-cse': 'upsc',
    'jee-main': 'jee-main',
    'neet-ug': 'neet-ug',
    'ugc-net': 'ugc-net',
  };
  const target = aliases[examId] || examId;
  return (
    examsData.find(
      (e) => e.id === target || e.id === examId || e.shortCode.toLowerCase() === examId.toLowerCase()
    ) || null
  );
}

interface RoadmapFlowMapProps {
  blueprint: ExamBlueprint;
  getStepState: (stepId: string) => BlueprintStepProgress | undefined;
  activeStepId: string;
  onSelectStep: (step: BlueprintStep) => void;
}

/**
 * Full-width visual node-and-arrow roadmap diagram connecting every topic
 * and its proctored CBT unlock gate from START to EXAM READY.
 */
export const RoadmapFlowMap: React.FC<RoadmapFlowMapProps> = ({
  blueprint,
  getStepState,
  activeStepId,
  onSelectStep,
}) => {
  const allPassed = blueprint.steps.every((s) => Boolean(getStepState(s.id)?.cbtPassed));

  return (
    <section
      id="roadmap-flow-map"
      className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-5 sm:p-7 shadow-sm space-y-5 scroll-mt-24"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-brand-red">
            <Sparkles className="w-3.5 h-3.5" /> Whole Roadmap Visualized
          </span>
          <h2 className="text-lg sm:text-xl font-extrabold mt-0.5">
            Step-by-Step Unlock Path ({blueprint.steps.length} Levels)
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#A7AFBD]">
            Follow the arrows from left to right. Every step ends with a <strong>CBT Gate ({blueprint.passPercent}%+)</strong> that unlocks the next step.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Passed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> CBT Ready
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Active
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-600" /> Locked
          </span>
        </div>
      </div>

      {/* Horizontal Scrollable Node Graph on Desktop, Stacked Flow on Mobile */}
      <div className="overflow-x-auto pb-2">
        <div className="flex flex-col lg:flex-row lg:items-stretch gap-3 lg:gap-0 min-w-0">
          {/* START Endpoint */}
          <div className="flex lg:flex-col items-center justify-center gap-2 lg:pr-2 shrink-0">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex flex-col items-center justify-center shadow-sm">
              <Flag className="w-4 h-4" />
              <span className="text-[8px] font-extrabold uppercase mt-0.5">Start</span>
            </div>
          </div>

          {blueprint.steps.map((step, idx) => {
            const st = getStepState(step.id);
            const unlocked = Boolean(st?.unlocked);
            const passed = Boolean(st?.cbtPassed);
            const studyDone = Boolean(st?.studyCompleted);
            const isSelected = activeStepId === step.id;

            const cardClass = !unlocked
              ? 'bg-slate-50 dark:bg-[#0B0D11] border-slate-200 dark:border-[#1E222B] text-slate-400 cursor-not-allowed'
              : passed
                ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-800 hover:shadow-md'
                : studyDone
                  ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-400 dark:border-amber-700 hover:shadow-md'
                  : 'bg-blue-50/80 dark:bg-blue-950/30 border-blue-500 hover:shadow-md';

            const badgeClass = !unlocked
              ? 'bg-slate-200 dark:bg-[#1E222B] text-slate-500'
              : passed
                ? 'bg-emerald-600 text-white'
                : studyDone
                  ? 'bg-amber-500 text-white'
                  : 'bg-blue-600 text-white';

            return (
              <React.Fragment key={step.id}>
                {/* Connector Arrow + CBT Gate Pill */}
                <div className="flex lg:flex-col items-center justify-center gap-1 lg:px-1.5 shrink-0">
                  <div
                    className={`hidden lg:flex items-center ${
                      unlocked ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-700'
                    }`}
                  >
                    <span className={`w-4 h-0.5 ${unlocked ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'}`} />
                    <ArrowRight className="w-4 h-4 -ml-1" />
                  </div>
                  <div
                    className={`lg:hidden flex items-center ${
                      unlocked ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-700'
                    }`}
                  >
                    <ArrowDown className="w-4 h-4" />
                  </div>
                  {idx > 0 && (
                    <span
                      title={`CBT gate from Step ${idx}`}
                      className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-full inline-flex items-center gap-0.5 whitespace-nowrap ${
                        unlocked
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-500 dark:bg-[#1E222B] dark:text-slate-400'
                      }`}
                    >
                      {unlocked ? <Unlock className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                      CBT
                    </span>
                  )}
                </div>

                {/* Topic Node Card */}
                <motion.button
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: Math.min(idx * 0.05, 0.35), ease: [0.16, 1, 0.3, 1] }}
                  whileHover={unlocked ? { y: -3 } : undefined}
                  whileTap={unlocked ? { scale: 0.985 } : undefined}
                  onClick={() => onSelectStep(step)}
                  className={`lg:w-52 lg:shrink-0 text-left p-4 rounded-2xl border-2 transition-[border-color,box-shadow,background-color] flex flex-col justify-between gap-2.5 ${cardClass} ${
                    isSelected && unlocked ? 'ring-2 ring-brand-red ring-offset-2 dark:ring-offset-[#111318]' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-extrabold shrink-0 ${badgeClass}`}>
                      {!unlocked ? <Lock className="w-3.5 h-3.5" /> : passed ? <CheckCircle2 className="w-4 h-4" /> : step.order}
                    </span>
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-white/80 dark:bg-[#111318]/80 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {step.difficulty}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className={`text-xs sm:text-sm font-extrabold leading-snug ${unlocked ? 'text-slate-900 dark:text-[#F8FAFC]' : ''}`}>
                      {step.title}
                    </div>
                    <p className="text-[11px] leading-snug opacity-80 line-clamp-2">
                      {step.plainMeaning}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-black/5 dark:border-white/5 flex items-center justify-between text-[10px] font-bold">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {step.estimatedMinutes}m
                    </span>
                    <span>
                      {passed
                        ? `✓ ${st?.bestAccuracy || 100}%`
                        : !unlocked
                          ? 'Locked'
                          : studyDone
                            ? 'CBT Ready'
                            : `${st?.checklist.length || 0}/${step.whatToDo.length} tasks`}
                    </span>
                  </div>
                </motion.button>
              </React.Fragment>
            );
          })}

          {/* Final Trophy Arrow */}
          <div className="flex lg:flex-col items-center justify-center gap-1 lg:px-2 shrink-0">
            <div className={`hidden lg:flex items-center ${allPassed ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-700'}`}>
              <span className={`w-4 h-0.5 ${allPassed ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'}`} />
              <ArrowRight className="w-4 h-4 -ml-1" />
            </div>
            <div className={`lg:hidden flex items-center ${allPassed ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-700'}`}>
              <ArrowDown className="w-4 h-4" />
            </div>
          </div>

          <div className="flex lg:flex-col items-center justify-center gap-2 shrink-0">
            <div
              className={`w-16 h-16 rounded-2xl flex flex-col items-center justify-center border-2 text-center shadow-sm ${
                allPassed
                  ? 'bg-gradient-to-br from-amber-400 to-emerald-500 border-amber-300 text-white'
                  : 'bg-slate-100 dark:bg-[#15171C] border-dashed border-slate-300 dark:border-[#252932] text-slate-400'
              }`}
            >
              <Trophy className="w-5 h-5" />
              <span className="text-[8px] font-extrabold uppercase mt-0.5 leading-tight">
                Exam Ready
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

interface TotalCurriculumMapProps {
  blueprint: ExamBlueprint;
  getStepState: (stepId: string) => BlueprintStepProgress | undefined;
  onSelectStep: (step: BlueprintStep) => void;
}

/**
 * Full curriculum visualization: proportional time/weightage bars, official subjects &
 * syllabus highlights, popular topics cloud, expandable full syllabus tree, and free sources.
 */
export const TotalCurriculumMap: React.FC<TotalCurriculumMapProps> = ({
  blueprint,
  getStepState,
  onSelectStep,
}) => {
  const [expandedStepIds, setExpandedStepIds] = useState<Set<string>>(
    () => new Set(blueprint.steps.map((s) => s.id))
  );

  const examInfo = useMemo(() => findMatchingExamInfo(blueprint.examId), [blueprint.examId]);
  const courseConfig = COURSE_CONFIGS[blueprint.examId] || null;
  const totalMinutes = useMemo(
    () => Math.max(1, blueprint.steps.reduce((sum, s) => sum + (s.estimatedMinutes || 0), 0)),
    [blueprint.steps]
  );

  const totalHours = (totalMinutes / 60).toFixed(1);
  const totalTasks = blueprint.steps.reduce((sum, s) => sum + s.whatToDo.length, 0);
  const totalCbtQs = blueprint.steps.reduce((sum, s) => sum + s.cbtQuestions.length, 0);

  const toggleExpand = (id: string) => {
    setExpandedStepIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. Visual Total Curriculum & Time Share Chart */}
      <section
        id="total-curriculum"
        className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-5 sm:p-7 shadow-sm space-y-6 scroll-mt-24"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              <Layers className="w-3.5 h-3.5" /> Total Curriculum Visualized
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold mt-0.5">
              Complete {blueprint.shortCode} Syllabus &amp; Study-Time Map
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#A7AFBD]">
              Every single topic, unit, task, and CBT check in one view so nothing is hidden or surprising.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center shrink-0">
            <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932]">
              <div className="text-sm font-extrabold">{totalHours}h</div>
              <div className="text-[9px] font-bold uppercase text-slate-400">Est. Time</div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932]">
              <div className="text-sm font-extrabold">{totalTasks}</div>
              <div className="text-[9px] font-bold uppercase text-slate-400">Tasks</div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932]">
              <div className="text-sm font-extrabold">{totalCbtQs}</div>
              <div className="text-[9px] font-bold uppercase text-slate-400">CBT Qs</div>
            </div>
          </div>
        </div>

        {/* Stacked Proportional Bar */}
        <div className="space-y-2.5">
          <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
            100% Curriculum Share by Study Time
          </div>
          <div className="h-5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-[#1E222B]">
            {blueprint.steps.map((step, idx) => {
              const pct = Math.max(4, Math.round((step.estimatedMinutes / totalMinutes) * 100));
              const color = BAR_COLORS[idx % BAR_COLORS.length];
              return (
                <button
                  key={step.id}
                  type="button"
                  title={`Step ${step.order}: ${step.title} (${step.estimatedMinutes}m • ~${pct}%)`}
                  onClick={() => onSelectStep(step)}
                  className={`${color} h-full hover:opacity-85 transition-opacity border-r border-white/40 last:border-r-0`}
                  style={{ width: `${(step.estimatedMinutes / totalMinutes) * 100}%` }}
                  aria-label={`Step ${step.order} share ${pct}%`}
                />
              );
            })}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px]">
            {blueprint.steps.map((step, idx) => {
              const pct = Math.round((step.estimatedMinutes / totalMinutes) * 100);
              return (
                <span key={step.id} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-[#A7AFBD]">
                  <span className={`w-2.5 h-2.5 rounded-sm ${BAR_COLORS[idx % BAR_COLORS.length]}`} />
                  <strong className="text-slate-800 dark:text-[#F8FAFC]">S{step.order}:</strong>
                  <span>{step.title}</span>
                  <span className="text-slate-400">({pct}%)</span>
                </span>
              );
            })}
          </div>
        </div>

        {/* Core Subjects Grid (when courseConfig has official subjects) */}
        {courseConfig && courseConfig.defaultSubjects.length > 0 && (
          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-[#1E222B]">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-brand-red" /> Official Subject Breakdown ({courseConfig.defaultSubjects.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {courseConfig.defaultSubjects.map((sub) => (
                <div
                  key={sub.id}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932] space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-[#F8FAFC] leading-snug">
                      {sub.name}
                    </div>
                    {sub.isMandatory && (
                      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-brand-red shrink-0">
                        Core
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-[#A7AFBD] leading-relaxed">
                    {sub.description}
                  </p>
                  <div className="text-[10px] font-bold text-slate-400">{sub.topicsCount} core units</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Official Syllabus Highlights + Popular Topics from examsData */}
        {examInfo && (examInfo.syllabusHighlights?.length > 0 || examInfo.popularTopics?.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-4 border-t border-slate-100 dark:border-[#1E222B]">
            {examInfo.syllabusHighlights?.length > 0 && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932] space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Official Paper Syllabus Structure
                </h3>
                <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
                  {examInfo.syllabusHighlights.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="w-5 h-5 rounded-md bg-brand-red/10 text-brand-red text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <span className="leading-snug">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {examInfo.popularTopics?.length > 0 && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932] space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  High-Yield Topics Cloud
                </h3>
                <div className="flex flex-wrap gap-2">
                  {examInfo.popularTopics.map((topic, i) => (
                    <span
                      key={i}
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {topic}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Full Expandable Step-by-Step Curriculum Tree (Read-Only Preview for Locked Steps) */}
        <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-[#1E222B]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Complete Step-by-Step Curriculum Tree ({blueprint.steps.length} Modules)
            </h3>
            <div className="flex items-center gap-2 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setExpandedStepIds(new Set(blueprint.steps.map((s) => s.id)))}
                className="text-blue-600 dark:text-blue-400 hover:underline"
              >
                Expand all
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={() => setExpandedStepIds(new Set())}
                className="text-slate-500 hover:underline"
              >
                Collapse all
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {blueprint.steps.map((step, idx) => {
              const st = getStepState(step.id);
              const unlocked = Boolean(st?.unlocked);
              const passed = Boolean(st?.cbtPassed);
              const expanded = expandedStepIds.has(step.id);
              const barColor = BAR_COLORS[idx % BAR_COLORS.length];

              return (
                <div
                  key={step.id}
                  className="rounded-2xl border border-slate-200 dark:border-[#252932] overflow-hidden bg-slate-50/40 dark:bg-[#0E1015]"
                >
                  <button
                    type="button"
                    onClick={() => toggleExpand(step.id)}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#15171C] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`w-2.5 h-8 rounded-full shrink-0 ${passed ? 'bg-emerald-500' : unlocked ? barColor : 'bg-slate-300 dark:bg-slate-700'}`} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                            Step {step.order}: {step.title}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-slate-500">
                            {step.weightageLabel}
                          </span>
                          {!unlocked && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400">
                              <Lock className="w-3 h-3" /> Preview only
                            </span>
                          )}
                          {passed && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="w-3 h-3" /> Passed
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#7F8795] truncate">
                          {step.plainMeaning}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 text-[11px] font-semibold text-slate-400">
                      <span className="hidden sm:inline">{step.estimatedMinutes}m</span>
                      {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {expanded && (
                      <motion.div
                        key={`${step.id}-content`}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="px-4 pb-4 pt-2 border-t border-slate-200/70 dark:border-[#1E222B] grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
                      <div className="md:col-span-7 space-y-1.5">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          What You Will Master ({step.whatToDo.length} Tasks)
                        </div>
                        <ul className="space-y-1.5">
                          {step.whatToDo.map((task, tIdx) => {
                            const done = Boolean(st?.checklist.includes(tIdx));
                            return (
                              <li key={tIdx} className="flex items-start gap-2 text-slate-700 dark:text-slate-200">
                                <span
                                  className={`w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5 ${
                                    done
                                      ? 'bg-emerald-500 text-white'
                                      : 'bg-slate-200 dark:bg-[#252932] text-slate-500'
                                  }`}
                                >
                                  {done ? '✓' : tIdx + 1}
                                </span>
                                <span>{task}</span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                      <div className="md:col-span-5 space-y-2.5">
                        <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                          <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                          <span>{step.studyTip}</span>
                        </div>
                        <div className="p-3 rounded-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] flex items-center justify-between text-[11px]">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                            <ShieldCheck className="w-3.5 h-3.5 text-brand-red" />
                            CBT Gate: {step.cbtQuestions.length} Qs ({blueprint.passPercent}%+)
                          </span>
                          {unlocked && (
                            <button
                              type="button"
                              onClick={() => onSelectStep(step)}
                              className="no-min-touch font-bold text-brand-red hover:underline"
                            >
                              Open →
                            </button>
                          )}
                        </div>
                      </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Free Resources, Platforms & Recommended Textbooks */}
      <section
        id="free-resources"
        className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-5 sm:p-7 shadow-sm space-y-5 scroll-mt-24"
      >
        <div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            <Library className="w-3.5 h-3.5" /> Curated Open Resources
          </span>
          <h2 className="text-lg sm:text-xl font-extrabold mt-0.5">
            Free Platforms, Topic Links &amp; Books for {blueprint.shortCode}
          </h2>
        </div>

        {/* Official/Blueprint Free Sources */}
        <div className="flex flex-wrap gap-2">
          {blueprint.bestFreeSources.map((src) => (
            <a
              key={src.url}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:border-emerald-500 transition-colors"
            >
              <span>{src.name}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ))}
          {examInfo?.officialPortalUrl && (
            <a
              href={examInfo.officialPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold"
            >
              <span>{examInfo.officialPortalName}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        {/* Rich Topic Resources & Platforms from examsData */}
        {examInfo && examInfo.openSourcePlatforms?.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {examInfo.openSourcePlatforms.map((plat) => (
              <a
                key={plat.id}
                href={plat.url}
                target="_blank"
                rel="noopener noreferrer"
                className="p-4 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932] hover:border-brand-red/50 transition-colors space-y-1.5 group"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-[#F8FAFC] group-hover:text-brand-red">
                    {plat.name}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </div>
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  {plat.type} • {plat.provider}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-[#A7AFBD] line-clamp-2 leading-relaxed">
                  {plat.description}
                </p>
              </a>
            ))}
          </div>
        )}

        {examInfo && examInfo.recommendedTextbooks?.length > 0 && (
          <div className="pt-4 border-t border-slate-100 dark:border-[#1E222B] space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Recommended Textbooks &amp; Reference Guides
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {examInfo.recommendedTextbooks.map((book, idx) => (
                <a
                  key={idx}
                  href={book.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932] hover:border-brand-red/50 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-[#F8FAFC] truncate">{book.title}</div>
                    <div className="text-[10px] text-slate-500 truncate">{book.author} • {book.platform}</div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </a>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

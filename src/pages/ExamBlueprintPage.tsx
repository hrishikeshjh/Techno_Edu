import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lightbulb,
  Lock,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Square,
  CheckSquare,
  Unlock,
} from 'lucide-react';
import { getExamBlueprint, type BlueprintStep } from '../data/blueprints';
import {
  fetchBlueprintProgress,
  saveStepChecklist,
  type BlueprintExamProgress,
  type BlueprintStepProgress,
} from '../lib/blueprintApi';
import { useAuth } from '../context/AuthContext';
import { isAdminRole, isExamAllowedForUser } from '../lib/personalization/enrollmentScope';
import { CourseLockedGate } from '../components/common/CourseLockedGate';
import { Breadcrumb } from '../components/common/Breadcrumb';
import { StepCbtModal } from '../components/roadmap/StepCbtModal';
import { RoadmapFlowMap, TotalCurriculumMap } from '../components/roadmap/ExamCurriculumVisualizer';

export const ExamBlueprintPage: React.FC = () => {
  const { examId = '' } = useParams<{ examId: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, user, enrollments, activeCourseId } = useAuth();
  const blueprint = getExamBlueprint(examId);
  const isAllowed = isExamAllowedForUser(blueprint?.examId || examId, {
    isAuthenticated,
    user,
    enrollments,
    activeCourseId,
  });

  const [progress, setProgress] = useState<BlueprintExamProgress | null>(null);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [activeCbtStep, setActiveCbtStep] = useState<BlueprintStep | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingTask, setSavingTask] = useState(false);

  const applyInitialSelection = useCallback(
    (prog: BlueprintExamProgress) => {
      if (!blueprint) return;
      const firstIncomplete = prog.steps.find((s) => s.unlocked && !s.cbtPassed);
      const fallback = prog.steps[0];
      setSelectedStepId((prev) => {
        if (prev && prog.steps.some((s) => s.stepId === prev && s.unlocked)) return prev;
        return (firstIncomplete || fallback)?.stepId || null;
      });
    },
    [blueprint]
  );

  useEffect(() => {
    if (!blueprint || !isAllowed) return;
    fetchBlueprintProgress(blueprint.examId)
      .then((prog) => {
        setProgress(prog);
        applyInitialSelection(prog);
      })
      .catch(() => {
        // Offline / unauthenticated fallback: Step 1 unlocked, rest strictly locked.
        const fallback: BlueprintExamProgress = {
          examId: blueprint.examId,
          totalSteps: blueprint.steps.length,
          passedSteps: 0,
          progressPercent: 0,
          steps: blueprint.steps.map((s, idx) => ({
            stepId: s.id,
            order: s.order,
            unlocked: idx === 0,
            lockReason: idx === 0 ? null : `Finish Step ${idx} and pass its CBT test (${blueprint.passPercent}%+) to unlock.`,
            checklist: [],
            studyCompleted: false,
            cbtUnlocked: false,
            cbtPassed: false,
            bestScore: 0,
            totalQuestions: s.cbtQuestions.length,
            bestAccuracy: 0,
            attempts: 0,
            violationsLast: 0,
          })),
        };
        setProgress(fallback);
        setSelectedStepId(blueprint.steps[0]?.id || null);
      });
  }, [blueprint, isAllowed, applyInitialSelection]);

  if (!blueprint) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6 bg-slate-50 dark:bg-[#08090B]">
        <div className="max-w-md w-full bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-8 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
          <h1 className="text-lg font-extrabold">Exam Roadmap Not Found</h1>
          <Link to="/roadmaps" className="inline-flex px-4 py-2 rounded-xl bg-brand-red text-white text-xs font-bold">
            Browse All Exam Roadmaps
          </Link>
        </div>
      </div>
    );
  }

  if (!isAllowed) {
    return <CourseLockedGate requestedName={blueprint.name} activeCourseId={activeCourseId} />;
  }

  const getStepState = (stepId: string): BlueprintStepProgress | undefined =>
    progress?.steps.find((s) => s.stepId === stepId);

  const activeStep = blueprint.steps.find((s) => s.id === selectedStepId) || blueprint.steps[0];
  const activeState = getStepState(activeStep.id);

  const handleSelectStep = (step: BlueprintStep, scrollToWorkspace = false) => {
    const st = getStepState(step.id);
    if (st && !st.unlocked) {
      setNotice(
        st.lockReason ||
          `You can't jump to Step ${step.order} yet! Finish the step before it and pass its CBT test first.`
      );
      return;
    }
    setNotice(null);
    setSelectedStepId(step.id);
    if (scrollToWorkspace && typeof document !== 'undefined') {
      document.getElementById('active-step-workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleToggleChecklist = async (step: BlueprintStep, taskIndex: number) => {
    if (!isAuthenticated) {
      navigate(`/login?next=${encodeURIComponent(`/roadmaps/${blueprint.examId}`)}`);
      return;
    }
    const st = getStepState(step.id);
    if (!st || !st.unlocked) {
      setNotice(st?.lockReason || 'This step is locked. Complete the previous step first!');
      return;
    }

    const exists = st.checklist.includes(taskIndex);
    const nextList = exists
      ? st.checklist.filter((i) => i !== taskIndex)
      : [...st.checklist, taskIndex].sort((a, b) => a - b);

    setSavingTask(true);
    setNotice(null);
    try {
      const updated = await saveStepChecklist(blueprint.examId, step.id, nextList);
      setProgress(updated);
    } catch (err: any) {
      setNotice(err?.message || 'Could not save task progress.');
    } finally {
      setSavingTask(false);
    }
  };

  const handleStartCbt = (step: BlueprintStep) => {
    if (!isAuthenticated) {
      navigate(`/login?next=${encodeURIComponent(`/roadmaps/${blueprint.examId}`)}`);
      return;
    }
    const st = getStepState(step.id);
    if (!st || !st.unlocked) {
      setNotice(st?.lockReason || 'Complete the previous step and pass its CBT test first.');
      return;
    }
    if (!st.cbtUnlocked) {
      setNotice('Tick all 3 tasks in Step A first to unlock the CBT test!');
      return;
    }
    setNotice(null);
    setActiveCbtStep(step);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#08090B] text-slate-900 dark:text-[#F8FAFC] pt-6 pb-20">
      <div className="page-enter max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Breadcrumb
            items={[
              { label: isAuthenticated && !isAdminRole(user) ? 'My Roadmaps' : 'All Roadmaps', path: '/roadmaps' },
              { label: blueprint.shortCode },
            ]}
          />
          <Link
            to="/roadmaps"
            className="btn-press inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-[#A7AFBD] hover:text-brand-red transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> {isAuthenticated && !isAdminRole(user) ? 'My Roadmaps' : 'All 36 Exams'}
          </Link>
        </div>

        {/* Giant Kid-Friendly Exam Header */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
          className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-6 sm:p-8 shadow-sm space-y-5"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${blueprint.badgeColor} text-white text-3xl flex items-center justify-center shrink-0 shadow-md`}>
                {blueprint.emoji}
              </div>
              <div className="space-y-1">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  {blueprint.name}
                </h1>
                <p className="text-sm text-slate-600 dark:text-[#A7AFBD] max-w-2xl">
                  {blueprint.kidSummary}
                </p>
              </div>
            </div>

            <div className="shrink-0 flex flex-wrap items-center gap-2">
              {blueprint.hasVideoStudio && (
                <Link
                  to={`/roadmap/${encodeURIComponent(blueprint.examId)}`}
                  className="btn-press inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#15171C] hover:border-blue-500 text-xs font-bold transition-colors"
                >
                  <PlayCircle className="w-4 h-4 text-blue-500" /> Video Lectures
                </Link>
              )}
              <Link
                to={`/mock-test-generator?courseId=${encodeURIComponent(blueprint.examId)}`}
                className="btn-interactive inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-red text-white text-xs font-bold hover:bg-brand-darkred shadow-red-glow"
              >
                <Sparkles className="w-4 h-4" /> Full AI Mock
              </Link>
            </div>
          </div>

          {/* 4 Pattern Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932]">
              <div className="text-[10px] font-bold uppercase text-slate-400">⏰ Time</div>
              <div className="font-extrabold text-sm mt-1">{blueprint.durationLabel}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932]">
              <div className="text-[10px] font-bold uppercase text-slate-400">📝 Paper Size</div>
              <div className="font-extrabold text-sm mt-1">{blueprint.questionsLabel}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932]">
              <div className="text-[10px] font-bold uppercase text-slate-400">🎯 Marking</div>
              <div className="font-extrabold text-sm text-brand-red mt-1">{blueprint.markingLabel}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/40">
              <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">🔓 Unlock Rule</div>
              <div className="font-extrabold text-sm text-emerald-800 dark:text-emerald-300 mt-1">
                Tasks + {blueprint.passPercent}% CBT
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-[#A7AFBD]">
            <strong>Official Paper Pattern:</strong> {blueprint.sectionsSummary}
            {blueprint.sectionalLockNote ? ` — ${blueprint.sectionalLockNote}` : ''}
          </p>

          {/* Overall Progress Bar + Quick Section Jump Pills */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>Your Journey Progress</span>
                <span className="text-emerald-600 dark:text-emerald-400">
                  {progress?.passedSteps || 0} / {blueprint.steps.length} Steps Passed ({progress?.progressPercent || 0}%)
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 dark:bg-[#1E222B] overflow-hidden">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: Math.max(0, Math.min(1, (progress?.progressPercent || 0) / 100)) }}
                  transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-brand-red to-emerald-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-bold">
              {[
                { id: 'roadmap-flow-map', label: '🗺️ Whole Roadmap' },
                { id: 'active-step-workspace', label: '✅ Active Step & CBT' },
                { id: 'total-curriculum', label: '📚 Total Curriculum' },
                { id: 'free-resources', label: '🎁 Free Sources' },
              ].map((pill) => (
                <a
                  key={pill.id}
                  href={`#${pill.id}`}
                  className="btn-press px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#15171C] hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-brand-red border border-slate-200/80 dark:border-[#252932] transition-colors"
                >
                  {pill.label}
                </a>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Gentle Lock Warning Notice */}
        <AnimatePresence initial={false}>
          {notice && (
            <motion.div
              key="lock-notice"
              initial={{ opacity: 0, y: -6, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.99 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              role="alert"
              className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-900 text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2.5 shadow-xs"
            >
              <Lock className="w-4 h-4 shrink-0 text-amber-600" />
              <span>{notice}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Full Visual End-to-End Roadmap Diagram */}
        <RoadmapFlowMap
          blueprint={blueprint}
          getStepState={getStepState}
          activeStepId={activeStep.id}
          onSelectStep={(step) => handleSelectStep(step, true)}
        />

        {/* Main Stepping-Stone Layout */}
        <div id="active-step-workspace" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start scroll-mt-24">
          {/* Left: Vertical Locked Stepping-Stone Map (5 cols) */}
          <div className="lg:col-span-5 bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-5 space-y-3 shadow-sm">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
              Your Step-by-Step Path (No Skipping!)
            </h2>

            <div className="space-y-2.5">
              {blueprint.steps.map((step) => {
                const st = getStepState(step.id);
                const unlocked = Boolean(st?.unlocked);
                const passed = Boolean(st?.cbtPassed);
                const studyDone = Boolean(st?.studyCompleted);
                const isSelected = activeStep.id === step.id;

                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => handleSelectStep(step)}
                    className={`w-full text-left p-4 rounded-2xl border transition-all flex items-start gap-3.5 ${
                      !unlocked
                        ? 'bg-slate-50/70 dark:bg-[#0B0D11] border-slate-200/80 dark:border-[#1E222B] opacity-75 cursor-not-allowed'
                        : isSelected
                          ? 'bg-blue-50/80 dark:bg-blue-950/30 border-blue-500 ring-1 ring-blue-500/30'
                          : passed
                            ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/40 hover:border-emerald-400'
                            : 'bg-white dark:bg-[#15171C] border-slate-200 dark:border-[#252932] hover:border-blue-400'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-extrabold text-sm ${
                        !unlocked
                          ? 'bg-slate-200 dark:bg-[#1E222B] text-slate-500'
                          : passed
                            ? 'bg-emerald-600 text-white'
                            : studyDone
                              ? 'bg-amber-500 text-white'
                              : 'bg-blue-600 text-white'
                      }`}
                    >
                      {!unlocked ? <Lock className="w-4 h-4" /> : passed ? <CheckCircle2 className="w-5 h-5" /> : step.order}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          Step {step.order} • {step.difficulty}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            !unlocked
                              ? 'bg-slate-200 dark:bg-[#1E222B] text-slate-500'
                              : passed
                                ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                                : studyDone
                                  ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300'
                                  : 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300'
                          }`}
                        >
                          {!unlocked
                            ? 'Locked'
                            : passed
                              ? `Passed ${st?.bestAccuracy || 0}%`
                              : studyDone
                                ? 'Take CBT!'
                                : 'Start Here'}
                        </span>
                      </div>
                      <div className="text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC] leading-snug">
                        {step.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#A7AFBD] line-clamp-1">
                        {step.plainMeaning}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Free Sources */}
            {blueprint.bestFreeSources.length > 0 && (
              <div className="pt-4 mt-2 border-t border-slate-100 dark:border-[#1E222B] space-y-2">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-1">
                  Best Free Study Sources
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {blueprint.bestFreeSources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-[11px] font-semibold hover:border-brand-red"
                    >
                      <span>{src.name}</span>
                      <ExternalLink className="w-3 h-3 text-slate-400" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Active Step Workspace (7 cols) */}
          <div className="lg:col-span-7 bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
            <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-[#252932]">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="px-2.5 py-0.5 rounded-md bg-slate-900 text-white dark:bg-[#252932]">
                  Step {activeStep.order} of {blueprint.steps.length}
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-red-50 dark:bg-red-950/40 text-brand-red">
                  {activeStep.weightageLabel}
                </span>
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <Clock className="w-3.5 h-3.5" /> ~{activeStep.estimatedMinutes} min
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold">{activeStep.title}</h2>
              <p className="text-sm text-slate-600 dark:text-[#A7AFBD] bg-blue-50/70 dark:bg-blue-950/25 border border-blue-100 dark:border-blue-900/30 rounded-2xl p-3.5">
                <strong>In simple words:</strong> {activeStep.plainMeaning}
              </p>
            </div>

            {/* Part A: 3-Task Study Checklist */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-blue-600 text-white text-xs flex items-center justify-center">A</span>
                  Finish These {activeStep.whatToDo.length} Easy Tasks
                </h3>
                <span className="text-xs font-bold text-slate-500">
                  {activeState?.checklist.length || 0} / {activeStep.whatToDo.length} done
                </span>
              </div>

              <div className="space-y-2">
                {activeStep.whatToDo.map((task, idx) => {
                  const checked = Boolean(activeState?.checklist.includes(idx));
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={savingTask}
                      onClick={() => handleToggleChecklist(activeStep, idx)}
                      className={`w-full text-left p-3.5 rounded-2xl border flex items-start gap-3 transition-all ${
                        checked
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-900/50 text-emerald-900 dark:text-emerald-200'
                          : 'bg-slate-50 dark:bg-[#15171C] border-slate-200 dark:border-[#252932] hover:border-blue-400'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <span className={`text-xs sm:text-sm font-medium ${checked ? 'line-through opacity-80' : ''}`}>
                        {task}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <span><strong>Smart Tip:</strong> {activeStep.studyTip}</span>
              </div>
            </div>

            {/* Part B: Locked Proctored CBT Checkpoint */}
            <div className="pt-5 border-t border-slate-100 dark:border-[#252932] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold flex items-center gap-2">
                  <span className={`w-6 h-6 rounded-lg text-white text-xs flex items-center justify-center ${activeState?.cbtUnlocked ? 'bg-emerald-600' : 'bg-slate-400'}`}>
                    B
                  </span>
                  Pass the Proctored CBT Test to Unlock Next Step
                </h3>
                {activeState?.cbtPassed && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Passed ({activeState.bestAccuracy}%)
                  </span>
                )}
              </div>

              <div
                className={`p-5 rounded-2xl border space-y-3 ${
                  activeState?.cbtUnlocked
                    ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/40'
                    : 'bg-slate-50 dark:bg-[#0E1015] border-dashed border-slate-300 dark:border-[#252932]'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-[#A7AFBD]">
                  <ShieldCheck className="w-4 h-4 text-brand-red shrink-0" />
                  <span>
                    <strong>{activeStep.cbtQuestions.length} Questions</strong> • <strong>{blueprint.cbtMinutesPerStep} min</strong> • Fullscreen • <strong>3 proctoring chances</strong> • Need <strong>{blueprint.passPercent}%+</strong>
                  </span>
                </div>

                {!activeState?.cbtUnlocked && (
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    {isAuthenticated
                      ? 'Tick all 3 tasks in Part A above to unlock this CBT test!'
                      : 'Sign in and tick all 3 tasks above to unlock this CBT test!'}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleStartCbt(activeStep)}
                    className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                      activeState?.cbtUnlocked
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                        : 'bg-slate-200 dark:bg-[#1E222B] text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {activeState?.cbtUnlocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                    <span>
                      {activeState?.cbtPassed
                        ? 'Retake Proctored CBT Test'
                        : 'Start Proctored CBT Test'}
                    </span>
                  </button>

                  {activeState?.cbtPassed && activeStep.order < blueprint.steps.length && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = blueprint.steps[activeStep.order];
                        if (next) setSelectedStepId(next.id);
                      }}
                      className="px-4 py-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
                    >
                      Continue to Step {activeStep.order + 1} →
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Total Curriculum Visualization & Free Resources */}
        <TotalCurriculumMap
          blueprint={blueprint}
          getStepState={getStepState}
          onSelectStep={(step) => handleSelectStep(step, true)}
        />
      </div>

      {/* Proctored CBT Checkpoint Modal */}
      {activeCbtStep && (
        <StepCbtModal
          blueprint={blueprint}
          step={activeCbtStep}
          onClose={() => setActiveCbtStep(null)}
          onProgressUpdated={(updated) => {
            setProgress(updated);
            // If they just unlocked the next step, stay on modal results screen until they click Next.
          }}
        />
      )}
    </div>
  );
};

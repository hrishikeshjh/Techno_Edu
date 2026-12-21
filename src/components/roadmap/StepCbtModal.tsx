import React, { useCallback, useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Loader2,
  Maximize2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  X,
  XCircle,
} from 'lucide-react';
import type { BlueprintStep, ExamBlueprint } from '../../data/blueprints';
import {
  submitStepCbtAttempt,
  type BlueprintExamProgress,
  type StepCbtSubmitResult,
} from '../../lib/blueprintApi';

const MAX_VIOLATIONS = 3;

interface Props {
  blueprint: ExamBlueprint;
  step: BlueprintStep;
  onClose: () => void;
  onProgressUpdated: (progress: BlueprintExamProgress) => void;
}

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const StepCbtModal: React.FC<Props> = ({
  blueprint,
  step,
  onClose,
  onProgressUpdated,
}) => {
  const questions = step.cbtQuestions;
  const totalSeconds = Math.max(120, (blueprint.cbtMinutesPerStep || 4) * 60);
  const fullscreenSupported =
    typeof document !== 'undefined' && typeof document.documentElement?.requestFullscreen === 'function';

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [timeLeft, setTimeLeft] = useState(totalSeconds);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const [violations, setViolations] = useState(0);
  const [warning, setWarning] = useState<{ open: boolean; reason: string; count: number }>({
    open: false,
    reason: '',
    count: 0,
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<StepCbtSubmitResult | null>(null);

  const lastViolationAtRef = useRef(0);
  const violationsRef = useRef(0);
  const submittedRef = useRef(false);
  const enteredFsOnceRef = useRef(
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const answersRef = useRef<Record<string, number | null>>({});

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    violationsRef.current = violations;
  }, [violations]);

  const requestFs = useCallback(async () => {
    if (!fullscreenSupported) return;
    if (document.fullscreenElement) {
      setIsFullscreen(true);
      enteredFsOnceRef.current = true;
      return;
    }
    try {
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
      enteredFsOnceRef.current = true;
    } catch {
      setIsFullscreen(false);
    }
  }, [fullscreenSupported]);

  const exitFs = useCallback(() => {
    if (typeof document !== 'undefined' && document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  useEffect(() => {
    requestFs();
    return () => exitFs();
  }, [requestFs, exitFs]);

  const handleSubmit = useCallback(
    async (overrideViolations?: number) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      setSubmitError(null);
      setWarning({ open: false, reason: '', count: overrideViolations ?? violationsRef.current });

      try {
        const res = await submitStepCbtAttempt(
          blueprint.examId,
          step.id,
          answersRef.current,
          overrideViolations ?? violationsRef.current
        );
        setResult(res.result);
        onProgressUpdated(res.progress);
        exitFs();
        if (res.result.passed) {
          try {
            confetti({ particleCount: 90, spread: 70, origin: { y: 0.65 } });
          } catch {}
        }
      } catch (err: any) {
        submittedRef.current = false;
        setSubmitError(err?.message || 'Could not submit your CBT test. Please sign in and try again.');
      } finally {
        setSubmitting(false);
      }
    },
    [blueprint.examId, step.id, onProgressUpdated, exitFs]
  );

  const registerViolation = useCallback(
    (reason: string) => {
      if (submittedRef.current || result) return;
      const now = Date.now();
      if (now - lastViolationAtRef.current < 800) return;
      lastViolationAtRef.current = now;

      const next = Math.min(MAX_VIOLATIONS, violationsRef.current + 1);
      violationsRef.current = next;
      setViolations(next);

      if (next >= MAX_VIOLATIONS) {
        handleSubmit(next);
      } else {
        setWarning({ open: true, reason, count: next });
      }
    },
    [result, handleSubmit]
  );

  // Strict 3-strike proctoring listeners while active
  useEffect(() => {
    if (result) return;
    const onVisibility = () => {
      if (document.hidden) registerViolation('Switched tab or minimized the exam window');
    };
    const onBlur = () => registerViolation('Left the exam window or switched apps');
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (active) enteredFsOnceRef.current = true;
      else if (enteredFsOnceRef.current && !submittedRef.current) {
        registerViolation('Exited fullscreen mode');
      }
    };
    const onCopy = (e: ClipboardEvent) => {
      e.preventDefault();
      registerViolation('Tried to copy text during the CBT test');
    };
    const onCut = (e: ClipboardEvent) => {
      e.preventDefault();
      registerViolation('Tried to cut text during the CBT test');
    };
    const onPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      registerViolation('Tried to paste text during the CBT test');
    };
    const onCtx = (e: MouseEvent) => {
      e.preventDefault();
      registerViolation('Opened right-click menu');
    };
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === 'F12' || e.key === 'PrintScreen') {
        e.preventDefault();
        registerViolation(`Pressed restricted key (${e.key})`);
      } else if (mod && e.shiftKey && ['i', 'j', 'c'].includes(k)) {
        e.preventDefault();
        registerViolation('Tried to open developer tools');
      } else if (mod && ['c', 'v', 'x', 'a', 'u', 's', 'p'].includes(k)) {
        e.preventDefault();
        registerViolation(`Used restricted shortcut (${e.metaKey ? 'Cmd' : 'Ctrl'}+${k.toUpperCase()})`);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCut);
    document.addEventListener('paste', onPaste);
    document.addEventListener('contextmenu', onCtx);
    window.addEventListener('keydown', onKey, true);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCut);
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('contextmenu', onCtx);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [result, registerViolation]);

  // Timer
  useEffect(() => {
    if (result || submitting) return;
    const t = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(t);
          handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [result, submitting, handleSubmit]);

  const handleRetry = () => {
    submittedRef.current = false;
    violationsRef.current = 0;
    setViolations(0);
    setAnswers({});
    setFlagged({});
    setCurrentIndex(0);
    setTimeLeft(totalSeconds);
    setResult(null);
    setSubmitError(null);
    requestFs();
  };

  const currentQ = questions[currentIndex];
  const answeredCount = questions.filter((q) => answers[q.id] !== undefined && answers[q.id] !== null).length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-100 dark:bg-[#08090B] text-slate-900 dark:text-[#F8FAFC] flex flex-col overflow-y-auto select-none">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-white dark:bg-[#0E1015] border-b border-slate-200 dark:border-[#252932] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-brand-red text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold truncate">
              {blueprint.shortCode} • Step {step.order} CBT Unlock Test
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-[#A7AFBD] truncate">
              {step.title} • Pass {blueprint.passPercent}%+ to unlock next step • {blueprint.markingLabel}
            </p>
          </div>
        </div>

        {!result ? (
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold ${
                violations === 0
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-300'
                  : violations === 1
                    ? 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-300'
                    : 'bg-rose-50 border-rose-300 text-rose-700 dark:bg-rose-950/50 dark:border-rose-900 dark:text-rose-300 animate-pulse'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Violations: {violations}/{MAX_VIOLATIONS}
            </span>

            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-xs font-extrabold tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              {formatClock(timeLeft)}
            </span>

            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmit()}
              className="px-4 py-2 rounded-xl bg-brand-red hover:bg-brand-darkred text-white text-xs font-bold disabled:opacity-50"
            >
              {submitting ? 'Grading...' : 'Submit CBT'}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              exitFs();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
          >
            <X className="w-3.5 h-3.5" /> Back to Roadmap
          </button>
        )}
      </header>

      {/* Body */}
      {!result ? (
        <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-6 space-y-5 shadow-sm">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-[#252932]">
              <span className="px-3 py-1 rounded-lg bg-slate-900 text-white dark:bg-[#252932] text-xs font-bold">
                Question {currentIndex + 1} of {questions.length}
              </span>
              <button
                type="button"
                onClick={() => setFlagged((prev) => ({ ...prev, [currentQ.id]: !prev[currentQ.id] }))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                  flagged[currentQ.id]
                    ? 'bg-amber-50 border-amber-300 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                    : 'border-slate-200 dark:border-[#252932] text-slate-600 dark:text-slate-300'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                {flagged[currentQ.id] ? 'Flagged' : 'Flag'}
              </button>
            </div>

            <p className="text-base font-bold leading-relaxed">{currentQ.question}</p>

            <div className="space-y-2.5">
              {currentQ.options.map((opt, idx) => {
                const selected = answers[currentQ.id] === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setAnswers((prev) => ({ ...prev, [currentQ.id]: idx }))}
                    className={`w-full text-left p-3.5 rounded-2xl border text-sm flex items-start gap-3 transition-all ${
                      selected
                        ? 'border-brand-red bg-red-50/70 dark:bg-red-950/30 text-brand-red dark:text-red-300 font-semibold'
                        : 'border-slate-200 dark:border-[#252932] bg-slate-50/60 dark:bg-[#15171C] hover:border-slate-300'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                        selected ? 'bg-brand-red text-white' : 'border border-slate-300 dark:border-slate-600 text-slate-500'
                      }`}
                    >
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span className="flex-1 pt-0.5">{opt}</span>
                  </button>
                );
              })}
            </div>

            {submitError && <p className="text-xs font-semibold text-rose-600">{submitError}</p>}

            <div className="pt-4 border-t border-slate-100 dark:border-[#252932] flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#252932] text-xs font-bold disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" /> Prev
              </button>
              <button
                type="button"
                onClick={() => setAnswers((prev) => ({ ...prev, [currentQ.id]: null }))}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Clear
              </button>
              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit()}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-brand-red text-white text-xs font-bold"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Finish &amp; Unlock
                </button>
              )}
            </div>
          </div>

          {/* Mini Palette */}
          <aside className="lg:col-span-4 bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Question Palette</span>
              <span className="text-slate-500">{answeredCount}/{questions.length}</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {questions.map((q, idx) => {
                const answered = answers[q.id] !== undefined && answers[q.id] !== null;
                const isFlag = Boolean(flagged[q.id]);
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-10 rounded-xl border text-xs font-bold ${
                      isFlag
                        ? 'bg-amber-100 border-amber-300 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                        : answered
                          ? 'bg-emerald-100 border-emerald-300 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-slate-100 border-slate-200 text-slate-600 dark:bg-[#15171C] dark:border-[#252932]'
                    } ${idx === currentIndex ? 'ring-2 ring-brand-red' : ''}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Answers stay hidden until submit. Leaving fullscreen, switching tabs, copying text, or right-clicking uses 1 of your <strong>3 chances</strong>.
            </p>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Quit this CBT test? Your current answers will not unlock the next step.')) {
                  exitFs();
                  onClose();
                }
              }}
              className="w-full py-2 rounded-xl border border-slate-200 dark:border-[#252932] text-xs font-semibold text-slate-500 hover:text-rose-600"
            >
              Cancel &amp; Exit Test
            </button>
          </aside>
        </main>
      ) : (
        /* Results Screen (Answers Revealed ONLY After Submit!) */
        <main className="flex-1 max-w-3xl w-full mx-auto p-4 sm:p-6 space-y-5 select-text">
          <div
            className={`rounded-3xl p-6 sm:p-8 border text-center space-y-3 ${
              result.passed
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50'
            }`}
          >
            <div className="text-4xl">{result.passed ? '🎉' : '💪'}</div>
            <h3 className="text-xl sm:text-2xl font-extrabold">
              {result.passed
                ? result.unlockedNextStep
                  ? `Awesome! Step ${result.unlockedNextStep.order} Unlocked!`
                  : 'You Beat the Whole Roadmap! Champion!'
                : `Almost There! You scored ${result.accuracyPercent}% (Need ${result.passPercent}%)`}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-[#A7AFBD]">
              {result.correctCount} / {result.totalQuestions} correct • Marks: <strong>{result.rawMarks} / {result.maxMarks}</strong>
              {result.violations > 0 && ` • Proctoring warnings: ${result.violations}/${MAX_VIOLATIONS}`}
            </p>
            {result.unlockedNextStep && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-bold">
                <Unlock className="w-3.5 h-3.5" />
                Unlocked: Step {result.unlockedNextStep.order} — {result.unlockedNextStep.title}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {!result.passed && (
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-red text-white text-xs font-bold hover:bg-brand-darkred"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Try CBT Again
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  exitFs();
                  onClose();
                }}
                className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
              >
                {result.passed && result.unlockedNextStep ? 'Go to Next Step →' : 'Back to Roadmap'}
              </button>
            </div>
          </div>

          {/* Explanations unlocked after submit */}
          <div className="space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Answer Review &amp; Simple Explanations
            </h4>
            {result.review.map((item, idx) => (
              <div
                key={item.questionId}
                className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-4 space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                    Q{idx + 1}. {item.question}
                  </div>
                  {item.isCorrect ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                  )}
                </div>
                <div className="text-[11px] space-y-0.5">
                  <div>
                    Your answer:{' '}
                    <strong className={item.isCorrect ? 'text-emerald-600' : 'text-rose-600'}>
                      {item.selectedIndex !== null ? item.options[item.selectedIndex] : 'Not answered'}
                    </strong>
                  </div>
                  <div>
                    Correct answer: <strong className="text-emerald-600">{item.options[item.correctIndex]}</strong>
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-[#A7AFBD] bg-slate-50 dark:bg-[#15171C] p-2.5 rounded-xl">
                  💡 {item.explanation}
                </p>
              </div>
            ))}
          </div>
        </main>
      )}

      {/* Fullscreen Gate if blocked or exited */}
      {fullscreenSupported && !isFullscreen && !warning.open && !result && !submitting && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-7 text-center space-y-4 shadow-2xl">
            <Maximize2 className="w-10 h-10 text-brand-red mx-auto" />
            <h3 className="text-lg font-extrabold">Fullscreen Needed</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              This CBT unlock test runs in fullscreen mode with <strong>3 proctoring chances</strong> (no tab switch, copy, or right-click).
            </p>
            <button
              type="button"
              onClick={requestFs}
              className="w-full py-3 rounded-xl bg-brand-red text-white text-xs font-bold"
            >
              Enter Fullscreen &amp; Start CBT
            </button>
          </div>
        </div>
      )}

      {/* Warning Modal (Strikes 1 & 2) */}
      {warning.open && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-[#111318] border border-rose-200 dark:border-rose-900 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-7 h-7 text-rose-500 shrink-0" />
              <div>
                <h3 className="text-base font-extrabold">
                  Warning {warning.count} of {MAX_VIOLATIONS}
                </h3>
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 mt-0.5">
                  {warning.reason}
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-[#A7AFBD]">
              You have <strong>{MAX_VIOLATIONS - warning.count} chance{MAX_VIOLATIONS - warning.count === 1 ? '' : 's'} left</strong>. Strike {MAX_VIOLATIONS} auto-submits your CBT immediately!
            </p>
            <button
              type="button"
              onClick={() => {
                setWarning({ open: false, reason: '', count: warning.count });
                requestFs();
              }}
              className="w-full py-2.5 rounded-xl bg-brand-red text-white text-xs font-bold"
            >
              Re-enter Fullscreen &amp; Resume
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

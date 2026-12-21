import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  LayoutGrid,
  Loader2,
  Maximize2,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useRagStore } from '../../store/ragStore';
import { ModalContainer } from '../common/InteractiveUI';
import { QualityBadges } from './QualityBadges';

interface MockTestRunnerProps {
  testId: string;
}

const MAX_VIOLATIONS = 3;
const PROCTOR_STORAGE_PREFIX = 'technoedu_proctor_';
const PROCTOR_REPORT_PREFIX = 'technoedu_proctor_report_';

interface ProctorLogEntry {
  reason: string;
  at: string;
}

interface StoredProctorState {
  violations: number;
  log: ProctorLogEntry[];
}

function loadProctorState(testId: string): StoredProctorState {
  try {
    const raw = localStorage.getItem(`${PROCTOR_STORAGE_PREFIX}${testId}`);
    if (!raw) return { violations: 0, log: [] };
    const parsed = JSON.parse(raw) as StoredProctorState;
    return {
      violations: Math.max(0, Math.min(MAX_VIOLATIONS, Number(parsed.violations) || 0)),
      log: Array.isArray(parsed.log) ? parsed.log : [],
    };
  } catch {
    return { violations: 0, log: [] };
  }
}

function saveProctorState(testId: string, state: StoredProctorState) {
  try {
    localStorage.setItem(`${PROCTOR_STORAGE_PREFIX}${testId}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function clearProctorState(testId: string) {
  try {
    localStorage.removeItem(`${PROCTOR_STORAGE_PREFIX}${testId}`);
  } catch {
    // Ignore
  }
}

function saveProctorReport(
  testId: string,
  report: { violations: number; maxViolations: number; autoSubmitted: boolean; log: ProctorLogEntry[] }
) {
  try {
    sessionStorage.setItem(`${PROCTOR_REPORT_PREFIX}${testId}`, JSON.stringify(report));
  } catch {
    // Ignore
  }
}

function formatTimer(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || target.isContentEditable;
}

export const MockTestRunner: React.FC<MockTestRunnerProps> = ({ testId }) => {
  const navigate = useNavigate();
  const {
    activeTest,
    isLoadingTest,
    testError,
    currentQuestionIndex,
    userAnswers,
    flaggedQuestions,
    timeRemaining,
    isSubmittingTest,
    startTest,
    answerQuestion,
    toggleFlagQuestion,
    goToQuestion,
    nextQuestion,
    prevQuestion,
    tickTimer,
    submitTest,
  } = useRagStore();

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showMobilePalette, setShowMobilePalette] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [visitedQuestions, setVisitedQuestions] = useState<Record<string, boolean>>({});

  // Proctoring state
  const fullscreenSupported =
    typeof document !== 'undefined' && typeof document.documentElement?.requestFullscreen === 'function';
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const [proctorState, setProctorState] = useState<StoredProctorState>(() => loadProctorState(testId));
  const [warningModal, setWarningModal] = useState<{ open: boolean; reason: string; count: number }>({
    open: false,
    reason: '',
    count: 0,
  });

  const lastViolationAtRef = useRef<number>(0);
  const autoSubmittingRef = useRef<boolean>(false);
  const submittedRef = useRef<boolean>(false);
  const enteredFullscreenOnceRef = useRef<boolean>(
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const proctorStateRef = useRef<StoredProctorState>(proctorState);

  useEffect(() => {
    proctorStateRef.current = proctorState;
  }, [proctorState]);

  useEffect(() => {
    const initial = loadProctorState(testId);
    setProctorState(initial);
    proctorStateRef.current = initial;
    autoSubmittingRef.current = false;
    submittedRef.current = false;
    if (testId) {
      startTest(testId);
    }
  }, [testId, startTest]);

  // Track visited questions for authentic CBT palette
  useEffect(() => {
    const q = activeTest?.questions[currentQuestionIndex];
    if (q?.id) {
      setVisitedQuestions((prev) => (prev[q.id] ? prev : { ...prev, [q.id]: true }));
    }
  }, [activeTest, currentQuestionIndex]);

  const requestFullscreenSafe = useCallback(async () => {
    if (!fullscreenSupported) return;
    if (document.fullscreenElement) {
      setIsFullscreen(true);
      enteredFullscreenOnceRef.current = true;
      return;
    }
    try {
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
      enteredFullscreenOnceRef.current = true;
    } catch {
      // Browser blocked auto-fullscreen; user will click the fullscreen gate button.
      setIsFullscreen(false);
    }
  }, [fullscreenSupported]);

  const exitFullscreenSafe = useCallback(() => {
    if (typeof document !== 'undefined' && document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  // Attempt auto-fullscreen as soon as the test loads, and exit on unmount.
  useEffect(() => {
    if (!activeTest) return;
    requestFullscreenSafe();
    return () => {
      exitFullscreenSafe();
    };
  }, [activeTest, requestFullscreenSafe, exitFullscreenSafe]);

  const performSubmit = useCallback(
    async (autoSubmittedByProctor = false, finalState?: StoredProctorState) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitError(null);

      const snapshot = finalState || proctorStateRef.current;
      try {
        const results = await submitTest();
        saveProctorReport(results.testId, {
          violations: snapshot.violations,
          maxViolations: MAX_VIOLATIONS,
          autoSubmitted: autoSubmittedByProctor,
          log: snapshot.log,
        });
        clearProctorState(testId);
        setShowConfirmModal(false);
        setWarningModal({ open: false, reason: '', count: snapshot.violations });
        exitFullscreenSafe();
        navigate(`/mock-test/results/${results.testId}`, { replace: true });
      } catch (err: any) {
        submittedRef.current = false;
        autoSubmittingRef.current = false;
        setSubmitError(err?.message || 'Failed to submit test.');
      }
    },
    [submitTest, testId, navigate, exitFullscreenSafe]
  );

  const registerViolation = useCallback(
    (reason: string) => {
      if (!activeTest || isSubmittingTest || submittedRef.current || autoSubmittingRef.current) return;

      const now = Date.now();
      // Debounce duplicate events fired together (e.g. blur + visibilitychange on Alt+Tab).
      if (now - lastViolationAtRef.current < 800) return;
      lastViolationAtRef.current = now;

      const current = proctorStateRef.current;
      const nextCount = Math.min(MAX_VIOLATIONS, current.violations + 1);
      const nextState: StoredProctorState = {
        violations: nextCount,
        log: [...current.log, { reason, at: new Date().toISOString() }],
      };
      proctorStateRef.current = nextState;
      setProctorState(nextState);
      saveProctorState(testId, nextState);

      if (nextCount >= MAX_VIOLATIONS) {
        autoSubmittingRef.current = true;
        performSubmit(true, nextState);
      } else {
        setWarningModal({ open: true, reason, count: nextCount });
      }
    },
    [activeTest, isSubmittingTest, testId, performSubmit]
  );

  // Attach proctoring listeners while exam is active
  useEffect(() => {
    if (!activeTest || isSubmittingTest) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        registerViolation('Switched tab or minimized the exam window');
      }
    };

    const handleWindowBlur = () => {
      registerViolation('Left the exam window or switched applications');
    };

    const handleFullscreenChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (active) {
        enteredFullscreenOnceRef.current = true;
      } else if (enteredFullscreenOnceRef.current && !submittedRef.current && !autoSubmittingRef.current) {
        registerViolation('Exited fullscreen exam mode');
      }
    };

    const handleCopy = (e: ClipboardEvent) => {
      e.preventDefault();
      registerViolation('Attempted to copy exam content');
    };

    const handleCut = (e: ClipboardEvent) => {
      e.preventDefault();
      registerViolation('Attempted to cut exam content');
    };

    const handlePaste = (e: ClipboardEvent) => {
      e.preventDefault();
      registerViolation('Attempted to paste content during the exam');
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      registerViolation('Opened right-click context menu');
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      if (e.key === 'F12' || e.key === 'PrintScreen') {
        e.preventDefault();
        registerViolation(`Pressed restricted key (${e.key})`);
        return;
      }

      if (ctrlOrMeta && e.shiftKey && ['i', 'j', 'c'].includes(key)) {
        e.preventDefault();
        registerViolation('Attempted to open developer tools');
        return;
      }

      if (ctrlOrMeta && ['c', 'v', 'x', 'u', 's', 'p'].includes(key)) {
        e.preventDefault();
        registerViolation(`Used restricted shortcut (${e.metaKey ? 'Cmd' : 'Ctrl'}+${key.toUpperCase()})`);
        return;
      }

      if (ctrlOrMeta && key === 'a' && !isEditableElement(e.target)) {
        e.preventDefault();
        registerViolation('Attempted to select all exam content');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('copy', handleCopy);
    document.addEventListener('cut', handleCut);
    document.addEventListener('paste', handlePaste);
    document.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('copy', handleCopy);
      document.removeEventListener('cut', handleCut);
      document.removeEventListener('paste', handlePaste);
      document.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [activeTest, isSubmittingTest, registerViolation]);

  // Countdown timer
  useEffect(() => {
    if (!activeTest || isSubmittingTest) return;
    const interval = setInterval(() => {
      tickTimer();
    }, 1000);
    return () => clearInterval(interval);
  }, [activeTest, isSubmittingTest, tickTimer]);

  // Auto-submit when timer expires
  useEffect(() => {
    if (activeTest && timeRemaining === 0 && !isSubmittingTest && !submittedRef.current) {
      performSubmit(false);
    }
  }, [timeRemaining, activeTest, isSubmittingTest, performSubmit]);

  const handleConfirmSubmit = () => performSubmit(false);

  if (isLoadingTest) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6">
        <div className="w-full max-w-3xl rounded-3xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-8 space-y-4 animate-pulse">
          <div className="h-6 bg-slate-200 dark:bg-[#252932] rounded w-1/3" />
          <div className="h-24 bg-slate-100 dark:bg-[#15171C] rounded w-full" />
          <div className="h-12 bg-slate-100 dark:bg-[#15171C] rounded w-full" />
        </div>
      </div>
    );
  }

  if (testError || !activeTest || activeTest.questions.length === 0) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-8 text-center space-y-3">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
          <h2 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
            Unable to Load Mock Test
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#A7AFBD]">
            {testError || 'This mock test could not be found or contains no questions.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/mock-test-generator')}
            className="px-4 py-2 rounded-xl bg-brand-red text-white text-xs font-bold"
          >
            Generate a New Test
          </button>
        </div>
      </div>
    );
  }

  const questions = activeTest.questions;
  const currentQ = questions[currentQuestionIndex] || questions[0];
  const currentAnswer = userAnswers[currentQ.id];
  const isFlagged = Boolean(flaggedQuestions[currentQ.id]);

  const answeredCount = questions.filter((q) => {
    const ans = userAnswers[q.id];
    if (Array.isArray(ans)) return ans.length > 0;
    return typeof ans === 'string' && ans.trim() !== '';
  }).length;
  const flaggedCount = questions.filter((q) => flaggedQuestions[q.id]).length;
  const notVisitedCount = questions.filter((q) => !visitedQuestions[q.id]).length;
  const unansweredCount = questions.length - answeredCount;
  const lowTime = timeRemaining <= 300;
  const chancesLeft = Math.max(0, MAX_VIOLATIONS - proctorState.violations);

  const handleSaveAndNext = () => {
    if (currentQuestionIndex < questions.length - 1) {
      nextQuestion();
    } else {
      setShowConfirmModal(true);
    }
  };

  const handleMarkAndNext = () => {
    if (!isFlagged) toggleFlagQuestion(currentQ.id);
    if (currentQuestionIndex < questions.length - 1) {
      nextQuestion();
    }
  };

  const needsFullscreenGate =
    fullscreenSupported && !isFullscreen && !warningModal.open && !showConfirmModal && !isSubmittingTest;

  return (
    <div className="min-h-dvh flex flex-col select-none">
      {/* Fixed CBT Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-[#252932] bg-white/95 dark:bg-[#0E1015]/95 backdrop-blur px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="min-w-0 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-brand-red text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
              {activeTest.title || 'Proctored CBT Mock Test'}
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-[#7F8795]">
              Question {currentQuestionIndex + 1} of {questions.length} • Proctored Mode
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
          {/* Proctoring Strike Counter */}
          <div
            aria-label="Proctoring violations"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold ${
              proctorState.violations === 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-900/50 dark:text-emerald-300'
                : proctorState.violations === 1
                  ? 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/40 dark:border-amber-900/50 dark:text-amber-300'
                  : 'bg-rose-50 border-rose-300 text-rose-700 dark:bg-rose-950/50 dark:border-rose-900 dark:text-rose-300 animate-pulse'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Violations: {proctorState.violations}/{MAX_VIOLATIONS}
            </span>
          </div>

          {fullscreenSupported && !isFullscreen && (
            <button
              type="button"
              onClick={requestFullscreenSafe}
              className="no-min-touch inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-[11px] font-bold"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Fullscreen</span>
            </button>
          )}

          <div
            aria-label="Time remaining"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-extrabold tabular-nums ${
              lowTime
                ? 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-900/50 dark:text-rose-300 animate-pulse'
                : 'bg-slate-50 border-slate-200 text-slate-800 dark:bg-[#15171C] dark:border-[#252932] dark:text-[#F8FAFC]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{formatTimer(timeRemaining)}</span>
          </div>

          <button
            type="button"
            onClick={() => setShowMobilePalette((v) => !v)}
            className="lg:hidden no-min-touch p-2 rounded-xl border border-slate-200 dark:border-[#252932] text-slate-600 dark:text-slate-300"
            aria-label="Toggle question palette"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowConfirmModal(true)}
            className="no-min-touch inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-red hover:bg-brand-darkred text-white text-xs font-bold shadow-xs"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Submit Test</span>
          </button>
        </div>
      </header>

      {/* Main CBT Body */}
      <div className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Question Canvas (8/9 cols) */}
        <div className="lg:col-span-9 rounded-3xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-5 sm:p-7 shadow-sm flex flex-col justify-between min-h-[calc(100dvh-130px)]">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-[#252932]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-lg bg-slate-900 text-white dark:bg-[#252932] text-xs font-bold">
                  Question {currentQuestionIndex + 1}
                </span>
                <QualityBadges
                  difficulty={currentQ.difficulty}
                  bloomLevel={currentQ.bloomLevel}
                  compact
                />
              </div>

              <button
                type="button"
                onClick={() => toggleFlagQuestion(currentQ.id)}
                aria-pressed={isFlagged}
                className={`no-min-touch inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                  isFlagged
                    ? 'bg-amber-50 border-amber-300 text-amber-700 dark:bg-amber-950/40 dark:border-amber-900/50 dark:text-amber-300'
                    : 'border-slate-200 dark:border-[#252932] text-slate-600 dark:text-[#A7AFBD] hover:border-amber-300'
                }`}
              >
                <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isFlagged ? 'Flagged' : 'Flag for Review'}</span>
              </button>
            </div>

            {/* Prompt */}
            <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-[#F8FAFC] leading-relaxed whitespace-pre-line">
              {currentQ.question}
            </p>

            {/* Matrix for Match questions */}
            {currentQ.matrix && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-xs">
                <div>
                  <div className="font-bold text-slate-500 mb-1">List I</div>
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                    {currentQ.matrix.listA.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="font-bold text-slate-500 mb-1">List II</div>
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                    {currentQ.matrix.listB.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {/* Answer Input */}
            {currentQ.options && currentQ.options.length > 0 ? (
              <div className="space-y-2.5" role="radiogroup" aria-label={`Options for question ${currentQuestionIndex + 1}`}>
                {currentQ.options.map((opt, idx) => {
                  const isSelected = currentAnswer === opt;
                  return (
                    <button
                      key={idx}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => answerQuestion(currentQ.id, opt)}
                      className={`w-full text-left p-3.5 rounded-2xl border text-xs sm:text-sm flex items-start gap-3 transition-all ${
                        isSelected
                          ? 'border-brand-red bg-red-50/70 dark:bg-red-950/30 text-brand-red dark:text-red-300 font-semibold shadow-xs'
                          : 'border-slate-200 dark:border-[#252932] bg-slate-50/50 dark:bg-[#15171C] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                          isSelected
                            ? 'bg-brand-red text-white'
                            : 'border border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="flex-1 pt-0.5">{opt}</span>
                    </button>
                  );
                })}
              </div>
            ) : currentQ.type === 'fill' || currentQ.type === 'numerical' ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="rag-runner-input"
                  className="block text-xs font-semibold text-slate-600 dark:text-[#A7AFBD]"
                >
                  Your {currentQ.type === 'numerical' ? 'Numerical' : 'Answer'} Response
                </label>
                <input
                  id="rag-runner-input"
                  type="text"
                  value={typeof currentAnswer === 'string' ? currentAnswer : ''}
                  onChange={(e) => answerQuestion(currentQ.id, e.target.value)}
                  placeholder="Type your answer..."
                  className="select-text w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#0E1015] text-sm text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-brand-red"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label
                  htmlFor="rag-runner-textarea"
                  className="block text-xs font-semibold text-slate-600 dark:text-[#A7AFBD]"
                >
                  Your Written Response
                </label>
                <textarea
                  id="rag-runner-textarea"
                  rows={5}
                  value={typeof currentAnswer === 'string' ? currentAnswer : ''}
                  onChange={(e) => answerQuestion(currentQ.id, e.target.value)}
                  placeholder="Write a clear, structured response..."
                  className="select-text w-full p-4 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#0E1015] text-sm text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-brand-red"
                />
              </div>
            )}
          </div>

          {/* CBT Action Footer */}
          <div className="pt-5 mt-6 border-t border-slate-100 dark:border-[#252932] flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={prevQuestion}
                disabled={currentQuestionIndex === 0}
                className="no-min-touch inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#252932] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1D23] disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <button
                type="button"
                onClick={() => answerQuestion(currentQ.id, '')}
                className="no-min-touch px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white"
              >
                Clear Response
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleMarkAndNext}
                className="no-min-touch px-3.5 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-bold hover:opacity-90"
              >
                Mark for Review &amp; Next
              </button>

              {currentQuestionIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={handleSaveAndNext}
                  className="no-min-touch inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(true)}
                  className="no-min-touch inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-red text-white text-xs font-bold hover:bg-brand-darkred"
                >
                  <span>Finish &amp; Submit</span>
                  <CheckCircle2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* CBT Question Palette (3 cols) */}
        <aside
          aria-label="Question navigation grid"
          className={`${
            showMobilePalette ? 'block' : 'hidden'
          } lg:block lg:col-span-3 rounded-3xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-5 shadow-sm space-y-4 sticky top-20`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Question Palette
            </h2>
            <span className="text-[11px] font-semibold text-slate-500">
              {answeredCount}/{questions.length}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2 max-h-[50vh] overflow-y-auto pr-0.5">
            {questions.map((q, idx) => {
              const ans = userAnswers[q.id];
              const isAnswered = Array.isArray(ans)
                ? ans.length > 0
                : typeof ans === 'string' && ans.trim() !== '';
              const qFlagged = Boolean(flaggedQuestions[q.id]);
              const isVisited = Boolean(visitedQuestions[q.id]);
              const isCurrent = idx === currentQuestionIndex;

              let btnClass =
                'bg-slate-100 text-slate-700 border-slate-200 dark:bg-[#15171C] dark:text-[#A7AFBD] dark:border-[#252932]';
              if (qFlagged) {
                btnClass =
                  'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
              } else if (isAnswered) {
                btnClass =
                  'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
              } else if (isVisited) {
                btnClass =
                  'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-900/50';
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    goToQuestion(idx);
                    setShowMobilePalette(false);
                  }}
                  aria-label={`Jump to question ${idx + 1}${isAnswered ? ', answered' : ''}${
                    qFlagged ? ', flagged' : ''
                  }`}
                  className={`no-min-touch h-9 rounded-xl border text-xs font-bold transition-all ${btnClass} ${
                    isCurrent ? 'ring-2 ring-brand-red ring-offset-1 dark:ring-offset-[#111318]' : ''
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          {/* CBT Legend */}
          <div className="pt-3 border-t border-slate-100 dark:border-[#252932] grid grid-cols-2 gap-2 text-[11px] text-slate-500 dark:text-[#A7AFBD]">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-emerald-500/80" />
              <span>Answered ({answeredCount})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-400/90" />
              <span>Flagged ({flaggedCount})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-rose-400/80" />
              <span>Skipped ({Math.max(0, unansweredCount - notVisitedCount)})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-slate-300 dark:bg-slate-600" />
              <span>Not Visited ({notVisitedCount})</span>
            </div>
          </div>

          {/* Compact Integrity Status */}
          <div className="pt-3 border-t border-slate-100 dark:border-[#252932] text-[11px] text-slate-500 dark:text-[#A7AFBD] space-y-1">
            <div className="flex items-center justify-between font-bold text-slate-700 dark:text-slate-200">
              <span>Proctor Status</span>
              <span className={chancesLeft === 1 ? 'text-rose-500' : 'text-emerald-600'}>
                {chancesLeft} chance{chancesLeft === 1 ? '' : 's'} left
              </span>
            </div>
            <p className="text-[10px] leading-relaxed text-slate-400">
              Copy/paste, right-click, tab switches, and exiting fullscreen are monitored.
            </p>
          </div>
        </aside>
      </div>

      {/* Fullscreen Gate Overlay (shown only if browser blocked auto-fullscreen or user exited) */}
      {needsFullscreenGate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md">
          <div className="max-w-md w-full bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-7 text-center shadow-2xl space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/40 text-brand-red flex items-center justify-center mx-auto">
              <Maximize2 className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              Fullscreen Required
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#A7AFBD] leading-relaxed">
              This is a proctored CBT exam. Enter fullscreen mode to view and answer questions. Leaving fullscreen or switching tabs counts toward your <strong>{MAX_VIOLATIONS} violation limit</strong>.
            </p>
            <button
              type="button"
              onClick={requestFullscreenSafe}
              className="w-full py-3 rounded-xl bg-brand-red hover:bg-brand-darkred text-white text-xs sm:text-sm font-bold shadow-red-glow flex items-center justify-center gap-2"
            >
              <Maximize2 className="w-4 h-4" />
              <span>Enter Fullscreen &amp; Start Exam</span>
            </button>
          </div>
        </div>
      )}

      {/* Proctoring Violation Warning Modal */}
      <ModalContainer
        isOpen={warningModal.open}
        onClose={() => {
          setWarningModal((prev) => ({ ...prev, open: false }));
          requestFullscreenSafe();
        }}
        ariaLabel="Proctoring Warning"
        maxWidthClass="max-w-md"
      >
        <div className="bg-white dark:bg-[#111318] border border-rose-200 dark:border-rose-900/60 rounded-3xl p-6 shadow-2xl space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                {warningModal.count >= MAX_VIOLATIONS - 1
                  ? `Final Warning (${warningModal.count} of ${MAX_VIOLATIONS})`
                  : `Proctoring Warning (${warningModal.count} of ${MAX_VIOLATIONS})`}
              </h3>
              <p className="text-xs text-rose-600 dark:text-rose-400 font-semibold mt-0.5">
                {warningModal.reason}
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-[#A7AFBD] leading-relaxed">
            You have <strong>{Math.max(0, MAX_VIOLATIONS - warningModal.count)} chance{MAX_VIOLATIONS - warningModal.count === 1 ? '' : 's'} remaining</strong>. Reaching {MAX_VIOLATIONS} violations will automatically submit your test immediately.
          </p>

          <button
            type="button"
            onClick={() => {
              setWarningModal((prev) => ({ ...prev, open: false }));
              requestFullscreenSafe();
            }}
            className="w-full py-2.5 rounded-xl bg-brand-red hover:bg-brand-darkred text-white text-xs font-bold"
          >
            {fullscreenSupported && !isFullscreen ? 'Re-enter Fullscreen & Resume' : 'I Understand, Resume Exam'}
          </button>
        </div>
      </ModalContainer>

      {/* Submit Confirmation Modal */}
      <ModalContainer
        isOpen={showConfirmModal}
        onClose={() => !isSubmittingTest && setShowConfirmModal(false)}
        ariaLabel="Confirm Mock Test Submission"
        maxWidthClass="max-w-md"
      >
        <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-6 shadow-2xl space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
            Submit Mock Test?
          </h3>
          <p className="text-xs text-slate-500 dark:text-[#A7AFBD] leading-relaxed">
            Once submitted, answers and detailed explanations will be unlocked for review.
          </p>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30">
              <div className="text-lg font-extrabold text-emerald-600">{answeredCount}</div>
              <div className="text-[10px] font-bold text-slate-500 uppercase">Answered</div>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30">
              <div className="text-lg font-extrabold text-amber-600">{flaggedCount}</div>
              <div className="text-[10px] font-bold text-slate-500 uppercase">Flagged</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-[#15171C]">
              <div className="text-lg font-extrabold text-slate-700 dark:text-slate-200">
                {unansweredCount}
              </div>
              <div className="text-[10px] font-bold text-slate-500 uppercase">Unanswered</div>
            </div>
          </div>

          {submitError && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{submitError}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowConfirmModal(false)}
              disabled={isSubmittingTest}
              className="no-min-touch px-4 py-2 rounded-xl border border-slate-200 dark:border-[#252932] text-xs font-bold text-slate-600 dark:text-slate-300"
            >
              Continue Test
            </button>
            <button
              type="button"
              onClick={handleConfirmSubmit}
              disabled={isSubmittingTest}
              className="no-min-touch inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-brand-red hover:bg-brand-darkred text-white text-xs font-bold disabled:opacity-50"
            >
              {isSubmittingTest && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSubmittingTest ? 'Submitting...' : 'Confirm Submit'}</span>
            </button>
          </div>
        </div>
      </ModalContainer>
    </div>
  );
};

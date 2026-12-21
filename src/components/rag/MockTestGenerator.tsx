import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  Clock,
  Layers,
  Lock,
  Play,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { COURSE_CONFIGS } from '../../lib/personalization/courseConfig';
import { useRagStore } from '../../store/ragStore';
import type {
  BloomLevel,
  DifficultyFilter,
  QuestionType,
} from '../../types/rag';
import { GenerationProgress } from './GenerationProgress';
import { TopicSelector } from './TopicSelector';

interface MockTestGeneratorProps {
  initialCourseId?: string;
  initialSubjectIds?: string[];
  initialTopicIds?: string[];
  initialQuery?: string;
}

const QUESTION_TYPE_OPTIONS: Array<{ value: QuestionType; label: string }> = [
  { value: 'mcq', label: 'MCQ' },
  { value: 'ar', label: 'Assertion-Reason' },
  { value: 'match', label: 'Match Following' },
  { value: 'fill', label: 'Fill in Blank' },
  { value: 'short', label: 'Short Answer' },
  { value: 'long', label: 'Long Answer' },
  { value: 'case', label: 'Case Study' },
  { value: 'numerical', label: 'Numerical' },
];

const DIFFICULTY_OPTIONS: Array<{ value: DifficultyFilter; label: string }> = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
  { value: 'mixed', label: 'Mixed' },
];

const BLOOM_OPTIONS: Array<{ value: BloomLevel; label: string }> = [
  { value: 'remember', label: 'Remember' },
  { value: 'understand', label: 'Understand' },
  { value: 'apply', label: 'Apply' },
  { value: 'analyze', label: 'Analyze' },
  { value: 'evaluate', label: 'Evaluate' },
  { value: 'create', label: 'Create' },
];

export const MockTestGenerator: React.FC<MockTestGeneratorProps> = ({
  initialCourseId,
  initialSubjectIds = [],
  initialTopicIds = [],
  initialQuery = '',
}) => {
  const navigate = useNavigate();
  const { activeCourseId, enrollments } = useAuth();

  const availableCourses = useMemo(() => {
    if (enrollments && enrollments.length > 0) {
      return enrollments.map((e) => ({
        id: e.courseId,
        name: e.courseName || COURSE_CONFIGS[e.courseId]?.name || e.courseId,
      }));
    }
    return Object.values(COURSE_CONFIGS).map((c) => ({ id: c.id, name: c.name }));
  }, [enrollments]);

  const defaultCourse =
    (initialCourseId && availableCourses.some((c) => c.id === initialCourseId)
      ? initialCourseId
      : null) ||
    activeCourseId ||
    availableCourses[0]?.id ||
    'ugc-net';

  const [courseId, setCourseId] = useState<string>(defaultCourse);
  const [subjectIds, setSubjectIds] = useState<string[]>(initialSubjectIds);
  const [topicIds, setTopicIds] = useState<string[]>(initialTopicIds);
  const [focusQuery, setFocusQuery] = useState<string>(initialQuery);
  const [questionTypes, setQuestionTypes] = useState<QuestionType[]>(['mcq']);
  const [count, setCount] = useState<number>(10);
  const [difficulty, setDifficulty] = useState<DifficultyFilter>('medium');
  const [bloomLevel, setBloomLevel] = useState<BloomLevel>('understand');
  const [testTitle, setTestTitle] = useState<string>('');
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [isCreatingTest, setIsCreatingTest] = useState<boolean>(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    if (initialCourseId && availableCourses.some((c) => c.id === initialCourseId)) {
      setCourseId(initialCourseId);
    }
  }, [initialCourseId, availableCourses]);

  useEffect(() => {
    if (initialQuery) setFocusQuery(initialQuery);
  }, [initialQuery]);

  const {
    isGenerating,
    generationProgress,
    generationTotalRequested,
    generationStatus,
    generationError,
    generationWarning,
    generatedQuestions,
    startGeneration,
    cancelGeneration,
    clearGeneratedQuestions,
    createTestFromGenerated,
  } = useRagStore();

  const toggleQuestionType = (type: QuestionType) => {
    setQuestionTypes((prev) => {
      if (prev.includes(type)) {
        return prev.length > 1 ? prev.filter((t) => t !== type) : prev;
      }
      return [...prev, type];
    });
  };

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setCreateError(null);
    await startGeneration({
      courseId,
      subjectIds: subjectIds.length > 0 ? subjectIds : undefined,
      topicIds: topicIds.length > 0 ? topicIds : undefined,
      query: focusQuery.trim() || undefined,
      questionTypes,
      count,
      difficulty,
      bloomLevel,
      stream: true,
    });
  };

  const handleCreateTest = async () => {
    setCreateError(null);
    setIsCreatingTest(true);
    try {
      // Request fullscreen directly within the click user-gesture so browsers allow it.
      if (
        typeof document !== 'undefined' &&
        !document.fullscreenElement &&
        typeof document.documentElement.requestFullscreen === 'function'
      ) {
        document.documentElement.requestFullscreen().catch(() => {
          // If blocked or unsupported, MockTestRunner displays a fullscreen gate.
        });
      }

      const test = await createTestFromGenerated({
        courseId,
        title: testTitle.trim() || undefined,
        durationMinutes,
      });
      clearGeneratedQuestions();
      navigate(`/mock-test/${test.id}`);
    } catch (err: any) {
      setCreateError(err?.message || 'Unable to save mock test.');
    } finally {
      setIsCreatingTest(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Configuration Sidebar (5 cols) */}
      <form
        onSubmit={handleGenerate}
        className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-5 sm:p-6 shadow-sm space-y-5"
      >
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-[#252932]">
          <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/40 text-brand-red flex items-center justify-center shrink-0">
            <Sliders className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
              Configure AI Mock Test
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-[#7F8795]">
              Grounded in your enrolled study materials &amp; syllabus
            </p>
          </div>
        </div>

        {/* Course Selector */}
        <div className="space-y-1.5">
          <label
            htmlFor="rag-course-select"
            className="block text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider"
          >
            Enrolled Course
          </label>
          <select
            id="rag-course-select"
            value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value);
              setSubjectIds([]);
              setTopicIds([]);
            }}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#0E1015] text-xs sm:text-sm font-medium text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-brand-red"
          >
            {availableCourses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Hierarchical Subject / Topic Tree */}
        <TopicSelector
          courseId={courseId}
          selectedSubjectIds={subjectIds}
          selectedTopicIds={topicIds}
          onChangeSubjects={setSubjectIds}
          onChangeTopics={setTopicIds}
        />

        {/* Focus Keyword / Topic Input */}
        <div className="space-y-1.5">
          <label
            htmlFor="rag-focus-query"
            className="block text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider"
          >
            Focus Concept (Optional)
          </label>
          <input
            id="rag-focus-query"
            type="text"
            value={focusQuery}
            onChange={(e) => setFocusQuery(e.target.value)}
            placeholder="e.g. Bloom's Taxonomy, Thermodynamics, Article 356..."
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#0E1015] text-xs text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 focus:outline-none focus:border-brand-red"
          />
        </div>

        {/* Question Types Multi-Select Chips */}
        <div className="space-y-2">
          <span className="block text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
            Question Types
          </span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Question types">
            {QUESTION_TYPE_OPTIONS.map((opt) => {
              const selected = questionTypes.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleQuestionType(opt.value)}
                  className={`no-min-touch inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all ${
                    selected
                      ? 'bg-brand-red text-white border-brand-red shadow-xs'
                      : 'bg-slate-50 dark:bg-[#15171C] text-slate-600 dark:text-[#A7AFBD] border-slate-200 dark:border-[#252932] hover:border-brand-red/40'
                  }`}
                >
                  {selected && <Check className="w-3 h-3" aria-hidden="true" />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Question Count Slider (5-50) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="rag-question-count"
              className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider"
            >
              Question Count
            </label>
            <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-brand-red">
              {count} Questions
            </span>
          </div>
          <input
            id="rag-question-count"
            type="range"
            min={5}
            max={50}
            step={1}
            value={count}
            onChange={(e) => {
              const next = Number(e.target.value);
              setCount(next);
              setDurationMinutes(Math.max(15, next * 2));
            }}
            className="w-full accent-brand-red cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400">
            <span>5 Qs</span>
            <span>25 Qs</span>
            <span>50 Qs</span>
          </div>
        </div>

        {/* Difficulty Radio */}
        <div className="space-y-2">
          <span className="block text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
            Difficulty Level
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Difficulty level">
            {DIFFICULTY_OPTIONS.map((opt) => {
              const active = difficulty === opt.value;
              return (
                <label
                  key={opt.value}
                  className={`cursor-pointer py-2 px-3 rounded-xl border text-center text-xs font-semibold transition-all ${
                    active
                      ? 'border-brand-red bg-red-50 dark:bg-red-950/40 text-brand-red dark:text-red-300'
                      : 'border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#0E1015] text-slate-600 dark:text-[#A7AFBD]'
                  }`}
                >
                  <input
                    type="radio"
                    name="rag-difficulty"
                    value={opt.value}
                    checked={active}
                    onChange={() => setDifficulty(opt.value)}
                    className="sr-only"
                  />
                  {opt.label}
                </label>
              );
            })}
          </div>
        </div>

        {/* Bloom Level Select */}
        <div className="space-y-1.5">
          <label
            htmlFor="rag-bloom-select"
            className="block text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider"
          >
            Bloom&apos;s Taxonomy Target
          </label>
          <select
            id="rag-bloom-select"
            value={bloomLevel}
            onChange={(e) => setBloomLevel(e.target.value as BloomLevel)}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#0E1015] text-xs sm:text-sm font-medium text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-brand-red"
          >
            {BLOOM_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Submit Generate */}
        <button
          type="submit"
          disabled={isGenerating}
          className="btn-interactive w-full py-3 px-4 rounded-xl bg-brand-red hover:bg-brand-darkred text-white text-xs sm:text-sm font-bold shadow-red-glow flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          <span>{isGenerating ? 'Generating Questions...' : 'Generate Mock Questions'}</span>
        </button>
      </form>

      {/* Live Preview Panel (7 cols) */}
      <div className="lg:col-span-7 space-y-5">
        <GenerationProgress
          isGenerating={isGenerating}
          progress={generationProgress}
          generatedCount={generatedQuestions.length}
          totalRequested={generationTotalRequested || count}
          statusMessage={generationStatus}
          error={generationError}
          warning={generationWarning}
          onCancel={cancelGeneration}
          onRetry={() => handleGenerate()}
        />

        {/* Proctored Blind Test Launch Card (Answers Hidden) */}
        {generatedQuestions.length > 0 ? (
          <div className="rounded-3xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-[#252932]">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                    Proctored CBT Test Ready ({generatedQuestions.length} Questions)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-[#A7AFBD] mt-0.5">
                    Questions and answers are sealed until you submit the test.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={clearGeneratedQuestions}
                className="no-min-touch inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Discard</span>
              </button>
            </div>

            {/* Sealed Blueprint Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-100 dark:border-[#252932]">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Questions</div>
                <div className="text-lg font-extrabold text-slate-900 dark:text-[#F8FAFC] mt-0.5">
                  {generatedQuestions.length}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-100 dark:border-[#252932]">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Difficulty</div>
                <div className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] capitalize mt-1">
                  {difficulty}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1 p-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-100 dark:border-[#252932]">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Answer Key</div>
                <div className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Hidden &amp; Locked</span>
                </div>
              </div>
            </div>

            {/* Sealed Question Slots (metadata only, no prompt/answer leaks) */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <Layers className="w-3.5 h-3.5" />
                <span>Sealed Question Paper Blueprint</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 max-h-40 overflow-y-auto pr-1">
                {generatedQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="p-2 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50/70 dark:bg-[#15171C] text-center"
                  >
                    <div className="text-[11px] font-extrabold text-slate-800 dark:text-[#F8FAFC]">
                      Q{idx + 1}
                    </div>
                    <div className="text-[10px] uppercase font-semibold text-slate-400 truncate">
                      {q.type} • {q.difficulty}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Proctoring Rules Notice */}
            <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-900/40 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
              <div className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Proctored CBT Rules</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5 text-[11px] leading-relaxed">
                <li>The exam opens automatically in <strong>fullscreen CBT mode</strong>.</li>
                <li>Tab switching, leaving the window, exiting fullscreen, copying/pasting text, right-click, or DevTools shortcuts trigger a strike.</li>
                <li>You get <strong>3 chances</strong> — the 3rd violation <strong>auto-submits</strong> your test immediately.</li>
              </ul>
            </div>

            {/* Title, Duration & Launch */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
              <input
                type="text"
                value={testTitle}
                onChange={(e) => setTestTitle(e.target.value)}
                placeholder="Optional custom test title..."
                aria-label="Test title"
                className="sm:col-span-5 h-11 px-3 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#0E1015] text-xs text-slate-900 dark:text-[#F8FAFC]"
              />
              <div className="sm:col-span-3 relative">
                <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value) || 30)}
                  aria-label="Duration in minutes"
                  className="w-full h-11 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#0E1015] text-xs text-slate-900 dark:text-[#F8FAFC]"
                />
              </div>
              <button
                type="button"
                onClick={handleCreateTest}
                disabled={isCreatingTest || isGenerating}
                className="sm:col-span-4 h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 shadow-sm"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isCreatingTest ? 'Launching...' : 'Start Proctored Test'}</span>
              </button>
            </div>

            {createError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{createError}</p>
            )}
          </div>
        ) : (
          !isGenerating && (
            <div className="rounded-3xl border border-dashed border-slate-300 dark:border-[#252932] bg-white dark:bg-[#111318] p-8 sm:p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/40 text-brand-red mx-auto flex items-center justify-center">
                <Sparkles className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                Proctored CBT Test Builder
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#A7AFBD] max-w-md mx-auto leading-relaxed">
                Select your course, optional syllabus topics, question formats, and difficulty level on the left, then click <strong>Generate Mock Questions</strong>. Answers stay completely hidden until you finish the proctored test.
              </p>
            </div>
          )
        )}
      </div>
    </div>
  );
};

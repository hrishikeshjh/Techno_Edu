import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { useReducedMotion } from '../../hooks/useMotion';
import { refineQuestion, submitFeedback } from '../../lib/ragApi';
import type { GeneratedQuestion } from '../../types/rag';
import { CitationViewer } from './CitationViewer';
import { QualityBadges } from './QualityBadges';
import { QuestionEditor } from './QuestionEditor';

interface QuestionPreviewProps {
  question: GeneratedQuestion;
  index: number;
  onUpdate: (id: string, updates: Partial<GeneratedQuestion>) => void;
  onDelete: (id: string) => void;
  testId?: string | null;
}

const TYPE_LABELS: Record<string, string> = {
  mcq: 'MCQ',
  ar: 'Assertion-Reason',
  match: 'Match Following',
  fill: 'Fill in Blank',
  short: 'Short Answer',
  long: 'Long Answer',
  case: 'Case Study',
  case_study: 'Case Study',
  numerical: 'Numerical',
  diagram: 'Diagram',
};

export const QuestionPreview: React.FC<QuestionPreviewProps> = ({
  question,
  index,
  onUpdate,
  onDelete,
  testId,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [isEditing, setIsEditing] = useState(false);
  const [showAnswer, setShowAnswer] = useState(true);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState<'up' | 'down' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleQuickRegenerate = async () => {
    setIsRegenerating(true);
    setActionError(null);
    try {
      const refined = await refineQuestion(
        question,
        'Generate a fresh, high-quality alternative version of this question from the same concept.',
        {
          courseId: question.metadata?.courseId,
          subjectIds: question.metadata?.subjectId ? [question.metadata.subjectId] : undefined,
          topicIds: question.metadata?.topicId ? [question.metadata.topicId] : undefined,
        }
      );
      onUpdate(question.id, refined);
    } catch (err: any) {
      setActionError(err?.message || 'Unable to regenerate question.');
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleFeedback = async (rating: 'up' | 'down') => {
    try {
      await submitFeedback(question.id, rating, undefined, { testId: testId || undefined });
      setFeedbackSent(rating);
    } catch {
      // ignore non-critical feedback error
    }
  };

  if (isEditing) {
    return (
      <QuestionEditor
        question={question}
        onSave={(updated) => {
          onUpdate(question.id, updated);
          setIsEditing(false);
        }}
        onCancel={() => setIsEditing(false)}
      />
    );
  }

  const risk = question.hallucinationRisk ?? question.quality?.hallucinationRisk;
  const diffMatch = question.difficultyMatch ?? question.quality?.difficultyMatch;
  const citationScore = question.quality?.citationScore;
  const formattedAnswer = Array.isArray(question.correctAnswer)
    ? question.correctAnswer.join(', ')
    : String(question.correctAnswer);

  return (
    <motion.article
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
      layout={!prefersReducedMotion}
      transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-2xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-4 sm:p-5 shadow-xs space-y-4"
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white dark:bg-[#252932] text-xs font-bold">
            Q{index + 1}
          </span>
          <span className="px-2.5 py-0.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-brand-red dark:text-red-400 text-[11px] font-bold">
            {TYPE_LABELS[question.type] || question.type.toUpperCase()}
          </span>
          <QualityBadges
            difficulty={question.difficulty}
            bloomLevel={question.bloomLevel}
            hallucinationRisk={risk}
            difficultyMatch={diffMatch}
            citationScore={citationScore}
          />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            aria-label={`Edit question ${index + 1}`}
            title="Edit question"
            className="no-min-touch p-2 rounded-lg border border-slate-200 dark:border-[#252932] text-slate-600 dark:text-slate-300 hover:text-brand-red hover:border-brand-red/40 transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleQuickRegenerate}
            disabled={isRegenerating}
            aria-label={`Regenerate question ${index + 1}`}
            title="Regenerate with AI"
            className="no-min-touch p-2 rounded-lg border border-slate-200 dark:border-[#252932] text-slate-600 dark:text-slate-300 hover:text-brand-red hover:border-brand-red/40 transition-colors disabled:opacity-50"
          >
            {isRegenerating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => onDelete(question.id)}
            aria-label={`Delete question ${index + 1}`}
            title="Delete question"
            className="no-min-touch p-2 rounded-lg border border-slate-200 dark:border-[#252932] text-slate-600 dark:text-slate-300 hover:text-rose-600 hover:border-rose-300 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {actionError && (
        <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 rounded-lg">
          {actionError}
        </div>
      )}

      {/* Question Prompt */}
      <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC] leading-relaxed whitespace-pre-line">
        {question.question}
      </p>

      {/* Match Matrix if present */}
      {question.matrix && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-xs">
          <div>
            <div className="font-bold text-slate-500 mb-1">List I</div>
            <ul className="space-y-1 text-slate-700 dark:text-slate-300">
              {question.matrix.listA.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <div className="font-bold text-slate-500 mb-1">List II</div>
            <ul className="space-y-1 text-slate-700 dark:text-slate-300">
              {question.matrix.listB.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Options */}
      {question.options && question.options.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {question.options.map((opt, idx) => {
            const isCorrect =
              showAnswer &&
              (formattedAnswer.toLowerCase() === opt.toLowerCase() ||
                formattedAnswer.toLowerCase() === String.fromCharCode(97 + idx));
            return (
              <div
                key={idx}
                className={`p-2.5 rounded-xl border text-xs flex items-start gap-2 ${
                  isCorrect
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 font-semibold'
                    : 'border-slate-200 dark:border-[#252932] bg-slate-50/60 dark:bg-[#15171C] text-slate-700 dark:text-[#A7AFBD]'
                }`}
              >
                <span className="font-bold shrink-0">{String.fromCharCode(65 + idx)}.</span>
                <span className="flex-1">{opt}</span>
                {isCorrect && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />}
              </div>
            );
          })}
        </div>
      )}

      {/* Sub-questions for Case Study */}
      {question.subQuestions && question.subQuestions.length > 0 && (
        <div className="space-y-2 pl-3 border-l-2 border-slate-200 dark:border-[#252932]">
          {question.subQuestions.map((sq, sqIdx) => (
            <div key={sq.id || sqIdx} className="text-xs space-y-1">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                ({sqIdx + 1}) {sq.question}
              </div>
              {showAnswer && (
                <div className="text-emerald-700 dark:text-emerald-400 font-medium">
                  Answer: {Array.isArray(sq.correctAnswer) ? sq.correctAnswer.join(', ') : sq.correctAnswer}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Answer & Explanation */}
      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-[#252932]">
        <button
          type="button"
          onClick={() => setShowAnswer((prev) => !prev)}
          className="no-min-touch inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-[#A7AFBD] hover:text-brand-red"
        >
          {showAnswer ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span>{showAnswer ? 'Hide Answer & Explanation' : 'Show Answer & Explanation'}</span>
        </button>

        <div className="flex items-center gap-1">
          <span className="text-[11px] text-slate-400 mr-1">Helpful?</span>
          <button
            type="button"
            onClick={() => handleFeedback('up')}
            aria-label="Thumbs up"
            className={`no-min-touch p-1.5 rounded-lg transition-colors ${
              feedbackSent === 'up'
                ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40'
                : 'text-slate-400 hover:text-emerald-600'
            }`}
          >
            <ThumbsUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleFeedback('down')}
            aria-label="Thumbs down"
            className={`no-min-touch p-1.5 rounded-lg transition-colors ${
              feedbackSent === 'down'
                ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/40'
                : 'text-slate-400 hover:text-rose-600'
            }`}
          >
            <ThumbsDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {showAnswer && (
        <div className="p-3 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40 text-xs space-y-1.5">
          <div className="font-bold text-emerald-800 dark:text-emerald-300">
            Correct Answer: {formattedAnswer}
          </div>
          {question.explanation && (
            <p className="text-slate-700 dark:text-[#A7AFBD] leading-relaxed">
              {question.explanation}
            </p>
          )}
        </div>
      )}

      {/* Expandable Citations */}
      <CitationViewer sourceChunks={question.sourceChunks} />
    </motion.article>
  );
};

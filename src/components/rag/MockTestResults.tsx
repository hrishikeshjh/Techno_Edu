import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Clock,
  Download,
  Flag,
  HelpCircle,
  Loader2,
  PlayCircle,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { createTest } from '../../lib/ragApi';
import type { BreakdownStat, TestResults } from '../../types/rag';
import { CitationViewer } from './CitationViewer';
import { QualityBadges } from './QualityBadges';

interface MockTestResultsProps {
  results: TestResults;
}

type ReviewFilter = 'all' | 'correct' | 'incorrect' | 'unanswered' | 'flagged';

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s}s`;
}

const BreakdownCard: React.FC<{ title: string; data: Record<string, BreakdownStat> }> = ({
  title,
  data,
}) => {
  const entries = Object.entries(data || {});
  if (entries.length === 0) return null;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-4 sm:p-5 space-y-3">
      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#7F8795]">
        {title}
      </h3>
      <div className="space-y-2.5">
        {entries.map(([label, stat]) => {
          const pct = stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0;
          return (
            <div key={label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize truncate max-w-[170px]">
                  {label.replace(/_/g, ' ')}
                </span>
                <span className="font-bold text-slate-600 dark:text-[#A7AFBD]">
                  {stat.correct}/{stat.total} ({pct}%)
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#1A1D23] overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    pct >= 70 ? 'bg-emerald-500' : pct >= 40 ? 'bg-amber-500' : 'bg-rose-500'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const MockTestResults: React.FC<MockTestResultsProps> = ({ results }) => {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [isCreatingRetry, setIsCreatingRetry] = useState(false);

  const accuracy =
    typeof results.accuracyPercent === 'number'
      ? results.accuracyPercent
      : results.totalQuestions > 0
      ? Number(((results.correctCount / results.totalQuestions) * 100).toFixed(1))
      : 0;

  const wrongQuestions = useMemo(
    () =>
      results.questionResults
        .filter((qr) => !qr.isCorrect)
        .map((qr) => qr.question),
    [results.questionResults]
  );

  const filteredResults = useMemo(() => {
    return results.questionResults.filter((qr) => {
      if (filter === 'correct') return qr.isCorrect;
      if (filter === 'incorrect') return qr.isAttempted && !qr.isCorrect;
      if (filter === 'unanswered') return !qr.isAttempted;
      if (filter === 'flagged') return Boolean(qr.flagged);
      return true;
    });
  }, [results.questionResults, filter]);

  const handleExportPdf = () => {
    window.print();
  };

  const handleRetryWrong = async () => {
    if (wrongQuestions.length === 0) return;
    setIsCreatingRetry(true);
    try {
      const retryTest = await createTest({
        courseId: results.courseId || wrongQuestions[0]?.metadata?.courseId || 'ugc-net',
        title: `Retry Wrong Questions — ${results.title || 'AI Mock Test'}`,
        questions: wrongQuestions,
        durationMinutes: Math.max(10, wrongQuestions.length * 2),
      });
      navigate(`/mock-test/${retryTest.id}`);
    } finally {
      setIsCreatingRetry(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Hero */}
      <div className="rounded-3xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Award className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                {results.title || 'Mock Test Results'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-[#A7AFBD] mt-0.5">
                Verified answer analysis with grounded study material citations
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 print:hidden">
            <button
              type="button"
              onClick={handleExportPdf}
              className="no-min-touch inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#15171C] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export PDF</span>
            </button>

            {wrongQuestions.length > 0 && (
              <button
                type="button"
                onClick={handleRetryWrong}
                disabled={isCreatingRetry}
                className="no-min-touch inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-red hover:bg-brand-darkred text-white text-xs font-bold shadow-xs disabled:opacity-50"
              >
                {isCreatingRetry ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Retry Wrong Questions ({wrongQuestions.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* Top Score Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]">
            <div className="text-[11px] font-bold uppercase text-slate-400">Overall Score</div>
            <div className="text-2xl font-extrabold text-brand-red mt-1">
              {results.score} / {results.totalQuestions}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]">
            <div className="text-[11px] font-bold uppercase text-slate-400">Accuracy</div>
            <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
              {accuracy}%
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]">
            <div className="text-[11px] font-bold uppercase text-slate-400">Correct / Wrong</div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-[#F8FAFC] mt-1">
              {results.correctCount} / {results.incorrectCount ?? results.totalQuestions - results.correctCount}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]">
            <div className="text-[11px] font-bold uppercase text-slate-400">Time Spent</div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-[#F8FAFC] mt-1">
              {formatDuration(results.timeSpent || 0)}
            </div>
          </div>
        </div>
      </div>

      {/* Dimension Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <BreakdownCard title="By Subject" data={results.bySubject} />
        <BreakdownCard title="By Question Type" data={results.byType} />
        <BreakdownCard title="By Difficulty" data={results.byDifficulty} />
      </div>

      {/* Per-Question Review */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">
            Question-by-Question Review
          </h2>

          <div className="flex flex-wrap gap-1.5 print:hidden">
            {(
              [
                { id: 'all', label: `All (${results.questionResults.length})` },
                { id: 'correct', label: `Correct (${results.correctCount})` },
                {
                  id: 'incorrect',
                  label: `Incorrect (${results.questionResults.filter((q) => q.isAttempted && !q.isCorrect).length})`,
                },
                {
                  id: 'unanswered',
                  label: `Skipped (${results.questionResults.filter((q) => !q.isAttempted).length})`,
                },
                {
                  id: 'flagged',
                  label: `Flagged (${results.questionResults.filter((q) => q.flagged).length})`,
                },
              ] as Array<{ id: ReviewFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`no-min-touch px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  filter === tab.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] text-slate-600 dark:text-[#A7AFBD]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {filteredResults.map((qr, idx) => {
            const q = qr.question;
            const userAnsText = Array.isArray(qr.userAnswer)
              ? qr.userAnswer.join(', ')
              : qr.userAnswer || 'Not attempted';
            const correctAnsText = Array.isArray(qr.correctAnswer)
              ? qr.correctAnswer.join(', ')
              : String(qr.correctAnswer);

            return (
              <article
                key={qr.questionId || idx}
                className="rounded-2xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white dark:bg-[#252932] text-xs font-bold">
                      Q{idx + 1}
                    </span>

                    {qr.isCorrect ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Correct</span>
                      </span>
                    ) : !qr.isAttempted ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-[#15171C] text-slate-600 dark:text-[#A7AFBD] text-xs font-bold">
                        <HelpCircle className="w-3.5 h-3.5" />
                        <span>Unanswered</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-bold">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Incorrect</span>
                      </span>
                    )}

                    {qr.flagged && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                        <Flag className="w-3 h-3" />
                        <span>Flagged</span>
                      </span>
                    )}

                    <QualityBadges
                      difficulty={q.difficulty}
                      bloomLevel={q.bloomLevel}
                      hallucinationRisk={q.hallucinationRisk ?? q.quality?.hallucinationRisk}
                      compact
                    />
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-[#7F8795]">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{qr.timeSpentSeconds || 0}s</span>
                  </span>
                </div>

                <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC] leading-relaxed">
                  {q.question}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div
                    className={`p-3 rounded-xl border ${
                      qr.isCorrect
                        ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/40 dark:bg-emerald-950/20'
                        : 'border-rose-200 bg-rose-50/40 dark:border-rose-900/40 dark:bg-rose-950/20'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase text-slate-400 mb-0.5">
                      Your Answer
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      {userAnsText}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                    <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400 mb-0.5">
                      Correct Answer
                    </div>
                    <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                      {correctAnsText}
                    </div>
                  </div>
                </div>

                {q.explanation && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-xs space-y-1">
                    <div className="font-bold text-slate-700 dark:text-slate-200">Explanation</div>
                    <p className="text-slate-600 dark:text-[#A7AFBD] leading-relaxed">
                      {q.explanation}
                    </p>
                  </div>
                )}

                {!qr.isCorrect && (
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <Link
                      to={`/roadmap/${encodeURIComponent(
                        results.courseId || q.metadata?.courseId || 'ugc-net'
                      )}?q=${encodeURIComponent(
                        q.metadata?.topicName || q.metadata?.subjectName || q.question.slice(0, 48)
                      )}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 text-xs font-bold hover:bg-blue-100/80 transition-colors"
                    >
                      <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Watch Video Lecture on This Concept</span>
                    </Link>
                  </div>
                )}

                <CitationViewer sourceChunks={q.sourceChunks || []} />
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};

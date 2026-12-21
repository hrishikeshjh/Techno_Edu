import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Plus, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Breadcrumb } from '../components/common/Breadcrumb';
import { MockTestResults } from '../components/rag/MockTestResults';
import { useRagStore } from '../store/ragStore';
import type { TestResults } from '../types/rag';

export const MockTestResultsPage: React.FC = () => {
  const { testId = '' } = useParams<{ testId: string }>();
  const { lastResults, loadResults } = useRagStore();
  const [results, setResults] = useState<TestResults | null>(
    lastResults && lastResults.testId === testId ? lastResults : null
  );
  const [loading, setLoading] = useState<boolean>(!results);
  const [error, setError] = useState<string | null>(null);
  const [proctorReport] = useState<{
    violations: number;
    maxViolations: number;
    autoSubmitted: boolean;
    log: { reason: string; at: string }[];
  } | null>(() => {
    try {
      const raw = sessionStorage.getItem(`technoedu_proctor_report_${testId}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (!testId) return;
    if (lastResults && lastResults.testId === testId) {
      setResults(lastResults);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const fetchResults = async () => {
      setLoading(true);
      setError(null);
      const data = await loadResults(testId);
      if (cancelled) return;
      if (!data) {
        setError('Results for this mock test were not found.');
      } else {
        setResults(data);
      }
      setLoading(false);
    };

    fetchResults();
    return () => {
      cancelled = true;
    };
  }, [testId, lastResults, loadResults]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#08090B] text-slate-900 dark:text-[#F8FAFC] pt-6 pb-20 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Breadcrumb
            items={[
              { label: 'Home', path: '/' },
              { label: 'Mock Test History', path: '/mock-test-history' },
              { label: 'Results & Review' },
            ]}
          />

          <div className="flex items-center gap-2">
            <Link
              to="/mock-test-history"
              className="no-min-touch inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>History</span>
            </Link>
            <Link
              to="/mock-test-generator"
              className="no-min-touch inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-red text-white text-xs font-bold hover:bg-brand-darkred"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New AI Test</span>
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="rounded-3xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-8 space-y-4 animate-pulse">
            <div className="h-8 bg-slate-200 dark:bg-[#252932] rounded w-1/3" />
            <div className="grid grid-cols-4 gap-4">
              <div className="h-20 bg-slate-100 dark:bg-[#15171C] rounded-2xl" />
              <div className="h-20 bg-slate-100 dark:bg-[#15171C] rounded-2xl" />
              <div className="h-20 bg-slate-100 dark:bg-[#15171C] rounded-2xl" />
              <div className="h-20 bg-slate-100 dark:bg-[#15171C] rounded-2xl" />
            </div>
          </div>
        ) : error || !results ? (
          <div className="rounded-3xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-8 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <h2 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
              Results Unavailable
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#A7AFBD]">{error}</p>
            <Link
              to={`/mock-test/${testId}`}
              className="inline-flex px-4 py-2 rounded-xl bg-brand-red text-white text-xs font-bold"
            >
              Take This Test
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {proctorReport && (
              <div
                className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 text-xs ${
                  proctorReport.autoSubmitted
                    ? 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/30 dark:border-rose-900/50 dark:text-rose-200'
                    : proctorReport.violations > 0
                      ? 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/30 dark:border-amber-900/50 dark:text-amber-200'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-900/50 dark:text-emerald-200'
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  {proctorReport.violations > 0 ? (
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {proctorReport.autoSubmitted
                      ? `Auto-submitted due to ${proctorReport.violations}/${proctorReport.maxViolations} proctoring violations`
                      : proctorReport.violations > 0
                        ? `Proctoring summary: ${proctorReport.violations}/${proctorReport.maxViolations} warnings recorded`
                        : 'Clean proctored attempt (0 violations)'}
                  </span>
                </div>
                {proctorReport.log.length > 0 && (
                  <span className="text-[11px] opacity-80">
                    Last: {proctorReport.log[proctorReport.log.length - 1].reason}
                  </span>
                )}
              </div>
            )}
            <MockTestResults results={results} />
          </div>
        )}
      </div>
    </div>
  );
};

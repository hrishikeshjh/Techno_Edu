import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Calendar,
  Eye,
  FileText,
  Play,
  Plus,
  Search,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useRagStore } from '../../store/ragStore';
import { useAuth } from '../../context/AuthContext';
import { isAdminRole, isExamAllowedForUser } from '../../lib/personalization/enrollmentScope';

export const MockTestHistory: React.FC = () => {
  const { isAuthenticated, user, enrollments, activeCourseId } = useAuth();
  const { testHistory, isLoadingHistory, loadHistory, removeTestFromHistory } = useRagStore();

  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [scoreFilter, setScoreFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const scopedHistory = useMemo(() => {
    if (!isAuthenticated || isAdminRole(user)) return testHistory;
    return testHistory.filter((t) =>
      isExamAllowedForUser(t.courseId, { isAuthenticated, user, enrollments, activeCourseId })
    );
  }, [testHistory, isAuthenticated, user, enrollments, activeCourseId]);

  const courseOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of scopedHistory) {
      map.set(t.courseId, t.courseName || t.courseId);
    }
    return Array.from(map.entries());
  }, [scopedHistory]);

  const filteredTests = useMemo(() => {
    const now = Date.now();
    return scopedHistory.filter((t) => {
      if (courseFilter !== 'all' && t.courseId !== courseFilter) return false;
      if (
        searchQuery.trim() &&
        !t.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
      ) {
        return false;
      }

      if (scoreFilter === 'high' && (t.latestAccuracy === null || t.latestAccuracy < 80)) {
        return false;
      }
      if (
        scoreFilter === 'mid' &&
        (t.latestAccuracy === null || t.latestAccuracy < 50 || t.latestAccuracy >= 80)
      ) {
        return false;
      }
      if (scoreFilter === 'low' && (t.latestAccuracy === null || t.latestAccuracy >= 50)) {
        return false;
      }
      if (scoreFilter === 'pending' && t.attemptCount > 0) {
        return false;
      }

      if (dateFilter !== 'all') {
        const createdMs = new Date(t.createdAt).getTime();
        const days = dateFilter === '7d' ? 7 : 30;
        if (now - createdMs > days * 24 * 60 * 60 * 1000) return false;
      }

      return true;
    });
  }, [scopedHistory, courseFilter, scoreFilter, dateFilter, searchQuery]);

  const stats = useMemo(() => {
    const attempted = scopedHistory.filter((t) => t.latestAccuracy !== null);
    const avgScore =
      attempted.length > 0
        ? Number(
            (
              attempted.reduce((acc, t) => acc + (t.latestAccuracy || 0), 0) / attempted.length
            ).toFixed(1)
          )
        : null;

    let trend: number | null = null;
    if (attempted.length >= 2) {
      const latest = attempted[0].latestAccuracy || 0;
      const earlier = attempted[attempted.length - 1].latestAccuracy || 0;
      trend = Number((latest - earlier).toFixed(1));
    }

    return {
      totalTests: scopedHistory.length,
      completedCount: attempted.length,
      avgScore,
      trend,
    };
  }, [scopedHistory]);

  const handleDelete = async (testId: string) => {
    setDeletingId(testId);
    try {
      await removeTestFromHistory(testId);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Quick Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-5 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Generated Tests
            </div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-[#F8FAFC] mt-1">
              {stats.totalTests}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {stats.completedCount} completed
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/40 text-brand-red flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-5 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Average Accuracy
            </div>
            <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
              {stats.avgScore !== null ? `${stats.avgScore}%` : '—'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Across completed AI mocks
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <BarChart3 className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-5 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Improvement Trend
            </div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-[#F8FAFC] mt-1">
              {stats.trend !== null ? `${stats.trend >= 0 ? '+' : ''}${stats.trend}%` : '—'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Latest vs first attempt
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tests..."
            aria-label="Search mock test history"
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#0E1015] text-xs text-slate-900 dark:text-[#F8FAFC]"
          />
        </div>

        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          aria-label="Filter by course"
          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#0E1015] text-xs text-slate-900 dark:text-[#F8FAFC]"
        >
          <option value="all">All Courses</option>
          {courseOptions.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>

        <select
          value={scoreFilter}
          onChange={(e) => setScoreFilter(e.target.value)}
          aria-label="Filter by score range"
          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#0E1015] text-xs text-slate-900 dark:text-[#F8FAFC]"
        >
          <option value="all">All Scores</option>
          <option value="high">80% and above</option>
          <option value="mid">50% – 79%</option>
          <option value="low">Below 50%</option>
          <option value="pending">Not Attempted Yet</option>
        </select>

        <select
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          aria-label="Filter by date"
          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#252932] bg-slate-50 dark:bg-[#0E1015] text-xs text-slate-900 dark:text-[#F8FAFC]"
        >
          <option value="all">All Time</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
        </select>
      </div>

      {/* History List */}
      {isLoadingHistory ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932]"
            />
          ))}
        </div>
      ) : filteredTests.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-[#252932] bg-white dark:bg-[#111318] p-10 text-center space-y-3">
          <FileText className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
            No AI Mock Tests Found
          </h3>
          <p className="text-xs text-slate-500 dark:text-[#A7AFBD] max-w-sm mx-auto">
            Generate a personalized mock test grounded in your course study materials to start tracking performance.
          </p>
          <Link
            to="/mock-test-generator"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-red text-white text-xs font-bold hover:bg-brand-darkred"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Generate Mock Test</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTests.map((test) => (
            <div
              key={test.id}
              className="rounded-2xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-brand-red/30 transition-colors"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-brand-red dark:text-red-400 text-[10px] font-bold uppercase">
                    {test.courseName || test.courseId}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#15171C] text-slate-600 dark:text-[#A7AFBD] text-[10px] font-semibold capitalize">
                    {test.difficulty}
                  </span>
                  {test.latestAccuracy !== null && (
                    <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                      Score: {test.latestScore}/{test.totalQuestions} ({test.latestAccuracy}%)
                    </span>
                  )}
                </div>

                <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                  {test.title}
                </h3>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-[#7F8795]">
                  <span>{test.totalQuestions} Questions</span>
                  <span>•</span>
                  <span>{test.durationMinutes} Mins</span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {new Date(test.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {test.attemptCount > 0 && (
                  <Link
                    to={`/mock-test/results/${test.id}`}
                    className="no-min-touch inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#252932] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1D23]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Review</span>
                  </Link>
                )}

                <Link
                  to={`/mock-test/${test.id}`}
                  className="no-min-touch inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-red hover:bg-brand-darkred text-white text-xs font-bold"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{test.attemptCount > 0 ? 'Retry' : 'Start Test'}</span>
                </Link>

                <button
                  type="button"
                  onClick={() => handleDelete(test.id)}
                  disabled={deletingId === test.id}
                  aria-label={`Delete ${test.title}`}
                  className="no-min-touch p-2 rounded-xl border border-slate-200 dark:border-[#252932] text-slate-400 hover:text-rose-600 hover:border-rose-300 disabled:opacity-40"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

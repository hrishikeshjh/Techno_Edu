import React from 'react';
import {
  Users,
  BookOpen,
  FileText,
  Newspaper,
  Target,
  PlayCircle,
  Database,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import type { AdminOverview } from '../../lib/adminApi';
import { UserAvatar } from '../common/UserAvatar';

interface Props {
  data: AdminOverview;
  onNavigate: (tab: 'students' | 'courses' | 'resources' | 'blogs' | 'progress', studentId?: string) => void;
}

export const AdminOverviewTab: React.FC<Props> = ({ data, onNavigate }) => {
  const { stats, blogs, courseBreakdown, recentUsers, recentMocks } = data;
  const maxEnrolled = Math.max(1, ...courseBreakdown.map((c) => c.enrolled_count));

  const kpis = [
    {
      label: 'Total Students',
      value: stats.totalUsers,
      sub: `${stats.verifiedUsers} verified • ${stats.adminCount} admin`,
      icon: Users,
      accent: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40',
      tab: 'students' as const,
    },
    {
      label: 'Active Courses',
      value: `${stats.activeCourses}/${stats.totalCourses}`,
      sub: `${stats.totalSubjects} subjects • ${stats.totalTopics} topics`,
      icon: BookOpen,
      accent: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40',
      tab: 'courses' as const,
    },
    {
      label: 'Learning Resources',
      value: stats.totalResources,
      sub: `${stats.completedResources} completions recorded`,
      icon: FileText,
      accent: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40',
      tab: 'resources' as const,
    },
    {
      label: 'Blog Articles',
      value: blogs.total,
      sub: `${blogs.approved} live • ${blogs.inReview + blogs.queued} pending`,
      icon: Newspaper,
      accent: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40',
      tab: 'blogs' as const,
    },
    {
      label: 'Mock Attempts',
      value: stats.totalMockAttempts,
      sub: stats.avgMockAccuracy !== null ? `Avg accuracy ${stats.avgMockAccuracy}%` : 'No attempts yet',
      icon: Target,
      accent: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40',
      tab: 'progress' as const,
    },
    {
      label: 'Lecture Videos',
      value: stats.videosTotal,
      sub: `${stats.videosCompleted} completions • ${stats.ragChunks} RAG chunks`,
      icon: PlayCircle,
      accent: 'text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40',
      tab: 'progress' as const,
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.tab)}
              className="text-left bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] hover:border-slate-300 dark:hover:border-slate-600 rounded-2xl p-5 transition-all shadow-xs group"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-[#A7AFBD]">{item.label}</p>
                  <p className="text-2xl font-extrabold text-slate-900 dark:text-[#F8FAFC] mt-1">
                    {item.value}
                  </p>
                  <p className="text-[11px] text-slate-400 dark:text-[#737B89] mt-1">{item.sub}</p>
                </div>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.accent}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-[#1E222B] flex items-center justify-between text-[11px] font-semibold text-slate-500 group-hover:text-brand-red transition-colors">
                <span>Open section</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
          );
        })}
      </div>

      {/* System strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-xl px-4 py-3 flex items-center gap-3">
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Active Sessions</div>
            <div className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{stats.activeSessions}</div>
          </div>
        </div>
        <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-xl px-4 py-3 flex items-center gap-3">
          <CheckCircle2 className="w-4 h-4 text-blue-500 shrink-0" />
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Enrollments</div>
            <div className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{stats.totalEnrollments}</div>
          </div>
        </div>
        <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-xl px-4 py-3 flex items-center gap-3">
          <Database className="w-4 h-4 text-amber-500 shrink-0" />
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">RAG Vectors</div>
            <div className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{stats.ragChunks}</div>
          </div>
        </div>
        <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-xl px-4 py-3 flex items-center gap-3">
          <Newspaper className="w-4 h-4 text-rose-500 shrink-0" />
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Featured Blogs</div>
            <div className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{blogs.featured}</div>
          </div>
        </div>
      </div>

      {/* 2-col breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Course Breakdown */}
        <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">Course Enrollment Breakdown</h3>
            <button
              type="button"
              onClick={() => onNavigate('courses')}
              className="text-xs font-semibold text-brand-red hover:underline"
            >
              Manage courses
            </button>
          </div>
          <div className="space-y-3">
            {courseBreakdown.map((c) => {
              const pct = Math.round((c.enrolled_count / maxEnrolled) * 100);
              return (
                <div key={c.id}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-slate-800 dark:text-[#F8FAFC] truncate">{c.name}</span>
                      {!c.is_active && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#1E222B] text-slate-500">
                          Inactive
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-[#A7AFBD] shrink-0">
                      {c.enrolled_count} student{c.enrolled_count === 1 ? '' : 's'} • {c.resource_count} res
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-[#1E222B] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-brand-red to-rose-400 transition-all"
                      style={{ width: `${c.enrolled_count > 0 ? Math.max(pct, 6) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {courseBreakdown.length === 0 && (
              <p className="text-xs text-slate-400">No courses created yet.</p>
            )}
          </div>
        </div>

        {/* Recent Signups */}
        <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">Recent Signups</h3>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="text-xs font-semibold text-brand-red hover:underline"
            >
              View all
            </button>
          </div>
          <div className="space-y-2.5">
            {recentUsers.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => onNavigate('students', u.id)}
                className="w-full text-left flex items-center justify-between gap-3 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-[#15171C] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    fullName={u.fullName}
                    avatarUrl={u.avatarUrl}
                    className="w-9 h-9 rounded-xl shrink-0"
                    textClassName="text-xs"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC] truncate flex items-center gap-1.5">
                      <span>{u.fullName}</span>
                      {u.role === 'admin' && (
                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-brand-red">
                          Admin
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#737B89] truncate">{u.email}</div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                    {u.activeCourseName || (u.onboardingCompleted ? 'Enrolled' : 'Pending onboarding')}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </div>
                </div>
              </button>
            ))}
            {recentUsers.length === 0 && (
              <p className="text-xs text-slate-400">No students have signed up yet.</p>
            )}
          </div>
        </div>
      </div>

      {/* Recent Mock Attempts */}
      <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">Recent Mock Test Attempts</h3>
          <button
            type="button"
            onClick={() => onNavigate('progress')}
            className="text-xs font-semibold text-brand-red hover:underline"
          >
            Full analytics
          </button>
        </div>
        {recentMocks.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">No mock attempts recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-[#252932]">
                  <th className="py-2 pr-3 font-bold">Student</th>
                  <th className="py-2 pr-3 font-bold">Mock Test</th>
                  <th className="py-2 pr-3 font-bold">Course</th>
                  <th className="py-2 pr-3 font-bold">Score</th>
                  <th className="py-2 pr-3 font-bold">Accuracy</th>
                  <th className="py-2 font-bold text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E222B]">
                {recentMocks.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-[#F8FAFC]">{m.user_name}</td>
                    <td className="py-2.5 pr-3 text-slate-600 dark:text-[#A7AFBD]">{m.mock_title}</td>
                    <td className="py-2.5 pr-3 text-slate-500">{m.course_name || m.course_id}</td>
                    <td className="py-2.5 pr-3 font-semibold">{m.score}/{m.total_marks}</td>
                    <td className="py-2.5 pr-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        m.accuracy_percent >= 70
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400'
                      }`}>
                        {Math.round(m.accuracy_percent)}%
                      </span>
                    </td>
                    <td className="py-2.5 text-right text-slate-400">{new Date(m.attempted_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

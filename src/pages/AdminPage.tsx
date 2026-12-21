import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  BookOpen,
  FileText,
  Newspaper,
  BarChart3,
  ShieldAlert,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { adminApi, type AdminCourse, type AdminOverview } from '../lib/adminApi';
import { AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import { AdminStudentsTab } from '../components/admin/AdminStudentsTab';
import { AdminCoursesTab } from '../components/admin/AdminCoursesTab';
import { AdminResourcesTab } from '../components/admin/AdminResourcesTab';
import { AdminBlogsTab } from '../components/admin/AdminBlogsTab';
import { AdminProgressTab } from '../components/admin/AdminProgressTab';

type AdminTab = 'overview' | 'students' | 'courses' | 'resources' | 'blogs' | 'progress';

const TABS: { id: AdminTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'courses', label: 'Courses', icon: BookOpen },
  { id: 'resources', label: 'Resources', icon: FileText },
  { id: 'blogs', label: 'Blogs', icon: Newspaper },
  { id: 'progress', label: 'Progress', icon: BarChart3 },
];

export const AdminPage: React.FC = () => {
  const { user, isLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [courses, setCourses] = useState<AdminCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [focusStudentId, setFocusStudentId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const notify = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const loadCore = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    setLoading(true);
    try {
      const [ov, cs] = await Promise.all([adminApi.getOverview(), adminApi.listCourses()]);
      setOverview(ov);
      setCourses(cs.courses);
    } catch (err: any) {
      notify(err.message || 'Failed to load admin data', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, notify]);

  useEffect(() => {
    loadCore();
  }, [loadCore]);

  const handleNavigate = (tab: Exclude<AdminTab, 'overview'>, studentId?: string) => {
    if (studentId) setFocusStudentId(studentId);
    else setFocusStudentId(null);
    setActiveTab(tab);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#08090B]">
        <Loader2 className="w-6 h-6 animate-spin text-brand-red" />
      </div>
    );
  }

  if (!user || user.role !== 'admin') {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4 bg-slate-50 dark:bg-[#08090B]">
        <div className="max-w-md w-full bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-8 text-center shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/40 text-brand-red flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">Admin Access Required</h1>
          <p className="text-xs text-slate-500 dark:text-[#A7AFBD] leading-relaxed">
            This console is restricted to TechnoEdu administrators. If you own this site, set your email in the{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#1E222B] text-[11px]">ADMIN_EMAILS</code>{' '}
            environment variable and refresh.
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-brand-red text-white text-xs font-bold hover:bg-brand-darkred"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#08090B] text-slate-900 dark:text-[#F8FAFC] pt-6 pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-brand-red">TechnoEdu Console</div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">Admin Panel</h1>
            <p className="text-xs text-slate-500 dark:text-[#A7AFBD] mt-0.5">
              Manage students, progress, courses, syllabus resources, and Knowledge Hub blogs.
            </p>
          </div>
          <button
            type="button"
            onClick={loadCore}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] hover:bg-slate-50 dark:hover:bg-[#15171C] text-xs font-semibold shadow-xs disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Layout */}
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* Sidebar / Mobile Tabs */}
          <aside className="w-full lg:w-56 shrink-0">
            <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0 bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-2 shadow-xs">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      if (tab.id !== 'students') setFocusStudentId(null);
                      setActiveTab(tab.id);
                    }}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-red-50 dark:bg-red-950/40 text-brand-red dark:text-red-400'
                        : 'text-slate-600 dark:text-[#A7AFBD] hover:bg-slate-50 dark:hover:bg-[#15171C] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Main Content */}
          <section className="flex-1 min-w-0 w-full">
            {activeTab === 'overview' && (
              loading || !overview ? (
                <div className="py-16 flex items-center justify-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading overview...
                </div>
              ) : (
                <AdminOverviewTab data={overview} onNavigate={handleNavigate} />
              )
            )}

            {activeTab === 'students' && (
              <AdminStudentsTab
                courses={courses}
                currentAdminId={user.id}
                initialStudentId={focusStudentId}
                onNotify={notify}
                onStatsDirty={loadCore}
              />
            )}

            {activeTab === 'courses' && (
              <AdminCoursesTab
                courses={courses}
                onCoursesChanged={loadCore}
                onNotify={notify}
              />
            )}

            {activeTab === 'resources' && (
              <AdminResourcesTab
                courses={courses}
                onNotify={notify}
                onStatsDirty={loadCore}
              />
            )}

            {activeTab === 'blogs' && (
              <AdminBlogsTab
                onNotify={notify}
                onStatsDirty={loadCore}
              />
            )}

            {activeTab === 'progress' && (
              <AdminProgressTab
                courses={courses}
                onInspectStudent={(studentId) => {
                  setFocusStudentId(studentId);
                  setActiveTab('students');
                }}
                onNotify={notify}
              />
            )}
          </section>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 lg:bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-2xl shadow-xl border text-xs font-semibold ${
            toast.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-200 border-rose-200 dark:border-rose-800'
              : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-800 dark:border-slate-200'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};

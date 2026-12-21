import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  Loader2,
  Shield,
  ShieldCheck,
  X,
  Trash2,
  LogOut,
  Plus,
  Save,
  BookOpen,
  Target,
  PlayCircle,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  adminApi,
  type AdminCourse,
  type AdminUserDetail,
  type AdminUserSummary,
} from '../../lib/adminApi';
import { UserAvatar } from '../common/UserAvatar';

interface Props {
  courses: AdminCourse[];
  currentAdminId: string;
  initialStudentId?: string | null;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  onStatsDirty: () => void;
}

export const AdminStudentsTab: React.FC<Props> = ({
  courses,
  currentAdminId,
  initialStudentId,
  onNotify,
  onStatsDirty,
}) => {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [courseFilter, setCourseFilter] = useState('');
  const [verifiedFilter, setVerifiedFilter] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(initialStudentId || null);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [enrollCourseId, setEnrollCourseId] = useState('');
  const [enrollPrimary, setEnrollPrimary] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    role: 'student',
    isVerified: true,
    educationLevel: '',
    currentClassOrSemester: '',
    institution: '',
    country: 'India',
    preferredLanguage: 'English',
  });

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listUsers({
        q: q.trim() || undefined,
        role: roleFilter || undefined,
        courseId: courseFilter || undefined,
        verified: verifiedFilter || undefined,
      });
      setUsers(res.users);
    } catch (err: any) {
      onNotify(err.message || 'Failed to load students', 'error');
    } finally {
      setLoading(false);
    }
  }, [q, roleFilter, courseFilter, verifiedFilter, onNotify]);

  useEffect(() => {
    const t = setTimeout(loadUsers, 200);
    return () => clearTimeout(t);
  }, [loadUsers]);

  const loadDetail = useCallback(
    async (id: string) => {
      setDetailLoading(true);
      try {
        const res = await adminApi.getUserDetail(id);
        setDetail(res);
        setForm({
          fullName: res.user.fullName,
          role: res.user.role,
          isVerified: res.user.isVerified,
          educationLevel: res.user.educationLevel || '',
          currentClassOrSemester: res.user.currentClassOrSemester || '',
          institution: res.user.institution || '',
          country: res.user.country || 'India',
          preferredLanguage: res.user.preferredLanguage || 'English',
        });
      } catch (err: any) {
        onNotify(err.message || 'Failed to load student details', 'error');
        setSelectedId(null);
      } finally {
        setDetailLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId, loadDetail]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, []);

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    setSaving(true);
    try {
      await adminApi.updateUser(selectedId, form);
      onNotify('Student profile updated.');
      await Promise.all([loadDetail(selectedId), loadUsers()]);
      onStatsDirty();
    } catch (err: any) {
      onNotify(err.message || 'Failed to update student', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEnroll = async () => {
    if (!selectedId || !enrollCourseId) return;
    setSaving(true);
    try {
      await adminApi.enrollUser(selectedId, enrollCourseId, enrollPrimary);
      onNotify('Enrollment updated.');
      setEnrollCourseId('');
      setEnrollPrimary(false);
      await Promise.all([loadDetail(selectedId), loadUsers()]);
      onStatsDirty();
    } catch (err: any) {
      onNotify(err.message || 'Failed to enroll student', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUnenroll = async (courseId: string) => {
    if (!selectedId) return;
    try {
      await adminApi.unenrollUser(selectedId, courseId);
      onNotify('Student removed from course.');
      await Promise.all([loadDetail(selectedId), loadUsers()]);
      onStatsDirty();
    } catch (err: any) {
      onNotify(err.message || 'Failed to remove enrollment', 'error');
    }
  };

  const handleRevokeSessions = async () => {
    if (!selectedId) return;
    try {
      await adminApi.revokeUserSessions(selectedId);
      onNotify('All active sessions revoked.');
      await Promise.all([loadDetail(selectedId), loadUsers()]);
      onStatsDirty();
    } catch (err: any) {
      onNotify(err.message || 'Failed to revoke sessions', 'error');
    }
  };

  const handleDeleteUser = async () => {
    if (!selectedId || !detail) return;
    if (!window.confirm(`Permanently delete ${detail.user.fullName} (${detail.user.email}) and all their progress?`)) {
      return;
    }
    try {
      await adminApi.deleteUser(selectedId);
      onNotify('Student account deleted.');
      setSelectedId(null);
      await loadUsers();
      onStatsDirty();
    } catch (err: any) {
      onNotify(err.message || 'Failed to delete student', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name, email, or institution..."
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-xs focus:outline-none focus:ring-2 focus:ring-brand-red/30"
          />
        </div>
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-xs"
        >
          <option value="">All Courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-xs"
        >
          <option value="">All Roles</option>
          <option value="student">Students</option>
          <option value="admin">Admins</option>
        </select>
        <select
          value={verifiedFilter}
          onChange={(e) => setVerifiedFilter(e.target.value)}
          className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-xs"
        >
          <option value="">All Statuses</option>
          <option value="true">Verified</option>
          <option value="false">Unverified</option>
        </select>
      </div>

      {/* Students Table */}
      <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl overflow-hidden">
        {loading ? (
          <div className="py-12 flex items-center justify-center text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading students...
          </div>
        ) : users.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">No students match your filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-[#15171C] border-b border-slate-200 dark:border-[#252932]">
                <tr className="text-left text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-bold">Student</th>
                  <th className="py-3 px-3 font-bold">Role / Status</th>
                  <th className="py-3 px-3 font-bold">Course</th>
                  <th className="py-3 px-3 font-bold">Progress</th>
                  <th className="py-3 px-3 font-bold">Mocks</th>
                  <th className="py-3 px-3 font-bold">Joined</th>
                  <th className="py-3 px-4 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E222B]">
                {users.map((u) => (
                  <tr
                    key={u.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-[#15171C]/60 transition-colors cursor-pointer"
                    onClick={() => setSelectedId(u.id)}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          fullName={u.fullName}
                          avatarUrl={u.avatarUrl}
                          className="w-8 h-8 rounded-lg shrink-0"
                          textClassName="text-[11px]"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-[#F8FAFC] truncate">{u.fullName}</div>
                          <div className="text-[11px] text-slate-500 dark:text-[#737B89] truncate">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          u.role === 'admin'
                            ? 'bg-red-50 dark:bg-red-950/40 text-brand-red'
                            : 'bg-slate-100 dark:bg-[#1E222B] text-slate-600 dark:text-slate-300'
                        }`}>
                          {u.role}
                        </span>
                        {u.isVerified ? (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400">
                            <ShieldCheck className="w-3 h-3" /> Verified
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400">
                            Unverified
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-800 dark:text-[#F8FAFC]">
                        {u.activeCourseName || '—'}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {u.enrollmentsCount} enrollment{u.enrollmentsCount === 1 ? '' : 's'}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-slate-700 dark:text-slate-300 font-medium">
                        {u.resourcesCompleted} res • {u.videosCompleted} vid
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Tasks: {u.tasksCompleted}/{u.tasksTotal}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-800 dark:text-[#F8FAFC]">{u.mockAttempts}</div>
                      <div className="text-[10px] text-slate-400">
                        {u.avgAccuracy !== null ? `${u.avgAccuracy}% avg` : '—'}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-500">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedId(u.id);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#252932] hover:border-brand-red hover:text-brand-red text-[11px] font-semibold transition-colors"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Student Detail & Progress Drawer */}
      {selectedId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs" onClick={() => setSelectedId(null)}>
          <div
            className="w-full max-w-2xl h-full bg-white dark:bg-[#0E1015] border-l border-slate-200 dark:border-[#252932] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 px-6 py-4 bg-white/95 dark:bg-[#0E1015]/95 backdrop-blur border-b border-slate-200 dark:border-[#252932] flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">Student Profile &amp; Progress</h3>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1A1D23] text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <div className="py-16 flex items-center justify-center text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading student details...
              </div>
            ) : (
              <div className="p-6 space-y-6">
                {/* Identity header */}
                <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-[#111318] border border-slate-200 dark:border-[#252932]">
                  <div className="flex items-center gap-3.5">
                    <UserAvatar
                      fullName={detail.user.fullName}
                      avatarUrl={detail.user.avatarUrl}
                      className="w-14 h-14 rounded-2xl"
                      textClassName="text-lg"
                    />
                    <div>
                      <div className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">{detail.user.fullName}</div>
                      <div className="text-xs text-slate-500">{detail.user.email}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {detail.user.activeSessions} active session{detail.user.activeSessions === 1 ? '' : 's'} • Joined {new Date(detail.user.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRevokeSessions}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#252932] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#1A1D23]"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sign Out All
                    </button>
                    {detail.user.id !== currentAdminId && (
                      <button
                        type="button"
                        onClick={handleDeleteUser}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900/40 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress summary pills */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932]">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-400">
                      <BookOpen className="w-3 h-3" /> Resources
                    </div>
                    <div className="text-lg font-extrabold mt-1">
                      {detail.resourceProgress.filter((r) => r.status === 'completed').length}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932]">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-400">
                      <Target className="w-3 h-3" /> Mocks
                    </div>
                    <div className="text-lg font-extrabold mt-1">
                      {detail.mockAttempts.length + detail.aiMockResults.length}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932]">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-400">
                      <PlayCircle className="w-3 h-3" /> Videos
                    </div>
                    <div className="text-lg font-extrabold mt-1">
                      {detail.videoProgress.filter((v) => v.completed).length}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932]">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-400">
                      <CheckCircle2 className="w-3 h-3" /> Tasks
                    </div>
                    <div className="text-lg font-extrabold mt-1">
                      {detail.plannerTasks.filter((t) => t.is_completed).length}/{detail.plannerTasks.length}
                    </div>
                  </div>
                </div>

                {/* Edit Student Form */}
                <form onSubmit={handleSaveUser} className="p-4 rounded-2xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                    <Shield className="w-4 h-4 text-brand-red" /> Account Details &amp; Access
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 font-medium">Full Name</span>
                      <input
                        type="text"
                        value={form.fullName}
                        onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 font-medium">Role</span>
                      <select
                        value={form.role}
                        disabled={detail.user.id === currentAdminId}
                        onChange={(e) => setForm({ ...form, role: e.target.value })}
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] disabled:opacity-60"
                      >
                        <option value="student">Student</option>
                        <option value="admin">Admin</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 font-medium">Education Level</span>
                      <input
                        type="text"
                        value={form.educationLevel}
                        onChange={(e) => setForm({ ...form, educationLevel: e.target.value })}
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 font-medium">Class / Semester</span>
                      <input
                        type="text"
                        value={form.currentClassOrSemester}
                        onChange={(e) => setForm({ ...form, currentClassOrSemester: e.target.value })}
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 font-medium">Institution</span>
                      <input
                        type="text"
                        value={form.institution}
                        onChange={(e) => setForm({ ...form, institution: e.target.value })}
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 font-medium">Language</span>
                      <input
                        type="text"
                        value={form.preferredLanguage}
                        onChange={(e) => setForm({ ...form, preferredLanguage: e.target.value })}
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={form.isVerified}
                        onChange={(e) => setForm({ ...form, isVerified: e.target.checked })}
                        className="rounded border-slate-300"
                      />
                      Email verified
                    </label>
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-red text-white text-xs font-bold hover:bg-brand-darkred disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" /> Save Changes
                    </button>
                  </div>
                </form>

                {/* Enrollments */}
                <div className="p-4 rounded-2xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] space-y-3">
                  <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">Course Enrollments</div>
                  <div className="space-y-2">
                    {detail.enrollments.map((e) => (
                      <div key={e.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-[#15171C] text-xs">
                        <div>
                          <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">{e.courseName}</span>
                          <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-[#252932] text-slate-600 dark:text-slate-300">
                            {e.isPrimary ? 'Primary' : 'Secondary'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleUnenroll(e.courseId)}
                          className="text-rose-500 hover:underline text-[11px] font-semibold"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    {detail.enrollments.length === 0 && (
                      <p className="text-xs text-slate-400">Not enrolled in any courses yet.</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-[#1E222B]">
                    <select
                      value={enrollCourseId}
                      onChange={(e) => setEnrollCourseId(e.target.value)}
                      className="flex-1 min-w-[160px] h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-xs"
                    >
                      <option value="">Enroll in a course...</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={enrollPrimary}
                        onChange={(e) => setEnrollPrimary(e.target.checked)}
                      />
                      Set primary
                    </label>
                    <button
                      type="button"
                      disabled={!enrollCourseId || saving}
                      onClick={handleEnroll}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" /> Enroll
                    </button>
                  </div>
                </div>

                {/* Mock Attempts */}
                <div className="p-4 rounded-2xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] space-y-3">
                  <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">Mock Test History</div>
                  {detail.mockAttempts.length === 0 && detail.aiMockResults.length === 0 ? (
                    <p className="text-xs text-slate-400">No mock tests attempted yet.</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {detail.aiMockResults.map((r) => (
                        <div key={r.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-[#15171C]">
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-[#F8FAFC]">
                              {r.test_title || 'AI Mock Test'} <span className="text-[10px] text-brand-red font-bold ml-1">AI</span>
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {r.course_name || r.course_id} • {new Date(r.submitted_at).toLocaleDateString()}
                            </div>
                          </div>
                          <div className="text-right font-bold">
                            {r.correct_count}/{r.total_questions} ({Math.round(r.score)}%)
                          </div>
                        </div>
                      ))}
                      {detail.mockAttempts.map((m) => (
                        <div key={m.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-[#15171C]">
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-[#F8FAFC]">{m.mock_title}</div>
                            <div className="text-[10px] text-slate-400">
                              {m.course_name || m.course_id} • {new Date(m.attempted_at).toLocaleDateString()}
                            </div>
                          </div>
                          <div className="text-right font-bold">
                            {m.score}/{m.total_marks} ({Math.round(m.accuracy_percent)}%)
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Resource & Video Progress */}
                <div className="p-4 rounded-2xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] space-y-3">
                  <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">Recent Study &amp; Video Progress</div>
                  {detail.resourceProgress.length === 0 && detail.videoProgress.length === 0 ? (
                    <p className="text-xs text-slate-400">No study or video activity recorded yet.</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {detail.resourceProgress.slice(0, 10).map((rp) => (
                        <div key={rp.id} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#15171C]">
                          <div className="min-w-0 pr-3">
                            <div className="font-semibold truncate">{rp.resource_title || rp.resource_id}</div>
                            <div className="text-[10px] text-slate-400">{rp.course_name} • {rp.resource_type}</div>
                          </div>
                          <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            rp.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                              : 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400'
                          }`}>
                            {rp.status} ({rp.progress}%)
                          </span>
                        </div>
                      ))}
                      {detail.videoProgress.slice(0, 10).map((vp) => (
                        <div key={vp.id} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#15171C]">
                          <div className="min-w-0 pr-3 flex items-center gap-2">
                            <PlayCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="font-semibold truncate">{vp.video_title || vp.video_id}</div>
                              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                                <Clock className="w-2.5 h-2.5" /> {Math.round((vp.watch_time_seconds || 0) / 60)}m watched
                              </div>
                            </div>
                          </div>
                          <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            vp.completed
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                              : 'bg-slate-200 text-slate-600 dark:bg-[#252932] dark:text-slate-300'
                          }`}>
                            {vp.completed ? 'Completed' : 'In progress'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

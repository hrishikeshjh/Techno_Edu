import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Pencil, Trash2, ExternalLink, Loader2, X } from 'lucide-react';
import { adminApi, type AdminCourse, type AdminResource } from '../../lib/adminApi';

interface Props {
  courses: AdminCourse[];
  onNotify: (message: string, type?: 'success' | 'error') => void;
  onStatsDirty: () => void;
}

const TYPES: AdminResource['resource_type'][] = ['pdf', 'notes', 'pyq', 'mock', 'roadmap', 'video', 'article'];

export const AdminResourcesTab: React.FC<Props> = ({ courses, onNotify, onStatsDirty }) => {
  const [resources, setResources] = useState<AdminResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [courseFilter, setCourseFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [form, setForm] = useState<null | {
    id?: string;
    courseId: string;
    title: string;
    description: string;
    resourceType: AdminResource['resource_type'];
    content: string;
    fileUrl: string;
    videoUrl: string;
    difficulty: string;
    visibility: 'course_only' | 'all_courses';
  }>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listResources({
        q: q.trim() || undefined,
        courseId: courseFilter || undefined,
        type: typeFilter || undefined,
      });
      setResources(res.resources);
    } catch (err: any) {
      onNotify(err.message || 'Failed to load resources', 'error');
    } finally {
      setLoading(false);
    }
  }, [q, courseFilter, typeFilter, onNotify]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    try {
      const payload = {
        courseId: form.courseId,
        title: form.title,
        description: form.description,
        resourceType: form.resourceType,
        content: form.content,
        fileUrl: form.fileUrl || null,
        videoUrl: form.videoUrl || null,
        difficulty: form.difficulty,
        visibility: form.visibility,
      };
      if (form.id) {
        await adminApi.updateResource(form.id, payload);
        onNotify('Resource updated.');
      } else {
        await adminApi.createResource(payload);
        onNotify('Resource created.');
      }
      setForm(null);
      await load();
      onStatsDirty();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save resource', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search resources..."
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-xs"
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
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-xs"
        >
          <option value="">All Types</option>
          {TYPES.map((t) => (
            <option key={t} value={t}>{t.toUpperCase()}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={() =>
            setForm({
              courseId: courses[0]?.id || 'ugc-net',
              title: '',
              description: '',
              resourceType: 'notes',
              content: '',
              fileUrl: '',
              videoUrl: '',
              difficulty: 'Intermediate',
              visibility: 'course_only',
            })
          }
          className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-xl bg-brand-red text-white text-xs font-bold hover:bg-brand-darkred whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" /> Add Resource
        </button>
      </div>

      <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl overflow-hidden">
        {loading ? (
          <div className="py-12 flex items-center justify-center text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading resources...
          </div>
        ) : resources.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">No resources found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-[#15171C] border-b border-slate-200 dark:border-[#252932]">
                <tr className="text-left text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-bold">Title</th>
                  <th className="py-3 px-3 font-bold">Course</th>
                  <th className="py-3 px-3 font-bold">Type</th>
                  <th className="py-3 px-3 font-bold">Visibility</th>
                  <th className="py-3 px-3 font-bold">Difficulty</th>
                  <th className="py-3 px-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E222B]">
                {resources.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-[#15171C]/50">
                    <td className="py-3 px-4 max-w-sm">
                      <div className="font-bold text-slate-900 dark:text-[#F8FAFC] truncate">{r.title}</div>
                      <div className="text-[10px] text-slate-400 truncate">{r.subject_name || r.description}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{r.course_name || r.course_id}</td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#1E222B] text-[10px] font-bold uppercase">
                        {r.resource_type}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-500">{r.visibility}</td>
                    <td className="py-3 px-3 text-slate-500">{r.difficulty}</td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        {r.file_url && (
                          <a
                            href={r.file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1E222B] text-slate-500"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              id: r.id,
                              courseId: r.course_id,
                              title: r.title,
                              description: r.description || '',
                              resourceType: r.resource_type,
                              content: r.content || '',
                              fileUrl: r.file_url || '',
                              videoUrl: r.video_url || '',
                              difficulty: r.difficulty || 'Intermediate',
                              visibility: r.visibility || 'course_only',
                            })
                          }
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1E222B] text-slate-500"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`Delete "${r.title}"?`)) return;
                            await adminApi.deleteResource(r.id);
                            onNotify('Resource deleted.');
                            load();
                            onStatsDirty();
                          }}
                          className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs" onClick={() => setForm(null)}>
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-6 space-y-3 max-h-[90vh] overflow-y-auto shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold">{form.id ? 'Edit Resource' : 'New Learning Resource'}</h4>
              <button type="button" onClick={() => setForm(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <select
              required
              value={form.courseId}
              onChange={(e) => setForm({ ...form, courseId: e.target.value })}
              className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input
              required
              placeholder="Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={form.resourceType}
                onChange={(e) => setForm({ ...form, resourceType: e.target.value as AdminResource['resource_type'] })}
                className="h-9 px-2 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
              >
                {TYPES.map((t) => (
                  <option key={t} value={t}>{t.toUpperCase()}</option>
                ))}
              </select>
              <select
                value={form.visibility}
                onChange={(e) => setForm({ ...form, visibility: e.target.value as 'course_only' | 'all_courses' })}
                className="h-9 px-2 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
              >
                <option value="course_only">Course only</option>
                <option value="all_courses">All courses</option>
              </select>
              <input
                placeholder="Difficulty"
                value={form.difficulty}
                onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                className="h-9 px-2 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
              />
            </div>
            <textarea
              rows={2}
              placeholder="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
            />
            <textarea
              rows={3}
              placeholder="Content / notes summary"
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
            />
            <input
              placeholder="File URL (PDF / external link)"
              value={form.fileUrl}
              onChange={(e) => setForm({ ...form, fileUrl: e.target.value })}
              className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
            />
            <input
              placeholder="Video URL (optional)"
              value={form.videoUrl}
              onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
              className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setForm(null)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-[#252932] font-semibold">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-brand-red text-white font-bold hover:bg-brand-darkred">
                Save Resource
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

import React, { useState, useCallback, useEffect } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  ArrowLeft,
  Save,
  X,
  Loader2,
  BookOpen,
  Layers,
  FileText,
  ExternalLink,
} from 'lucide-react';
import {
  adminApi,
  type AdminCourse,
  type AdminResource,
  type AdminSubject,
  type AdminTopic,
} from '../../lib/adminApi';

interface Props {
  courses: AdminCourse[];
  onCoursesChanged: () => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

const RESOURCE_TYPES: AdminResource['resource_type'][] = ['pdf', 'notes', 'pyq', 'mock', 'roadmap', 'video', 'article'];

export const AdminCoursesTab: React.FC<Props> = ({ courses, onCoursesChanged, onNotify }) => {
  const [editingCourse, setEditingCourse] = useState<Partial<AdminCourse> | null>(null);
  const [isNewCourse, setIsNewCourse] = useState(false);
  const [saving, setSaving] = useState(false);

  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [structureLoading, setStructureLoading] = useState(false);
  const [subjects, setSubjects] = useState<AdminSubject[]>([]);
  const [topics, setTopics] = useState<AdminTopic[]>([]);
  const [resources, setResources] = useState<AdminResource[]>([]);

  const [subjectForm, setSubjectForm] = useState({ id: '', name: '', slug: '', description: '', displayOrder: 0 });
  const [topicForm, setTopicForm] = useState({ id: '', subjectId: '', name: '', slug: '', description: '', displayOrder: 0 });
  const [resourceForm, setResourceForm] = useState<null | {
    id?: string;
    subjectId: string;
    topicId: string;
    title: string;
    description: string;
    resourceType: AdminResource['resource_type'];
    content: string;
    fileUrl: string;
    videoUrl: string;
    difficulty: string;
    visibility: 'course_only' | 'all_courses';
  }>(null);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || null;

  const loadStructure = useCallback(
    async (courseId: string) => {
      setStructureLoading(true);
      try {
        const res = await adminApi.getCourseStructure(courseId);
        setSubjects(res.subjects);
        setTopics(res.topics);
        setResources(res.resources);
      } catch (err: any) {
        onNotify(err.message || 'Failed to load course structure', 'error');
      } finally {
        setStructureLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    if (selectedCourseId) loadStructure(selectedCourseId);
  }, [selectedCourseId, loadStructure]);

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourse?.name || !editingCourse?.category) {
      onNotify('Name and category are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: editingCourse.name,
        slug: editingCourse.slug || editingCourse.name,
        category: editingCourse.category,
        description: editingCourse.description || '',
        icon: editingCourse.icon || 'BookOpen',
        bannerImage: editingCourse.banner_image || '',
        difficultyLevel: editingCourse.difficulty_level || 'All Levels',
        isActive: editingCourse.is_active !== 0,
      };
      if (isNewCourse) {
        await adminApi.createCourse(payload);
        onNotify('Course created.');
      } else if (editingCourse.id) {
        await adminApi.updateCourse(editingCourse.id, payload);
        onNotify('Course updated.');
      }
      setEditingCourse(null);
      onCoursesChanged();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save course', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCourse = async (course: AdminCourse) => {
    if (!window.confirm(`Delete "${course.name}"? This also removes its subjects, topics, and resources.`)) return;
    try {
      await adminApi.deleteCourse(course.id);
      onNotify('Course deleted.');
      if (selectedCourseId === course.id) setSelectedCourseId(null);
      onCoursesChanged();
    } catch (err: any) {
      onNotify(err.message || 'Failed to delete course', 'error');
    }
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !subjectForm.name.trim()) return;
    try {
      if (subjectForm.id) {
        await adminApi.updateSubject(subjectForm.id, {
          name: subjectForm.name,
          slug: subjectForm.slug || subjectForm.name,
          description: subjectForm.description,
          displayOrder: subjectForm.displayOrder,
        });
        onNotify('Subject updated.');
      } else {
        await adminApi.createSubject({
          courseId: selectedCourseId,
          name: subjectForm.name,
          slug: subjectForm.slug || subjectForm.name,
          description: subjectForm.description,
          displayOrder: subjectForm.displayOrder,
        });
        onNotify('Subject added.');
      }
      setSubjectForm({ id: '', name: '', slug: '', description: '', displayOrder: 0 });
      await loadStructure(selectedCourseId);
      onCoursesChanged();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save subject', 'error');
    }
  };

  const handleSaveTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !topicForm.subjectId || !topicForm.name.trim()) return;
    try {
      if (topicForm.id) {
        await adminApi.updateTopic(topicForm.id, {
          name: topicForm.name,
          slug: topicForm.slug || topicForm.name,
          description: topicForm.description,
          displayOrder: topicForm.displayOrder,
        });
        onNotify('Topic updated.');
      } else {
        await adminApi.createTopic({
          courseId: selectedCourseId,
          subjectId: topicForm.subjectId,
          name: topicForm.name,
          slug: topicForm.slug || topicForm.name,
          description: topicForm.description,
          displayOrder: topicForm.displayOrder,
        });
        onNotify('Topic added.');
      }
      setTopicForm({ id: '', subjectId: '', name: '', slug: '', description: '', displayOrder: 0 });
      await loadStructure(selectedCourseId);
      onCoursesChanged();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save topic', 'error');
    }
  };

  const handleSaveResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !resourceForm || !resourceForm.title.trim()) return;
    try {
      const payload = {
        courseId: selectedCourseId,
        subjectId: resourceForm.subjectId || null,
        topicId: resourceForm.topicId || null,
        title: resourceForm.title,
        description: resourceForm.description,
        resourceType: resourceForm.resourceType,
        content: resourceForm.content,
        fileUrl: resourceForm.fileUrl || null,
        videoUrl: resourceForm.videoUrl || null,
        difficulty: resourceForm.difficulty,
        visibility: resourceForm.visibility,
      };
      if (resourceForm.id) {
        await adminApi.updateResource(resourceForm.id, payload);
        onNotify('Resource updated.');
      } else {
        await adminApi.createResource(payload);
        onNotify('Resource added.');
      }
      setResourceForm(null);
      await loadStructure(selectedCourseId);
      onCoursesChanged();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save resource', 'error');
    }
  };

  if (selectedCourseId && selectedCourse) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedCourseId(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#252932] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#1A1D23]"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> All Courses
            </button>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">{selectedCourse.name}</h3>
              <p className="text-[11px] text-slate-500">{selectedCourse.category} • {subjects.length} subjects • {topics.length} topics • {resources.length} resources</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setResourceForm({
                subjectId: '',
                topicId: '',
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-red text-white text-xs font-bold hover:bg-brand-darkred"
          >
            <Plus className="w-3.5 h-3.5" /> Add Resource
          </button>
        </div>

        {structureLoading ? (
          <div className="py-12 flex items-center justify-center text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading course structure...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Subjects & Topics */}
            <div className="space-y-4">
              <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Layers className="w-4 h-4 text-brand-red" /> Subjects ({subjects.length})
                </div>
                <form onSubmit={handleSaveSubject} className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <input
                    placeholder="Subject name"
                    value={subjectForm.name}
                    onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                    className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                  />
                  <input
                    placeholder="Slug (optional)"
                    value={subjectForm.slug}
                    onChange={(e) => setSubjectForm({ ...subjectForm, slug: e.target.value })}
                    className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                  />
                  <input
                    placeholder="Description"
                    value={subjectForm.description}
                    onChange={(e) => setSubjectForm({ ...subjectForm, description: e.target.value })}
                    className="sm:col-span-2 h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                  />
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    {subjectForm.id && (
                      <button
                        type="button"
                        onClick={() => setSubjectForm({ id: '', name: '', slug: '', description: '', displayOrder: 0 })}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#252932] text-xs font-semibold"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
                    >
                      {subjectForm.id ? 'Update Subject' : 'Add Subject'}
                    </button>
                  </div>
                </form>

                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-[#1E222B]">
                  {subjects.map((sub) => {
                    const subTopics = topics.filter((t) => t.subject_id === sub.id);
                    return (
                      <div key={sub.id} className="p-3 rounded-xl bg-slate-50 dark:bg-[#15171C] space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">{sub.name}</div>
                            <div className="text-[10px] text-slate-400">/{sub.slug} • {subTopics.length} topics</div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setSubjectForm({
                                  id: sub.id,
                                  name: sub.name,
                                  slug: sub.slug,
                                  description: sub.description || '',
                                  displayOrder: sub.display_order || 0,
                                })
                              }
                              className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-[#252932] text-slate-500"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`Delete subject "${sub.name}"?`)) return;
                                await adminApi.deleteSubject(sub.id);
                                onNotify('Subject deleted.');
                                loadStructure(selectedCourseId);
                                onCoursesChanged();
                              }}
                              className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        {subTopics.length > 0 && (
                          <div className="pl-3 border-l-2 border-slate-200 dark:border-[#252932] space-y-1">
                            {subTopics.map((tp) => (
                              <div key={tp.id} className="flex items-center justify-between text-[11px]">
                                <span className="text-slate-700 dark:text-slate-300">{tp.name}</span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTopicForm({
                                        id: tp.id,
                                        subjectId: tp.subject_id,
                                        name: tp.name,
                                        slug: tp.slug,
                                        description: tp.description || '',
                                        displayOrder: tp.display_order || 0,
                                      })
                                    }
                                    className="text-slate-400 hover:text-slate-700 dark:hover:text-white px-1"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!window.confirm(`Delete topic "${tp.name}"?`)) return;
                                      await adminApi.deleteTopic(tp.id);
                                      onNotify('Topic deleted.');
                                      loadStructure(selectedCourseId);
                                      onCoursesChanged();
                                    }}
                                    className="text-rose-500 hover:underline px-1"
                                  >
                                    Del
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {subjects.length === 0 && <p className="text-xs text-slate-400">No subjects yet.</p>}
                </div>
              </div>

              {/* Add Topic Form */}
              {subjects.length > 0 && (
                <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-4 space-y-3">
                  <div className="text-xs font-bold">{topicForm.id ? 'Edit Topic' : 'Add Topic to Subject'}</div>
                  <form onSubmit={handleSaveTopic} className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <select
                      value={topicForm.subjectId}
                      onChange={(e) => setTopicForm({ ...topicForm, subjectId: e.target.value })}
                      className="sm:col-span-2 h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                      required
                    >
                      <option value="">Select subject...</option>
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                    <input
                      placeholder="Topic name"
                      value={topicForm.name}
                      onChange={(e) => setTopicForm({ ...topicForm, name: e.target.value })}
                      className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                      required
                    />
                    <input
                      placeholder="Slug (optional)"
                      value={topicForm.slug}
                      onChange={(e) => setTopicForm({ ...topicForm, slug: e.target.value })}
                      className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                    />
                    <div className="sm:col-span-2 flex justify-end gap-2">
                      {topicForm.id && (
                        <button
                          type="button"
                          onClick={() => setTopicForm({ id: '', subjectId: '', name: '', slug: '', description: '', displayOrder: 0 })}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#252932] text-xs font-semibold"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
                      >
                        {topicForm.id ? 'Update Topic' : 'Add Topic'}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>

            {/* Course Resources */}
            <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-4 space-y-3 h-fit">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <FileText className="w-4 h-4 text-brand-red" /> Course Resources ({resources.length})
                </div>
              </div>
              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                {resources.map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-slate-50 dark:bg-[#15171C] text-xs space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-[#F8FAFC]">{r.title}</div>
                        <div className="text-[10px] text-slate-400 uppercase font-semibold">
                          {r.resource_type} • {r.difficulty} • {r.visibility}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {r.file_url && (
                          <a
                            href={r.file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-[#252932] text-slate-500"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setResourceForm({
                              id: r.id,
                              subjectId: r.subject_id || '',
                              topicId: r.topic_id || '',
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
                          className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-[#252932] text-slate-500"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`Delete resource "${r.title}"?`)) return;
                            await adminApi.deleteResource(r.id);
                            onNotify('Resource deleted.');
                            loadStructure(selectedCourseId);
                            onCoursesChanged();
                          }}
                          className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
                {resources.length === 0 && <p className="text-xs text-slate-400">No resources in this course yet.</p>}
              </div>
            </div>
          </div>
        )}

        {/* Resource Modal */}
        {resourceForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs" onClick={() => setResourceForm(null)}>
            <form
              onSubmit={handleSaveResource}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-6 space-y-3 max-h-[90vh] overflow-y-auto shadow-2xl text-xs"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold">{resourceForm.id ? 'Edit Resource' : 'New Resource'}</h4>
                <button type="button" onClick={() => setResourceForm(null)} className="p-1 text-slate-400 hover:text-slate-700">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                required
                placeholder="Resource title"
                value={resourceForm.title}
                onChange={(e) => setResourceForm({ ...resourceForm, title: e.target.value })}
                className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={resourceForm.resourceType}
                  onChange={(e) => setResourceForm({ ...resourceForm, resourceType: e.target.value as AdminResource['resource_type'] })}
                  className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                >
                  {RESOURCE_TYPES.map((t) => (
                    <option key={t} value={t}>{t.toUpperCase()}</option>
                  ))}
                </select>
                <select
                  value={resourceForm.visibility}
                  onChange={(e) => setResourceForm({ ...resourceForm, visibility: e.target.value as 'course_only' | 'all_courses' })}
                  className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                >
                  <option value="course_only">Course only</option>
                  <option value="all_courses">All courses</option>
                </select>
                <select
                  value={resourceForm.subjectId}
                  onChange={(e) => setResourceForm({ ...resourceForm, subjectId: e.target.value, topicId: '' })}
                  className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                >
                  <option value="">No specific subject</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <select
                  value={resourceForm.topicId}
                  onChange={(e) => setResourceForm({ ...resourceForm, topicId: e.target.value })}
                  className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                >
                  <option value="">No specific topic</option>
                  {topics.filter((t) => !resourceForm.subjectId || t.subject_id === resourceForm.subjectId).map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
              <input
                placeholder="Difficulty (e.g. Beginner, Intermediate, Advanced)"
                value={resourceForm.difficulty}
                onChange={(e) => setResourceForm({ ...resourceForm, difficulty: e.target.value })}
                className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
              />
              <textarea
                rows={2}
                placeholder="Description"
                value={resourceForm.description}
                onChange={(e) => setResourceForm({ ...resourceForm, description: e.target.value })}
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
              />
              <input
                placeholder="File URL (PDF or resource link)"
                value={resourceForm.fileUrl}
                onChange={(e) => setResourceForm({ ...resourceForm, fileUrl: e.target.value })}
                className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
              />
              <input
                placeholder="Video URL (optional)"
                value={resourceForm.videoUrl}
                onChange={(e) => setResourceForm({ ...resourceForm, videoUrl: e.target.value })}
                className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setResourceForm(null)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-[#252932] font-semibold">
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
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">All Courses ({courses.length})</h3>
          <p className="text-[11px] text-slate-500">Create/edit courses or open a course to manage subjects, topics, and resources.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setIsNewCourse(true);
            setEditingCourse({
              name: '',
              slug: '',
              category: 'Competitive examinations',
              description: '',
              icon: 'BookOpen',
              difficulty_level: 'All Levels',
              is_active: 1,
            });
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-red text-white text-xs font-bold hover:bg-brand-darkred"
        >
          <Plus className="w-3.5 h-3.5" /> New Course
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {courses.map((course) => (
          <div
            key={course.id}
            className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/40 text-brand-red flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{course.name}</div>
                    <div className="text-[10px] text-slate-400">/{course.slug} • {course.category}</div>
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                  course.is_active
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                    : 'bg-slate-100 text-slate-500 dark:bg-[#1E222B]'
                }`}>
                  {course.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#A7AFBD] mt-3 line-clamp-2">{course.description}</p>
              <div className="grid grid-cols-3 gap-2 mt-4 text-center">
                <div className="py-1.5 rounded-lg bg-slate-50 dark:bg-[#15171C]">
                  <div className="text-xs font-bold">{course.subject_count || 0}</div>
                  <div className="text-[9px] uppercase text-slate-400 font-semibold">Subjects</div>
                </div>
                <div className="py-1.5 rounded-lg bg-slate-50 dark:bg-[#15171C]">
                  <div className="text-xs font-bold">{course.resource_count || 0}</div>
                  <div className="text-[9px] uppercase text-slate-400 font-semibold">Resources</div>
                </div>
                <div className="py-1.5 rounded-lg bg-slate-50 dark:bg-[#15171C]">
                  <div className="text-xs font-bold">{course.enrolled_count || 0}</div>
                  <div className="text-[9px] uppercase text-slate-400 font-semibold">Students</div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-[#1E222B]">
              <button
                type="button"
                onClick={() => setSelectedCourseId(course.id)}
                className="flex-1 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 transition-opacity"
              >
                Manage Content
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsNewCourse(false);
                  setEditingCourse(course);
                }}
                className="p-2 rounded-xl border border-slate-200 dark:border-[#252932] hover:bg-slate-100 dark:hover:bg-[#1A1D23] text-slate-600 dark:text-slate-300"
                title="Edit course"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCourse(course)}
                className="p-2 rounded-xl border border-rose-200 dark:border-rose-900/40 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-500"
                title="Delete course"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Create/Edit Course Modal */}
      {editingCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs" onClick={() => setEditingCourse(null)}>
          <form
            onSubmit={handleSaveCourse}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-6 space-y-3 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold">{isNewCourse ? 'Create New Course' : 'Edit Course'}</h4>
              <button type="button" onClick={() => setEditingCourse(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-500">Course Name *</span>
              <input
                required
                value={editingCourse.name || ''}
                onChange={(e) => setEditingCourse({ ...editingCourse, name: e.target.value })}
                className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500">Slug *</span>
                <input
                  value={editingCourse.slug || ''}
                  onChange={(e) => setEditingCourse({ ...editingCourse, slug: e.target.value })}
                  placeholder="auto-generated"
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500">Difficulty</span>
                <input
                  value={editingCourse.difficulty_level || ''}
                  onChange={(e) => setEditingCourse({ ...editingCourse, difficulty_level: e.target.value })}
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-500">Category *</span>
              <input
                required
                value={editingCourse.category || ''}
                onChange={(e) => setEditingCourse({ ...editingCourse, category: e.target.value })}
                className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-500">Description</span>
              <textarea
                rows={3}
                value={editingCourse.description || ''}
                onChange={(e) => setEditingCourse({ ...editingCourse, description: e.target.value })}
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500">Icon name (Lucide)</span>
                <input
                  value={editingCourse.icon || 'BookOpen'}
                  onChange={(e) => setEditingCourse({ ...editingCourse, icon: e.target.value })}
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500">Banner Image URL</span>
                <input
                  value={editingCourse.banner_image || ''}
                  onChange={(e) => setEditingCourse({ ...editingCourse, banner_image: e.target.value })}
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                />
              </label>
            </div>
            <label className="inline-flex items-center gap-2 font-medium pt-1">
              <input
                type="checkbox"
                checked={editingCourse.is_active !== 0}
                onChange={(e) => setEditingCourse({ ...editingCourse, is_active: e.target.checked ? 1 : 0 })}
              />
              Course is active and visible to students
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingCourse(null)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-[#252932] font-semibold">
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-red text-white font-bold hover:bg-brand-darkred disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" /> {isNewCourse ? 'Create Course' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Star,
  ExternalLink,
  Loader2,
  X,
  Save,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import type { BlogAudience, BlogDifficulty, BlogPost, BlogReviewStatus } from '../../types/blog';

interface Props {
  onNotify: (message: string, type?: 'success' | 'error') => void;
  onStatsDirty: () => void;
}

interface EditableSection {
  id: string;
  heading: string;
  bodyText: string;
  bulletsText: string;
  keyTakeaway: string;
  quoteText: string;
  quoteCitation: string;
  codeLang: string;
  codeSnippet: string;
}

interface BlogFormState {
  id?: string;
  title: string;
  slug: string;
  excerpt: string;
  category: string;
  subject: string;
  audience: BlogAudience;
  difficulty: BlogDifficulty;
  status: BlogReviewStatus;
  featured: boolean;
  readingTime: string;
  date: string;
  image: string;
  tagsText: string;
  authorName: string;
  authorRole: string;
  authorBio: string;
  reviewNotes: string;
  sections: EditableSection[];
}

function emptySection(index: number): EditableSection {
  return {
    id: `section-${index + 1}`,
    heading: '',
    bodyText: '',
    bulletsText: '',
    keyTakeaway: '',
    quoteText: '',
    quoteCitation: '',
    codeLang: '',
    codeSnippet: '',
  };
}

function postToForm(post?: BlogPost): BlogFormState {
  if (!post) {
    return {
      title: '',
      slug: '',
      excerpt: '',
      category: 'Study Strategies',
      subject: 'General',
      audience: 'students',
      difficulty: 'Intermediate',
      status: 'approved',
      featured: false,
      readingTime: '5 min read',
      date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      image: '',
      tagsText: '',
      authorName: 'TechnoEdu Editorial',
      authorRole: 'Editorial Team',
      authorBio: 'Curated by the TechnoEdu academic team.',
      reviewNotes: '',
      sections: [emptySection(0)],
    };
  }
  return {
    id: post.id,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    category: post.category,
    subject: post.subject,
    audience: post.audience,
    difficulty: post.difficulty || 'Intermediate',
    status: post.status || 'approved',
    featured: Boolean(post.featured),
    readingTime: post.readingTime || '5 min read',
    date: post.date || '',
    image: post.image || '',
    tagsText: (post.tags || []).join(', '),
    authorName: post.author?.name || '',
    authorRole: post.author?.role || post.authorRole || '',
    authorBio: post.author?.bio || '',
    reviewNotes: post.reviewNotes || '',
    sections:
      post.contentSections?.length > 0
        ? post.contentSections.map((s, idx) => ({
            id: s.id || `section-${idx + 1}`,
            heading: s.heading || '',
            bodyText: (s.body || []).join('\n\n'),
            bulletsText: (s.bulletPoints || []).join('\n'),
            keyTakeaway: s.keyTakeaway || '',
            quoteText: s.quote?.text || '',
            quoteCitation: s.quote?.citation || '',
            codeLang: s.codeSnippet?.language || '',
            codeSnippet: s.codeSnippet?.code || '',
          }))
        : [emptySection(0)],
  };
}

export const AdminBlogsTab: React.FC<Props> = ({ onNotify, onStatsDirty }) => {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [audienceFilter, setAudienceFilter] = useState('');
  const [form, setForm] = useState<BlogFormState | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listBlogs({
        q: q.trim() || undefined,
        status: statusFilter || undefined,
        audience: audienceFilter || undefined,
      });
      setPosts(res.posts);
    } catch (err: any) {
      onNotify(err.message || 'Failed to load blogs', 'error');
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, audienceFilter, onNotify]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const handleToggleFeatured = async (post: BlogPost) => {
    try {
      await adminApi.updateBlog(post.id, { featured: !post.featured });
      onNotify(post.featured ? 'Removed from featured.' : 'Marked as featured.');
      await load();
      onStatsDirty();
    } catch (err: any) {
      onNotify(err.message || 'Failed to update post', 'error');
    }
  };

  const handleStatusChange = async (post: BlogPost, status: BlogReviewStatus) => {
    try {
      await adminApi.updateBlog(post.id, { status });
      onNotify(`Status updated to ${status.replace(/_/g, ' ')}.`);
      await load();
      onStatsDirty();
    } catch (err: any) {
      onNotify(err.message || 'Failed to update status', 'error');
    }
  };

  const handleDelete = async (post: BlogPost) => {
    if (!window.confirm(`Delete blog post "${post.title}"?`)) return;
    try {
      await adminApi.deleteBlog(post.id);
      onNotify('Blog post deleted.');
      await load();
      onStatsDirty();
    } catch (err: any) {
      onNotify(err.message || 'Failed to delete blog post', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !form.title.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        slug: form.slug || undefined,
        excerpt: form.excerpt,
        category: form.category,
        subject: form.subject,
        audience: form.audience,
        difficulty: form.difficulty,
        status: form.status,
        featured: form.featured,
        readingTime: form.readingTime,
        date: form.date,
        image: form.image,
        tags: form.tagsText,
        reviewNotes: form.reviewNotes,
        author: {
          name: form.authorName || 'TechnoEdu Editorial',
          role: form.authorRole || 'Editorial Team',
          bio: form.authorBio || '',
        },
        contentSections: form.sections
          .filter((s) => s.heading.trim() || s.bodyText.trim() || s.bulletsText.trim() || s.codeSnippet.trim())
          .map((s, idx) => ({
            id: s.id || `section-${idx + 1}`,
            heading: s.heading.trim() || undefined,
            body: s.bodyText.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean),
            bulletPoints: s.bulletsText.split('\n').map((b) => b.trim()).filter(Boolean),
            keyTakeaway: s.keyTakeaway.trim() || undefined,
            quote: s.quoteText.trim() ? { text: s.quoteText.trim(), citation: s.quoteCitation.trim() } : undefined,
            codeSnippet: s.codeSnippet.trim()
              ? { language: s.codeLang.trim() || 'text', code: s.codeSnippet }
              : undefined,
          })),
      };

      if (form.id) {
        await adminApi.updateBlog(form.id, payload);
        onNotify('Blog post updated.');
      } else {
        await adminApi.createBlog(payload);
        onNotify('Blog post published.');
      }
      setForm(null);
      await load();
      onStatsDirty();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save blog post', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateSection = (idx: number, patch: Partial<EditableSection>) => {
    if (!form) return;
    const next = form.sections.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    setForm({ ...form, sections: next });
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search blogs by title, author, category, or tag..."
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-xs"
        >
          <option value="">All Statuses</option>
          <option value="approved">Approved</option>
          <option value="in_review">In Review</option>
          <option value="queued_for_checking">Queued</option>
        </select>
        <select
          value={audienceFilter}
          onChange={(e) => setAudienceFilter(e.target.value)}
          className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-xs"
        >
          <option value="">All Audiences</option>
          <option value="students">Students</option>
          <option value="subjects">Subjects</option>
          <option value="mentors">Mentors</option>
          <option value="professionals">Professionals</option>
        </select>
        <button
          type="button"
          onClick={() => setForm(postToForm())}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-xl bg-brand-red text-white text-xs font-bold hover:bg-brand-darkred whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" /> New Blog Post
        </button>
      </div>

      <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl overflow-hidden">
        {loading ? (
          <div className="py-12 flex items-center justify-center text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading blogs...
          </div>
        ) : posts.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">No blog posts match your filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-[#15171C] border-b border-slate-200 dark:border-[#252932]">
                <tr className="text-left text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-bold">Article</th>
                  <th className="py-3 px-3 font-bold">Author</th>
                  <th className="py-3 px-3 font-bold">Category</th>
                  <th className="py-3 px-3 font-bold">Status</th>
                  <th className="py-3 px-3 font-bold">Date</th>
                  <th className="py-3 px-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E222B]">
                {posts.map((post) => (
                  <tr key={post.id} className="hover:bg-slate-50/70 dark:hover:bg-[#15171C]/50">
                    <td className="py-3 px-4 max-w-xs">
                      <div className="flex items-center gap-2.5">
                        {post.image ? (
                          <img
                            src={post.image}
                            alt=""
                            className="w-12 h-9 rounded-lg object-cover shrink-0 bg-slate-100 dark:bg-[#1E222B]"
                          />
                        ) : (
                          <div className="w-12 h-9 rounded-lg bg-slate-100 dark:bg-[#1E222B] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-[#F8FAFC] truncate flex items-center gap-1">
                            {post.featured && <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />}
                            <span className="truncate">{post.title}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">/{post.slug} • {post.audience}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{post.author?.name || '—'}</td>
                    <td className="py-3 px-3 text-slate-500">{post.category}</td>
                    <td className="py-3 px-3">
                      <select
                        value={post.status || 'approved'}
                        onChange={(e) => handleStatusChange(post, e.target.value as BlogReviewStatus)}
                        className="h-7 px-2 rounded-lg bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-[10px] font-bold"
                      >
                        <option value="approved">Approved</option>
                        <option value="in_review">In Review</option>
                        <option value="queued_for_checking">Queued</option>
                      </select>
                    </td>
                    <td className="py-3 px-3 text-slate-500 whitespace-nowrap">{post.date}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleFeatured(post)}
                          title={post.featured ? 'Unfeature' : 'Feature'}
                          className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1E222B] ${
                            post.featured ? 'text-amber-500' : 'text-slate-400'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${post.featured ? 'fill-amber-500' : ''}`} />
                        </button>
                        <a
                          href={`/blogs/${post.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1E222B] text-slate-500"
                          title="View live post"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => setForm(postToForm(post))}
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1E222B] text-slate-500"
                          title="Edit post"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(post)}
                          className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-500"
                          title="Delete post"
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

      {/* Blog Editor Modal */}
      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs" onClick={() => setForm(null)}>
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl shadow-2xl max-h-[92vh] overflow-y-auto text-xs"
          >
            <div className="sticky top-0 z-10 px-6 py-4 bg-white/95 dark:bg-[#111318]/95 backdrop-blur border-b border-slate-200 dark:border-[#252932] flex items-center justify-between">
              <h4 className="text-sm font-bold">{form.id ? 'Edit Blog Post' : 'Create Blog Post'}</h4>
              <button type="button" onClick={() => setForm(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="sm:col-span-2 block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Title *</span>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Slug</span>
                  <input
                    value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: e.target.value })}
                    placeholder="auto-generated"
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Category</span>
                  <input
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                  />
                </label>
                <label className="sm:col-span-2 block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Excerpt</span>
                  <textarea
                    rows={2}
                    value={form.excerpt}
                    onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Subject</span>
                  <input
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Tags (comma-separated)</span>
                  <input
                    value={form.tagsText}
                    onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
                    placeholder="AI, UPSC, Strategy"
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Audience</span>
                  <select
                    value={form.audience}
                    onChange={(e) => setForm({ ...form, audience: e.target.value as BlogAudience })}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                  >
                    <option value="students">Students</option>
                    <option value="subjects">Subjects</option>
                    <option value="mentors">Mentors</option>
                    <option value="professionals">Professionals</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Difficulty</span>
                  <select
                    value={form.difficulty}
                    onChange={(e) => setForm({ ...form, difficulty: e.target.value as BlogDifficulty })}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Status</span>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as BlogReviewStatus })}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                  >
                    <option value="approved">Approved (Published)</option>
                    <option value="in_review">In Review</option>
                    <option value="queued_for_checking">Queued for Checking</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Reading Time / Date</span>
                  <div className="flex gap-2">
                    <input
                      value={form.readingTime}
                      onChange={(e) => setForm({ ...form, readingTime: e.target.value })}
                      className="w-1/2 h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                    />
                    <input
                      value={form.date}
                      onChange={(e) => setForm({ ...form, date: e.target.value })}
                      className="w-1/2 h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                    />
                  </div>
                </label>
                <label className="sm:col-span-2 block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Cover Image URL</span>
                  <input
                    value={form.image}
                    onChange={(e) => setForm({ ...form, image: e.target.value })}
                    placeholder="https://images.unsplash.com/..."
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Author Name</span>
                  <input
                    value={form.authorName}
                    onChange={(e) => setForm({ ...form, authorName: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Author Role</span>
                  <input
                    value={form.authorRole}
                    onChange={(e) => setForm({ ...form, authorRole: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932]"
                  />
                </label>
                <div className="sm:col-span-2 flex items-center gap-4">
                  <label className="inline-flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={form.featured}
                      onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                    />
                    Featured article
                  </label>
                </div>
              </div>

              {/* Sections editor */}
              <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-[#252932]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">Content Sections ({form.sections.length})</span>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, sections: [...form.sections, emptySection(form.sections.length)] })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#1E222B] font-semibold hover:bg-slate-200 dark:hover:bg-[#252932]"
                  >
                    <Plus className="w-3 h-3" /> Add Section
                  </button>
                </div>

                {form.sections.map((section, idx) => (
                  <div key={section.id} className="p-4 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Section {idx + 1}</span>
                      {form.sections.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, sections: form.sections.filter((_, i) => i !== idx) })}
                          className="text-rose-500 text-[11px] font-semibold hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <input
                      placeholder="Heading"
                      value={section.heading}
                      onChange={(e) => updateSection(idx, { heading: e.target.value })}
                      className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932]"
                    />
                    <textarea
                      rows={4}
                      placeholder="Paragraphs (separate paragraphs with a blank line)"
                      value={section.bodyText}
                      onChange={(e) => updateSection(idx, { bodyText: e.target.value })}
                      className="w-full p-3 rounded-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932]"
                    />
                    <textarea
                      rows={2}
                      placeholder="Bullet points (one per line, optional)"
                      value={section.bulletsText}
                      onChange={(e) => updateSection(idx, { bulletsText: e.target.value })}
                      className="w-full p-3 rounded-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932]"
                    />
                    <input
                      placeholder="Key takeaway (optional)"
                      value={section.keyTakeaway}
                      onChange={(e) => updateSection(idx, { keyTakeaway: e.target.value })}
                      className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932]"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        placeholder="Quote text (optional)"
                        value={section.quoteText}
                        onChange={(e) => updateSection(idx, { quoteText: e.target.value })}
                        className="h-9 px-3 rounded-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932]"
                      />
                      <input
                        placeholder="Quote citation"
                        value={section.quoteCitation}
                        onChange={(e) => updateSection(idx, { quoteCitation: e.target.value })}
                        className="h-9 px-3 rounded-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="sticky bottom-0 px-6 py-4 bg-white/95 dark:bg-[#111318]/95 backdrop-blur border-t border-slate-200 dark:border-[#252932] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setForm(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-[#252932] font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-red text-white font-bold hover:bg-brand-darkred disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" /> {form.id ? 'Save Changes' : 'Publish Blog'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

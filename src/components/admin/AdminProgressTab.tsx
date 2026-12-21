import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Trash2, Trophy, Search } from 'lucide-react';
import {
  adminApi,
  type AdminCourse,
  type AdminProgressData,
  type AdminVideo,
} from '../../lib/adminApi';
import { UserAvatar } from '../common/UserAvatar';

interface Props {
  courses: AdminCourse[];
  onInspectStudent: (userId: string) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

export const AdminProgressTab: React.FC<Props> = ({ courses, onInspectStudent, onNotify }) => {
  const [courseFilter, setCourseFilter] = useState('');
  const [data, setData] = useState<AdminProgressData | null>(null);
  const [loading, setLoading] = useState(true);

  const [videos, setVideos] = useState<AdminVideo[]>([]);
  const [videoQuery, setVideoQuery] = useState('');
  const [videosLoading, setVideosLoading] = useState(false);

  const loadProgress = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getProgress(courseFilter || undefined);
      setData(res);
    } catch (err: any) {
      onNotify(err.message || 'Failed to load progress analytics', 'error');
    } finally {
      setLoading(false);
    }
  }, [courseFilter, onNotify]);

  const loadVideos = useCallback(async () => {
    setVideosLoading(true);
    try {
      const res = await adminApi.listVideos({
        q: videoQuery.trim() || undefined,
        examId: courseFilter || undefined,
      });
      setVideos(res.videos);
    } catch (err: any) {
      onNotify(err.message || 'Failed to load videos', 'error');
    } finally {
      setVideosLoading(false);
    }
  }, [videoQuery, courseFilter, onNotify]);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  useEffect(() => {
    const t = setTimeout(loadVideos, 250);
    return () => clearTimeout(t);
  }, [loadVideos]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">Progress &amp; Lecture Analytics</h3>
          <p className="text-[11px] text-slate-500">Track student engagement, mock accuracy, and manage lecture videos.</p>
        </div>
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="h-9 px-3 rounded-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] text-xs"
        >
          <option value="">All Courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      {loading || !data ? (
        <div className="py-12 flex items-center justify-center text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading analytics...
        </div>
      ) : (
        <>
          {/* Course Metrics */}
          <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-[#1E222B] text-xs font-bold">
              Engagement by Course
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-[#15171C]">
                  <tr className="text-left text-[10px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-4 font-bold">Course</th>
                    <th className="py-2.5 px-3 font-bold">Students</th>
                    <th className="py-2.5 px-3 font-bold">Resources Done</th>
                    <th className="py-2.5 px-3 font-bold">Mocks</th>
                    <th className="py-2.5 px-3 font-bold">Avg Accuracy</th>
                    <th className="py-2.5 px-4 font-bold">Tasks Done</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E222B]">
                  {data.courseMetrics.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 px-4 font-bold text-slate-900 dark:text-[#F8FAFC]">{m.name}</td>
                      <td className="py-2.5 px-3">{m.enrolled_students}</td>
                      <td className="py-2.5 px-3">{m.resources_completed}</td>
                      <td className="py-2.5 px-3">{m.mock_attempts + m.ai_mock_attempts}</td>
                      <td className="py-2.5 px-3">{m.avg_accuracy !== null ? `${m.avg_accuracy}%` : '—'}</td>
                      <td className="py-2.5 px-4">{m.tasks_completed}/{m.tasks_total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Leaderboard */}
          <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-[#1E222B] text-xs font-bold flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" /> Active Student Leaderboard
            </div>
            {data.leaderboard.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">No students yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-[#15171C]">
                    <tr className="text-left text-[10px] uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-4 font-bold">Student</th>
                      <th className="py-2.5 px-3 font-bold">Course</th>
                      <th className="py-2.5 px-3 font-bold">Resources</th>
                      <th className="py-2.5 px-3 font-bold">Videos</th>
                      <th className="py-2.5 px-3 font-bold">Mocks</th>
                      <th className="py-2.5 px-3 font-bold">Tasks</th>
                      <th className="py-2.5 px-4 font-bold text-right">Accuracy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1E222B]">
                    {data.leaderboard.map((u) => (
                      <tr
                        key={u.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-[#15171C]/50 cursor-pointer"
                        onClick={() => onInspectStudent(u.id)}
                      >
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar fullName={u.fullName} avatarUrl={u.avatarUrl} className="w-7 h-7 rounded-lg" textClassName="text-[10px]" />
                            <div>
                              <div className="font-bold text-slate-900 dark:text-[#F8FAFC]">{u.fullName}</div>
                              <div className="text-[10px] text-slate-400">{u.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">{u.activeCourseName || '—'}</td>
                        <td className="py-2.5 px-3 font-semibold">{u.resourcesCompleted}</td>
                        <td className="py-2.5 px-3 font-semibold">{u.videosCompleted}</td>
                        <td className="py-2.5 px-3 font-semibold">{u.mockAttempts}</td>
                        <td className="py-2.5 px-3 font-semibold">{u.tasksCompleted}</td>
                        <td className="py-2.5 px-4 text-right font-bold">
                          {u.avgAccuracy !== null ? `${u.avgAccuracy}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent AI & Standard Mock Results */}
          {(data.recentAiMocks.length > 0 || data.recentMocks.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-5 space-y-3">
                <div className="text-xs font-bold">Recent AI Mock Results</div>
                {data.recentAiMocks.length === 0 ? (
                  <p className="text-xs text-slate-400">No AI mock submissions yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {data.recentAiMocks.map((r) => (
                      <div key={r.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-[#15171C]">
                        <div className="min-w-0 pr-3">
                          <div className="font-semibold truncate">{r.user_name} — {r.test_title || 'AI Mock'}</div>
                          <div className="text-[10px] text-slate-400">{r.course_name} • {new Date(r.submitted_at).toLocaleDateString()}</div>
                        </div>
                        <span className="font-bold shrink-0">{r.correct_count}/{r.total_questions}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl p-5 space-y-3">
                <div className="text-xs font-bold">Recent CBT Mock Attempts</div>
                {data.recentMocks.length === 0 ? (
                  <p className="text-xs text-slate-400">No CBT mock attempts yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {data.recentMocks.map((m) => (
                      <div key={m.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-[#15171C]">
                        <div className="min-w-0 pr-3">
                          <div className="font-semibold truncate">{m.user_name} — {m.mock_title}</div>
                          <div className="text-[10px] text-slate-400">{m.course_name} • {new Date(m.attempted_at).toLocaleDateString()}</div>
                        </div>
                        <span className="font-bold shrink-0">{Math.round(m.accuracy_percent)}%</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Lecture Video Catalog */}
      <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-[#1E222B] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-bold">Lecture Videos Catalog ({videos.length})</div>
          <div className="relative w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={videoQuery}
              onChange={(e) => setVideoQuery(e.target.value)}
              placeholder="Search videos..."
              className="w-full h-8 pl-8 pr-3 rounded-lg bg-slate-50 dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-xs"
            />
          </div>
        </div>
        {videosLoading ? (
          <div className="py-8 flex items-center justify-center text-slate-400 text-xs">
            <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading videos...
          </div>
        ) : videos.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">No videos found.</div>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-[#15171C] sticky top-0">
                <tr className="text-left text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4 font-bold">Video</th>
                  <th className="py-2.5 px-3 font-bold">Channel</th>
                  <th className="py-2.5 px-3 font-bold">Completions</th>
                  <th className="py-2.5 px-3 font-bold">Quality</th>
                  <th className="py-2.5 px-4 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E222B]">
                {videos.map((v) => (
                  <tr key={v.id}>
                    <td className="py-2.5 px-4 max-w-xs font-semibold truncate">{v.title}</td>
                    <td className="py-2.5 px-3 text-slate-500 truncate">{v.channel_title || '—'}</td>
                    <td className="py-2.5 px-3">{v.completions}</td>
                    <td className="py-2.5 px-3">{Math.round((v.quality_score || 0) * 100)}%</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Remove video "${v.title}" from catalog?`)) return;
                          await adminApi.deleteVideo(v.id);
                          onNotify('Video removed.');
                          loadVideos();
                        }}
                        className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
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

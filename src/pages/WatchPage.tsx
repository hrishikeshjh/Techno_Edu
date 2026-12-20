import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  FileText,
  Loader2,
  Lock,
  Sparkles,
} from 'lucide-react';
import {
  completeRoadmapVideo,
  fetchWatchVideoDetail,
  sendVideoHeartbeat,
} from '../lib/roadmapApi';
import type { VideoProgress, WatchVideoDetailResponse } from '../types/roadmap';
import { VideoPlayer } from '../components/roadmap/VideoPlayer';
import { VideoQueue } from '../components/roadmap/VideoQueue';
import { Breadcrumb } from '../components/common/Breadcrumb';

type WatchSidebarTab = 'queue' | 'notes' | 'transcript';

export const WatchPage: React.FC = () => {
  const { videoId } = useParams<{ videoId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const examIdParam = searchParams.get('examId') || undefined;
  const nodeIdParam = searchParams.get('nodeId') || undefined;

  const [detail, setDetail] = useState<WatchVideoDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sidebarTab, setSidebarTab] = useState<WatchSidebarTab>('queue');

  const loadVideo = async () => {
    if (!videoId) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchWatchVideoDetail(videoId, examIdParam);
      setDetail(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to load lecture');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadVideo();
  }, [videoId, examIdParam]);

  if (isLoading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3 bg-white dark:bg-[#08090B]">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        <p className="text-xs font-semibold text-slate-500 dark:text-[#A7AFBD]">
          Loading lecture studio...
        </p>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6 bg-slate-50 dark:bg-[#08090B]">
        <div className="max-w-md w-full bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-6 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
          <h2 className="text-base font-extrabold">Video Not Found</h2>
          <p className="text-xs text-slate-500">{error || 'This lecture is unavailable.'}</p>
          <Link
            to="/roadmap"
            className="inline-block px-4 py-2 rounded-xl bg-brand-red text-white text-xs font-bold"
          >
            Return to Roadmap
          </Link>
        </div>
      </div>
    );
  }

  const resolvedNodeId = nodeIdParam || detail.node?.id || detail.video.roadmapNodeIds?.[0] || '';
  const playerVideo: VideoProgress = {
    videoId: detail.video.id,
    title: detail.video.title,
    description: detail.video.description,
    thumbnail: detail.video.thumbnailUrl,
    duration: detail.video.durationSeconds,
    durationFormatted: detail.video.durationFormatted,
    channel: detail.video.channelTitle,
    viewCount: detail.video.viewCount,
    likeCount: detail.video.likeCount,
    qualityScore: detail.video.qualityScore,
    order: 1,
    watchTime: detail.video.watchTime || 0,
    completed: detail.video.completed,
    lastPositionSeconds: detail.video.lastPositionSeconds || 0,
    lastWatchedAt: null,
    locked: detail.video.locked || detail.examLocked,
    unlockRequirement: detail.video.unlockRequirement,
  };

  const handleHeartbeat = async ({
    watchTimeSeconds,
    lastPositionSeconds,
    durationSeconds,
  }: {
    videoId: string;
    watchTimeSeconds: number;
    lastPositionSeconds: number;
    durationSeconds: number;
  }) => {
    try {
      const res = await sendVideoHeartbeat({
        videoId: detail.video.id,
        roadmapId: detail.examId,
        nodeId: resolvedNodeId,
        watchTimeSeconds,
        lastPositionSeconds,
        durationSeconds,
      });
      if (res.progress?.newlyCompleted) {
        await loadVideo();
      }
    } catch {
      // Keep local playback uninterrupted
    }
  };

  const handleComplete = async ({
    watchTimeSeconds,
    durationSeconds,
  }: {
    videoId: string;
    watchTimeSeconds: number;
    durationSeconds: number;
  }) => {
    setIsSaving(true);
    try {
      await completeRoadmapVideo({
        videoId: detail.video.id,
        roadmapId: detail.examId,
        nodeId: resolvedNodeId,
        watchTimeSeconds,
        durationSeconds,
      });
      await loadVideo();
    } catch (err: any) {
      setError(err?.message || 'Unable to mark complete');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSelectQueueVideo = (vid: VideoProgress) => {
    if (vid.locked) return;
    navigate(
      `/watch/${encodeURIComponent(vid.videoId)}?examId=${encodeURIComponent(
        detail.examId
      )}&nodeId=${encodeURIComponent(resolvedNodeId)}`
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#08090B] text-slate-900 dark:text-[#F8FAFC] pt-6 pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Breadcrumb
            items={[
              { label: 'Roadmap', path: `/roadmap/${detail.examId}` },
              ...(detail.node
                ? [
                    {
                      label: detail.node.title,
                      path: `/roadmap/${detail.examId}/node/${detail.node.id}`,
                    },
                  ]
                : []),
              { label: detail.video.title },
            ]}
          />

          <Link
            to={`/roadmap/${encodeURIComponent(detail.examId)}`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-[#A7AFBD] hover:text-brand-red"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Roadmap</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Video Player Column */}
          <div className="lg:col-span-8 space-y-5">
            <VideoPlayer
              video={playerVideo}
              isSaving={isSaving}
              onHeartbeat={handleHeartbeat}
              onComplete={handleComplete}
            />

            <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-5 sm:p-6 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="px-2.5 py-0.5 rounded-md bg-brand-red text-white uppercase">
                  {detail.examId}
                </span>
                <span className="text-slate-500 dark:text-[#A7AFBD]">
                  {detail.video.channelTitle}
                </span>
                {detail.video.locked && (
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                    <Lock className="w-3 h-3" />
                    Locked
                  </span>
                )}
              </div>

              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                {detail.video.title}
              </h1>

              {detail.video.description && (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-[#A7AFBD] leading-relaxed">
                  {detail.video.description}
                </p>
              )}

              {/* RAG Concept Insights */}
              {detail.ragContext && detail.ragContext.length > 0 && (
                <div className="pt-4 border-t border-slate-100 dark:border-[#252932] space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-brand-red">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>RAG Concept References</span>
                  </div>
                  <div className="space-y-2">
                    {detail.ragContext.map((c) => (
                      <div
                        key={c.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932] text-xs text-slate-700 dark:text-slate-300"
                      >
                        <div className="font-bold text-slate-900 dark:text-[#F8FAFC] mb-0.5">
                          {c.chapter || c.source}
                        </div>
                        <p className="line-clamp-2 text-[11px] text-slate-500 dark:text-[#A7AFBD]">
                          {c.content}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar: Queue, Notes, Transcript */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="flex rounded-2xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] p-1">
              {(
                [
                  { id: 'queue', label: 'Queue' },
                  { id: 'notes', label: 'Notes', icon: BookOpen },
                  { id: 'transcript', label: 'Transcript', icon: FileText },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSidebarTab(t.id)}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold transition-colors ${
                    sidebarTab === t.id
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'text-slate-500 dark:text-[#A7AFBD]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {sidebarTab === 'queue' && detail.node && (
              <VideoQueue
                videos={detail.node.videos}
                activeVideoId={detail.video.id}
                onSelectVideo={handleSelectQueueVideo}
                title={detail.node.title}
              />
            )}

            {sidebarTab === 'notes' && (
              <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-5 space-y-3">
                <h3 className="text-sm font-extrabold">Module Study Notes</h3>
                {detail.node?.resources?.length ? (
                  detail.node.resources.map((res) => (
                    <div
                      key={res.id}
                      className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#15171C] border border-slate-200/80 dark:border-[#252932] space-y-1.5"
                    >
                      <div className="text-xs font-bold">{res.title}</div>
                      {res.summary && (
                        <p className="text-[11px] text-slate-600 dark:text-[#A7AFBD]">
                          {res.summary}
                        </p>
                      )}
                      {res.keyPoints && (
                        <ul className="text-[11px] list-disc pl-4 space-y-0.5 text-slate-600 dark:text-[#A7AFBD]">
                          {res.keyPoints.map((kp, idx) => (
                            <li key={idx}>{kp}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-500">No companion notes attached to this module.</p>
                )}
              </div>
            )}

            {sidebarTab === 'transcript' && (
              <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-5 space-y-3">
                <h3 className="text-sm font-extrabold">Lecture Transcript Highlights</h3>
                <p className="text-xs text-slate-600 dark:text-[#A7AFBD] leading-relaxed">
                  {detail.video.transcriptText ||
                    detail.video.description ||
                    'Transcript highlights are generated from the lecture summary and syllabus alignment.'}
                </p>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
};

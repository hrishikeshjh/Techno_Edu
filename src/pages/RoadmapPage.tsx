import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Lock,
  Menu,
  Play,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isExamAllowedForUser, isAdminRole } from '../lib/personalization/enrollmentScope';
import { CourseLockedGate } from '../components/common/CourseLockedGate';
import { useRoadmapStore } from '../store/roadmapStore';
import { Breadcrumb } from '../components/common/Breadcrumb';
import { ProgressSidebar } from '../components/roadmap/ProgressSidebar';
import { RoadmapOverview } from '../components/roadmap/RoadmapOverview';
import { RoadmapNode } from '../components/roadmap/RoadmapNode';
import { VideoPlayer } from '../components/roadmap/VideoPlayer';
import { VideoQueue } from '../components/roadmap/VideoQueue';
import type { RoadmapNode as RoadmapNodeType, VideoProgress } from '../types/roadmap';

export const RoadmapPage: React.FC = () => {
  const { examId: paramExamId, nodeId: paramNodeId } = useParams<{
    examId?: string;
    nodeId?: string;
  }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { activeCourseId, enrollCourse, switchActiveCourse, isAuthenticated } = useAuth();

  const initialQuery = searchParams.get('q') || '';
  const { user, enrollments } = useAuth();
  const effectiveExamId = paramExamId || activeCourseId || 'ugc-net';
  const isExamAllowed = isExamAllowedForUser(effectiveExamId, {
    isAuthenticated,
    user,
    enrollments,
    activeCourseId,
  });

  const {
    exams,
    roadmap,
    activeNodeId,
    activeVideoId,
    searchResults,
    isLoadingRoadmap,
    isSearching,
    isSavingProgress,
    error,
    lockNotice,
    lastAnnouncement,
    loadExams,
    loadRoadmap,
    selectNode,
    selectVideo,
    recordHeartbeat,
    markVideoCompleted,
    searchVideos,
    clearLockNotice,
  } = useRoadmapStore();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileQueueOpen, setMobileQueueOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [showInlinePlayer, setShowInlinePlayer] = useState(Boolean(paramNodeId));

  useEffect(() => {
    loadExams();
  }, [loadExams]);

  useEffect(() => {
    if (!isExamAllowed) return;
    loadRoadmap(effectiveExamId, paramNodeId);
  }, [effectiveExamId, paramNodeId, loadRoadmap, isExamAllowed]);

  useEffect(() => {
    if (isExamAllowed && initialQuery.trim()) {
      searchVideos({ q: initialQuery.trim(), examId: effectiveExamId, limit: 8 });
    }
  }, [initialQuery, effectiveExamId, searchVideos, isExamAllowed]);

  const handleSelectExam = (nextExamId: string) => {
    setMobileSidebarOpen(false);
    navigate(`/roadmap/${encodeURIComponent(nextExamId)}`);
  };

  const handleSelectNode = (node: RoadmapNodeType) => {
    const ok = selectNode(node);
    if (ok) {
      setMobileSidebarOpen(false);
      if (paramNodeId) {
        navigate(`/roadmap/${encodeURIComponent(effectiveExamId)}/node/${encodeURIComponent(node.id)}`);
      }
    }
  };

  const handleSelectVideo = (node: RoadmapNodeType, video: VideoProgress) => {
    const ok = selectVideo(node, video);
    if (ok) {
      setShowInlinePlayer(true);
      setMobileQueueOpen(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    searchVideos({ q: searchQuery.trim(), examId: effectiveExamId, limit: 10 });
  };

  const handleEnrollExam = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    await enrollCourse(effectiveExamId);
    await switchActiveCourse(effectiveExamId);
    await loadExams();
    await loadRoadmap(effectiveExamId, paramNodeId);
  };

  if (!isExamAllowed) {
    return (
      <CourseLockedGate
        requestedName={effectiveExamId.toUpperCase()}
        activeCourseId={activeCourseId}
      />
    );
  }

  if (isLoadingRoadmap && !roadmap) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3 bg-white dark:bg-[#08090B]">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        <p className="text-xs font-semibold text-slate-500 dark:text-[#A7AFBD]">
          Loading Coursera-style video roadmap...
        </p>
      </div>
    );
  }

  if (error && !roadmap) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6 bg-slate-50 dark:bg-[#08090B]">
        <div className="max-w-md w-full bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-6 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
          <h2 className="text-base font-extrabold text-slate-900 dark:text-[#F8FAFC]">
            Roadmap Unavailable
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#A7AFBD]">{error}</p>
          <button
            type="button"
            onClick={() => loadRoadmap(effectiveExamId, paramNodeId)}
            className="px-4 py-2 rounded-xl bg-brand-red text-white text-xs font-bold"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!roadmap) return null;

  const activeNode =
    roadmap.nodes.find((n) => n.id === (paramNodeId || activeNodeId)) || roadmap.nodes[0] || null;
  const activeVideo =
    activeNode?.videos.find((v) => v.videoId === activeVideoId) || activeNode?.videos[0] || null;

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-[#08090B] text-slate-900 dark:text-[#F8FAFC] pt-6 pb-24 transition-colors">
      <div className="sr-only" aria-live="polite">
        {lastAnnouncement}
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        {/* Breadcrumb + Search Bar + Mobile Sidebar Toggle */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              aria-label="Toggle roadmap sidebar"
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] text-slate-700 dark:text-slate-200"
            >
              <Menu className="w-4 h-4" />
            </button>

            <Breadcrumb
              items={[
                { label: isAuthenticated && !isAdminRole(user) ? 'My Roadmaps' : 'All 36 Roadmaps', path: '/roadmaps' },
                { label: `${roadmap.shortCode} Videos`, path: `/roadmap/${roadmap.examId}` },
                ...(paramNodeId && activeNode ? [{ label: activeNode.title }] : []),
              ]}
            />
          </div>

          {/* Search Videos Across Roadmap */}
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full md:w-80">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search lecture topics..."
                aria-label="Search roadmap lectures"
                className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] text-xs text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching}
              className="px-3.5 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold shrink-0"
            >
              {isSearching ? '...' : 'Find'}
            </button>
          </form>
        </div>

        {/* Search Results Panel */}
        {searchQuery.trim() && searchResults.length > 0 && (
          <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Matching Lectures ({searchResults.length})
              </h2>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs font-bold text-slate-400 hover:text-slate-700"
              >
                Clear
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {searchResults.slice(0, 4).map((vid) => (
                <Link
                  key={vid.id}
                  to={`/watch/${encodeURIComponent(vid.id)}?examId=${encodeURIComponent(
                    vid.examIds[0] || effectiveExamId
                  )}`}
                  className="p-3 rounded-2xl border border-slate-200 dark:border-[#252932] hover:border-blue-500 transition-colors flex flex-col justify-between gap-2"
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC] line-clamp-2">
                    {vid.title}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>{vid.channelTitle}</span>
                    <span>{vid.durationFormatted}</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Lock Notice Banner */}
        {lockNotice && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 flex items-center justify-between gap-3 text-xs font-semibold text-amber-800 dark:text-amber-300"
          >
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{lockNotice}</span>
            </div>
            <button
              type="button"
              onClick={clearLockNotice}
              aria-label="Dismiss lock notice"
              className="p-1 rounded-lg hover:bg-amber-200/50"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Main Responsive Layout: Sidebar (300px) + Main Content */}
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* Desktop & Tablet Sidebar */}
          <div className={`${mobileSidebarOpen ? 'block' : 'hidden'} lg:block w-full lg:w-auto`}>
            <ProgressSidebar
              exams={exams}
              roadmap={roadmap}
              activeExamId={roadmap.examId}
              activeNodeId={activeNode?.id}
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
              onSelectExam={handleSelectExam}
              onSelectNode={handleSelectNode}
            />
          </div>

          {/* Main Content Area */}
          <main className="flex-1 min-w-0 w-full space-y-6">
            {paramNodeId && activeNode ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <Link
                    to={`/roadmap/${encodeURIComponent(roadmap.examId)}`}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-[#A7AFBD] hover:text-brand-red"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Full {roadmap.shortCode} Roadmap</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => setMobileQueueOpen(true)}
                    className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 text-xs font-bold"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Queue ({activeNode.videos.length})</span>
                  </button>
                </div>

                {activeVideo && (
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                    <div className="xl:col-span-8">
                      <VideoPlayer
                        video={activeVideo}
                        isSaving={isSavingProgress}
                        onHeartbeat={({ videoId, watchTimeSeconds, lastPositionSeconds, durationSeconds }) =>
                          recordHeartbeat({
                            videoId,
                            roadmapId: roadmap.examId,
                            nodeId: activeNode.id,
                            watchTimeSeconds,
                            lastPositionSeconds,
                            durationSeconds,
                          })
                        }
                        onComplete={({ videoId, watchTimeSeconds, durationSeconds }) =>
                          markVideoCompleted({
                            videoId,
                            roadmapId: roadmap.examId,
                            nodeId: activeNode.id,
                            watchTimeSeconds,
                            durationSeconds,
                          })
                        }
                      />
                    </div>
                    <div className="hidden lg:block xl:col-span-4">
                      <VideoQueue
                        videos={activeNode.videos}
                        activeVideoId={activeVideo.videoId}
                        onSelectVideo={(vid) => handleSelectVideo(activeNode, vid)}
                        title={`Module ${activeNode.order} Queue`}
                      />
                    </div>
                  </div>
                )}

                <RoadmapNode
                  node={activeNode}
                  examId={roadmap.examId}
                  activeVideoId={activeVideo?.videoId}
                  onSelectVideo={handleSelectVideo}
                  showHeaderLink={false}
                />
              </>
            ) : (
              <>
                {showInlinePlayer && activeNode && activeVideo && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400">
                        <Sparkles className="w-3.5 h-3.5" />
                        Now Playing: {activeVideo.title}
                      </span>
                      <Link
                        to={`/watch/${encodeURIComponent(activeVideo.videoId)}?examId=${encodeURIComponent(
                          roadmap.examId
                        )}&nodeId=${encodeURIComponent(activeNode.id)}`}
                        className="text-xs font-bold text-brand-red hover:underline"
                      >
                        Open Full-Screen Studio →
                      </Link>
                    </div>

                    <VideoPlayer
                      video={activeVideo}
                      isSaving={isSavingProgress}
                      onHeartbeat={({ videoId, watchTimeSeconds, lastPositionSeconds, durationSeconds }) =>
                        recordHeartbeat({
                          videoId,
                          roadmapId: roadmap.examId,
                          nodeId: activeNode.id,
                          watchTimeSeconds,
                          lastPositionSeconds,
                          durationSeconds,
                        })
                      }
                      onComplete={({ videoId, watchTimeSeconds, durationSeconds }) =>
                        markVideoCompleted({
                          videoId,
                          roadmapId: roadmap.examId,
                          nodeId: activeNode.id,
                          watchTimeSeconds,
                          durationSeconds,
                        })
                      }
                    />
                  </div>
                )}

                <RoadmapOverview
                  roadmap={roadmap}
                  activeNodeId={activeNode?.id}
                  activeVideoId={activeVideo?.videoId}
                  onSelectNode={handleSelectNode}
                  onSelectVideo={handleSelectVideo}
                  onEnrollExam={handleEnrollExam}
                />
              </>
            )}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Sheet for Video Queue */}
      {mobileQueueOpen && activeNode && (
        <div className="fixed inset-0 z-50 lg:hidden bg-black/60 flex items-end">
          <div className="w-full max-h-[80vh] bg-white dark:bg-[#111318] rounded-t-3xl p-4 space-y-3 overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold">Module {activeNode.order} Queue</span>
              <button
                type="button"
                onClick={() => setMobileQueueOpen(false)}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#1E222B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <VideoQueue
              videos={activeNode.videos}
              activeVideoId={activeVideo?.videoId}
              onSelectVideo={(vid) => handleSelectVideo(activeNode, vid)}
            />
          </div>
        </div>
      )}
    </div>
  );
};

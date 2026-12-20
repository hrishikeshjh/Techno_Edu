import { create } from 'zustand';
import {
  completeRoadmapVideo,
  fetchExamRoadmap,
  fetchNextRoadmapVideo,
  fetchRoadmapExams,
  searchRoadmapVideosApi,
  sendVideoHeartbeat,
} from '../lib/roadmapApi';
import type {
  ExamRoadmapTree,
  RoadmapExamSummary,
  RoadmapNode,
  RoadmapSearchVideo,
  VideoProgress,
} from '../types/roadmap';

export interface RoadmapState {
  exams: RoadmapExamSummary[];
  roadmap: ExamRoadmapTree | null;
  activeNodeId: string | null;
  activeVideoId: string | null;
  searchResults: RoadmapSearchVideo[];
  isLoadingExams: boolean;
  isLoadingRoadmap: boolean;
  isSearching: boolean;
  isSavingProgress: boolean;
  error: string | null;
  lockNotice: string | null;
  lastAnnouncement: string;

  loadExams: () => Promise<void>;
  loadRoadmap: (examId: string, preferredNodeId?: string, preferredVideoId?: string) => Promise<ExamRoadmapTree | null>;
  selectNode: (node: RoadmapNode) => boolean;
  selectVideo: (node: RoadmapNode, video: VideoProgress) => boolean;
  recordHeartbeat: (params: {
    videoId: string;
    roadmapId: string;
    nodeId: string;
    watchTimeSeconds: number;
    lastPositionSeconds: number;
    durationSeconds?: number;
  }) => Promise<void>;
  markVideoCompleted: (params: {
    videoId: string;
    roadmapId: string;
    nodeId: string;
    watchTimeSeconds?: number;
    durationSeconds?: number;
  }) => Promise<void>;
  loadNextVideo: (examId: string) => Promise<{ nodeId?: string; videoId?: string } | null>;
  searchVideos: (params: { q?: string; examId?: string; subjectId?: string; limit?: number }) => Promise<void>;
  clearLockNotice: () => void;
}

export const useRoadmapStore = create<RoadmapState>((set, get) => ({
  exams: [],
  roadmap: null,
  activeNodeId: null,
  activeVideoId: null,
  searchResults: [],
  isLoadingExams: false,
  isLoadingRoadmap: false,
  isSearching: false,
  isSavingProgress: false,
  error: null,
  lockNotice: null,
  lastAnnouncement: '',

  loadExams: async () => {
    set({ isLoadingExams: true });
    try {
      const exams = await fetchRoadmapExams();
      set({ exams, isLoadingExams: false });
    } catch (err: any) {
      set({ isLoadingExams: false, error: err?.message || 'Failed to load exams' });
    }
  },

  loadRoadmap: async (examId, preferredNodeId, preferredVideoId) => {
    set({ isLoadingRoadmap: true, error: null, lockNotice: null });
    try {
      const roadmap = await fetchExamRoadmap(examId);
      let nextNodeId = preferredNodeId || null;
      let nextVideoId = preferredVideoId || null;

      if (!nextNodeId || !roadmap.nodes.some((n) => n.id === nextNodeId)) {
        const firstIncomplete = roadmap.nodes.find((n) => !n.isLocked && !n.completed);
        const targetNode = firstIncomplete || roadmap.nodes[0];
        nextNodeId = targetNode?.id || null;
      }

      const activeNode = roadmap.nodes.find((n) => n.id === nextNodeId) || roadmap.nodes[0];
      if (activeNode) {
        if (!nextVideoId || !activeNode.videos.some((v) => v.videoId === nextVideoId)) {
          const nextVid =
            activeNode.videos.find((v) => !v.locked && !v.completed) || activeNode.videos[0];
          nextVideoId = nextVid?.videoId || null;
        }
      }

      set({
        roadmap,
        activeNodeId: nextNodeId,
        activeVideoId: nextVideoId,
        isLoadingRoadmap: false,
      });
      return roadmap;
    } catch (err: any) {
      set({
        isLoadingRoadmap: false,
        error: err?.message || 'Failed to load roadmap',
      });
      return null;
    }
  },

  selectNode: (node) => {
    if (node.isLocked) {
      set({
        lockNotice:
          node.unlockReason ||
          `Node "${node.title}" is locked. Complete at least 80% of the previous module first.`,
      });
      return false;
    }
    const nextVid = node.videos.find((v) => !v.locked && !v.completed) || node.videos[0];
    set({
      activeNodeId: node.id,
      activeVideoId: nextVid?.videoId || null,
      lockNotice: null,
    });
    return true;
  },

  selectVideo: (node, video) => {
    if (node.isLocked || video.locked) {
      set({
        lockNotice:
          video.unlockRequirement ||
          node.unlockReason ||
          'Complete the previous video (≥90% watched) to unlock this lecture.',
      });
      return false;
    }
    set({
      activeNodeId: node.id,
      activeVideoId: video.videoId,
      lockNotice: null,
    });
    return true;
  },

  recordHeartbeat: async ({
    videoId,
    roadmapId,
    nodeId,
    watchTimeSeconds,
    lastPositionSeconds,
    durationSeconds,
  }) => {
    // Optimistically update local watch time so UI progress bar stays responsive
    const currentRoadmap = get().roadmap;
    if (currentRoadmap && currentRoadmap.examId === roadmapId) {
      const updatedNodes = currentRoadmap.nodes.map((n) => {
        if (n.id !== nodeId) return n;
        const updatedVideos = n.videos.map((v) => {
          if (v.videoId !== videoId) return v;
          const dur = durationSeconds || v.duration || 0;
          const nextWatch = Math.max(v.watchTime, Math.round(watchTimeSeconds));
          const pct = dur > 0 ? Math.min(100, Math.round((nextWatch / dur) * 100)) : v.percent || 0;
          return {
            ...v,
            watchTime: nextWatch,
            lastPositionSeconds,
            percent: v.completed ? 100 : pct,
          };
        });
        return { ...n, videos: updatedVideos };
      });
      set({ roadmap: { ...currentRoadmap, nodes: updatedNodes } });
    }

    try {
      const res = await sendVideoHeartbeat({
        videoId,
        roadmapId,
        nodeId,
        watchTimeSeconds,
        lastPositionSeconds,
        durationSeconds,
      });

      if (res.progress?.newlyCompleted) {
        // Refresh full roadmap tree from server so locking transitions update immediately
        const refreshed = await fetchExamRoadmap(roadmapId);
        set({
          roadmap: refreshed,
          lastAnnouncement: `Completed lecture! Progress is now ${refreshed.overallCompletionPercent}%.`,
        });
      }
    } catch {
      // Offline / guest fallback: keep optimistic local progress
    }
  },

  markVideoCompleted: async ({
    videoId,
    roadmapId,
    nodeId,
    watchTimeSeconds,
    durationSeconds,
  }) => {
    set({ isSavingProgress: true, lockNotice: null });
    try {
      const res = await completeRoadmapVideo({
        videoId,
        roadmapId,
        nodeId,
        watchTimeSeconds,
        durationSeconds,
      });
      const refreshed = await fetchExamRoadmap(roadmapId);
      const nextVidId = res.nextVideo?.videoId || get().activeVideoId;
      const nextNodeId = res.nextNode?.id || nodeId;

      set({
        roadmap: refreshed,
        activeNodeId: nextNodeId,
        activeVideoId: nextVidId,
        isSavingProgress: false,
        lastAnnouncement: `Lecture marked complete. Roadmap progress: ${refreshed.overallCompletionPercent}%.`,
      });
    } catch (err: any) {
      set({
        isSavingProgress: false,
        lockNotice: err?.message || 'Unable to complete video.',
      });
    }
  },

  loadNextVideo: async (examId) => {
    try {
      const next = await fetchNextRoadmapVideo(examId);
      if (next.node && next.video) {
        set({ activeNodeId: next.node.id, activeVideoId: next.video.videoId });
        return { nodeId: next.node.id, videoId: next.video.videoId };
      }
      return null;
    } catch {
      return null;
    }
  },

  searchVideos: async (params) => {
    set({ isSearching: true });
    try {
      const videos = await searchRoadmapVideosApi(params);
      set({ searchResults: videos, isSearching: false });
    } catch {
      set({ isSearching: false });
    }
  },

  clearLockNotice: () => set({ lockNotice: null }),
}));

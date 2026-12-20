import { getApiUrl, parseJsonResponse } from './apiClient';
import { getStoredToken } from '../context/AuthContext';
import type {
  ExamRoadmapTree,
  NextVideoResponse,
  RoadmapExamSummary,
  RoadmapNode,
  RoadmapSearchVideo,
  VideoHeartbeatPayload,
  VideoProgressUpdateResponse,
  WatchVideoDetailResponse,
} from '../types/roadmap';

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(extra || {}),
  };
  const token = getStoredToken();
  if (token && token !== 'cookie-session') {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export function formatDurationSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const mm = hrs > 0 ? String(mins).padStart(2, '0') : String(mins);
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatCompactViews(views?: number): string {
  const n = Number(views || 0);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M views`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K views`;
  return `${n} views`;
}

export async function fetchRoadmapExams(): Promise<RoadmapExamSummary[]> {
  const res = await fetch(getApiUrl('/api/roadmap/exams'), {
    credentials: 'include',
    headers: buildHeaders(),
  });
  const data = await parseJsonResponse<{ exams: RoadmapExamSummary[]; error?: string }>(res);
  if (!res.ok) throw new Error(data.error || 'Failed to load roadmap exams');
  return data.exams || [];
}

export async function fetchExamRoadmap(examId: string): Promise<ExamRoadmapTree> {
  const res = await fetch(getApiUrl(`/api/roadmap/${encodeURIComponent(examId)}`), {
    credentials: 'include',
    headers: buildHeaders(),
  });
  const data = await parseJsonResponse<{ roadmap: ExamRoadmapTree; error?: string }>(res);
  if (!res.ok) throw new Error(data.error || `Failed to load roadmap for ${examId}`);
  return data.roadmap;
}

export async function fetchRoadmapNode(
  examId: string,
  nodeId: string
): Promise<{
  examId: string;
  courseName: string;
  shortCode: string;
  examLocked: boolean;
  overallCompletionPercent: number;
  node: RoadmapNode;
}> {
  const res = await fetch(
    getApiUrl(`/api/roadmap/${encodeURIComponent(examId)}/node/${encodeURIComponent(nodeId)}`),
    {
      credentials: 'include',
      headers: buildHeaders(),
    }
  );
  const data = await parseJsonResponse<any>(res);
  if (!res.ok) throw new Error(data.error || 'Failed to load roadmap node');
  return data;
}

export async function fetchNextRoadmapVideo(examId: string): Promise<NextVideoResponse> {
  const res = await fetch(getApiUrl(`/api/roadmap/${encodeURIComponent(examId)}/next-video`), {
    credentials: 'include',
    headers: buildHeaders(),
  });
  const data = await parseJsonResponse<NextVideoResponse & { error?: string }>(res);
  if (!res.ok) throw new Error(data.error || 'Failed to fetch next video');
  return data;
}

export async function fetchWatchVideoDetail(
  videoId: string,
  examId?: string
): Promise<WatchVideoDetailResponse> {
  const qs = examId ? `?examId=${encodeURIComponent(examId)}` : '';
  const res = await fetch(
    getApiUrl(`/api/roadmap/video/${encodeURIComponent(videoId)}${qs}`),
    {
      credentials: 'include',
      headers: buildHeaders(),
    }
  );
  const data = await parseJsonResponse<WatchVideoDetailResponse & { error?: string }>(res);
  if (!res.ok) throw new Error(data.error || 'Failed to fetch video details');
  return data;
}

export async function sendVideoHeartbeat(
  payload: VideoHeartbeatPayload
): Promise<VideoProgressUpdateResponse> {
  const res = await fetch(getApiUrl('/api/roadmap/video/heartbeat'), {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<VideoProgressUpdateResponse & { error?: string }>(res);
  if (!res.ok) throw new Error(data.error || 'Failed to update watch progress');
  return data;
}

export async function completeRoadmapVideo(payload: {
  videoId: string;
  roadmapId: string;
  nodeId?: string;
  watchTimeSeconds?: number;
  durationSeconds?: number;
}): Promise<VideoProgressUpdateResponse> {
  const res = await fetch(getApiUrl('/api/roadmap/video/complete'), {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<VideoProgressUpdateResponse & { error?: string }>(res);
  if (!res.ok) throw new Error(data.error || 'Failed to mark video complete');
  return data;
}

export async function searchRoadmapVideosApi(params: {
  q?: string;
  examId?: string;
  subjectId?: string;
  limit?: number;
}): Promise<RoadmapSearchVideo[]> {
  const sp = new URLSearchParams();
  if (params.q) sp.set('q', params.q);
  if (params.examId) sp.set('examId', params.examId);
  if (params.subjectId) sp.set('subjectId', params.subjectId);
  if (params.limit) sp.set('limit', String(params.limit));

  const res = await fetch(getApiUrl(`/api/roadmap/search?${sp.toString()}`), {
    credentials: 'include',
    headers: buildHeaders(),
  });
  const data = await parseJsonResponse<{ videos: RoadmapSearchVideo[]; error?: string }>(res);
  if (!res.ok) throw new Error(data.error || 'Failed to search roadmap videos');
  return data.videos || [];
}

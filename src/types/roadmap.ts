export interface VideoProgress {
  videoId: string;
  title: string;
  description?: string;
  thumbnail: string;
  duration: number; // seconds
  durationFormatted?: string;
  channel: string;
  viewCount?: number;
  likeCount?: number;
  qualityScore?: number;
  order: number;
  watchTime: number; // seconds watched
  percent?: number;
  completed: boolean; // watched >= 90%
  lastPositionSeconds?: number;
  lastWatchedAt: string | null;
  locked: boolean; // locked until previous video completes
  unlockRequirement?: string | null;
}

export interface RoadmapResource {
  id: string;
  title: string;
  type: 'notes' | 'advanced_notes' | 'pdf' | 'external' | string;
  summary?: string;
  keyPoints?: string[];
  pyqTip?: string;
  url?: string;
}

export interface RoadmapQuizItem {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface RoadmapNode {
  id: string;
  title: string;
  description: string;
  topic?: string;
  subjectId?: string;
  difficulty?: string;
  order: number;
  estimatedHours: number;
  xpReward?: number;
  videos: VideoProgress[];
  completionPercent: number; // 0-100
  completed?: boolean;
  isLocked: boolean; // depends on previous node / prerequisites / exam
  unlockReason?: string | null;
  manualUnlocked?: boolean;
  prerequisites: string[];
  resources: RoadmapResource[];
  quiz?: RoadmapQuizItem[];
}

export interface ExamRoadmapTree {
  examId: string;
  courseName: string;
  shortCode: string;
  tagline: string;
  topics: string[];
  examLocked: boolean;
  isEnrolled: boolean;
  overallCompletionPercent: number;
  totalNodes: number;
  completedNodes: number;
  totalVideos: number;
  completedVideos: number;
  remainingHours: number;
  nodes: RoadmapNode[];
}

export interface RoadmapExamSummary {
  examId: string;
  courseName: string;
  shortCode: string;
  tagline: string;
  nodeCount: number;
  completedNodes: number;
  completionPercent: number;
  isEnrolled: boolean;
  topics: string[];
}

export interface VideoHeartbeatPayload {
  videoId: string;
  roadmapId: string;
  nodeId?: string;
  watchTimeSeconds: number;
  lastPositionSeconds: number;
  durationSeconds?: number;
}

export interface VideoProgressUpdateResponse {
  success: boolean;
  progress?: {
    videoId: string;
    roadmapId: string;
    nodeId: string;
    watchTimeSeconds: number;
    lastPositionSeconds: number;
    durationSeconds: number;
    percent: number;
    completed: boolean;
    newlyCompleted: boolean;
    nodeProgress?: {
      nodeId: string;
      roadmapId: string;
      completionPercent: number;
      completed: boolean;
    };
  };
  result?: {
    videoId: string;
    roadmapId: string;
    nodeId: string;
    watchTimeSeconds: number;
    durationSeconds: number;
    percent: number;
    completed: boolean;
    nodeProgress?: {
      nodeId: string;
      roadmapId: string;
      completionPercent: number;
      completed: boolean;
    };
  };
  nextVideo: VideoProgress | null;
  nextNode?: {
    id: string;
    title: string;
    order: number;
    completionPercent: number;
  } | null;
  overallCompletionPercent: number;
}

export interface NextVideoResponse {
  success: boolean;
  examId: string;
  examLocked: boolean;
  allCompleted?: boolean;
  node: {
    id: string;
    title: string;
    order: number;
    completionPercent: number;
  } | null;
  video: VideoProgress | null;
}

export interface RoadmapSearchVideo {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  channelTitle: string;
  durationSeconds: number;
  durationFormatted: string;
  viewCount: number;
  likeCount: number;
  qualityScore: number;
  examIds: string[];
  subjectIds: string[];
  topicIds: string[];
  roadmapNodeIds: string[];
  topicTags: string[];
}

export interface WatchVideoDetailResponse {
  success: boolean;
  video: RoadmapSearchVideo & {
    watchTime: number;
    lastPositionSeconds: number;
    completed: boolean;
    locked: boolean;
    unlockRequirement?: string | null;
    transcriptText?: string | null;
  };
  examId: string;
  examLocked: boolean;
  node: RoadmapNode | null;
  ragContext: Array<{
    id: string;
    content: string;
    chapter?: string;
    source?: string;
    url?: string;
  }>;
}

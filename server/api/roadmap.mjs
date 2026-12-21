import {
  adminUnlockNode,
  markVideoComplete,
  processVideoHeartbeat,
} from '../services/progress.mjs';
import {
  getEnrichedRoadmap,
  getNextUnlockedVideo,
  isUserEnrolledInExam,
  listExamsWithRoadmaps,
  searchRoadmapVideos,
} from '../services/roadmap.mjs';
import {
  getBlueprintProgress,
  isBlueprintEnrolled,
  listBlueprintSummaries,
  submitStepCbt,
  updateStepChecklist,
} from '../services/blueprints.mjs';
import {
  formatDuration,
  hydrateVideoRow,
  seedCuratedVideosIfEmpty,
} from '../services/youtube.mjs';
import { recordDailyActivity } from '../services/streak.mjs';

/**
 * Handles all /api/roadmap/* HTTP endpoints.
 * Returns true if the request was handled, false otherwise.
 */
export async function handleRoadmapRoutes({
  req,
  res,
  pathname,
  urlObj,
  db,
  sendJson,
  parseJsonBody,
  requireAuth,
  getOptionalUser,
}) {
  if (!pathname.startsWith('/api/roadmap')) {
    return false;
  }

  seedCuratedVideosIfEmpty(db);

  // 1. GET /api/roadmap/exams — List exams with roadmaps
  if (pathname === '/api/roadmap/exams' && req.method === 'GET') {
    const user = getOptionalUser ? getOptionalUser(req) : null;
    const exams = listExamsWithRoadmaps(db, user);
    return sendJson(res, 200, { success: true, exams }), true;
  }

  // 2. GET /api/roadmap/search — Search videos across roadmaps
  if (pathname === '/api/roadmap/search' && req.method === 'GET') {
    const query = urlObj.searchParams.get('q') || '';
    const examId = urlObj.searchParams.get('examId') || '';
    const subjectId = urlObj.searchParams.get('subjectId') || '';
    const limit = Number.parseInt(urlObj.searchParams.get('limit') || '20', 10) || 20;

    const videos = searchRoadmapVideos(db, { query, examId, subjectId, limit });
    return sendJson(res, 200, { success: true, videos, count: videos.length }), true;
  }

  // 2b. Exam Blueprint Roadmaps (Strict Study -> CBT Gate -> Unlock Next)
  if (pathname === '/api/roadmap/blueprints' && req.method === 'GET') {
    const user = getOptionalUser ? getOptionalUser(req) : null;
    const summary = listBlueprintSummaries(db, user);
    return sendJson(res, 200, { success: true, ...summary }), true;
  }

  const bpProgressMatch = /^\/api\/roadmap\/blueprints\/([^/]+)\/progress$/.exec(pathname);
  if (bpProgressMatch && req.method === 'GET') {
    const examId = decodeURIComponent(bpProgressMatch[1]);
    const user = getOptionalUser ? getOptionalUser(req) : null;
    if (user && !isBlueprintEnrolled(user, examId)) {
      sendJson(res, 403, {
        error: 'You are not enrolled in this examination. Add it in Learning Settings first.',
        locked: true,
      });
      return true;
    }
    const progress = getBlueprintProgress(db, examId, user);
    if (!progress) {
      sendJson(res, 404, { error: `Blueprint not found: ${examId}` });
      return true;
    }
    sendJson(res, 200, { success: true, progress });
    return true;
  }

  const bpStudyMatch = /^\/api\/roadmap\/blueprints\/([^/]+)\/step\/([^/]+)\/study$/.exec(pathname);
  if (bpStudyMatch && req.method === 'POST') {
    const user = requireAuth(req, res);
    if (!user) return true;
    const examId = decodeURIComponent(bpStudyMatch[1]);
    const stepId = decodeURIComponent(bpStudyMatch[2]);
    const body = await parseJsonBody(req);
    const out = updateStepChecklist(db, {
      user,
      examId,
      stepId,
      completedIndices: body.completedIndices || [],
    });
    if (out.status !== 200) {
      sendJson(res, out.status, { error: out.error, locked: out.status === 403 });
      return true;
    }
    sendJson(res, 200, { success: true, progress: out.progress });
    recordDailyActivity(db, user.id);
    return true;
  }

  const bpCbtMatch = /^\/api\/roadmap\/blueprints\/([^/]+)\/step\/([^/]+)\/cbt-submit$/.exec(pathname);
  if (bpCbtMatch && req.method === 'POST') {
    const user = requireAuth(req, res);
    if (!user) return true;
    const examId = decodeURIComponent(bpCbtMatch[1]);
    const stepId = decodeURIComponent(bpCbtMatch[2]);
    const body = await parseJsonBody(req);
    const out = submitStepCbt(db, {
      user,
      examId,
      stepId,
      answers: body.answers || {},
      violations: body.violations || 0,
    });
    if (out.status !== 200) {
      sendJson(res, out.status, { error: out.error, locked: out.status === 403 });
      return true;
    }
    sendJson(res, 200, { success: true, result: out.result, progress: out.progress });
    recordDailyActivity(db, user.id);
    return true;
  }

  // 3. GET /api/roadmap/node/progress — Node progress summary
  if (pathname === '/api/roadmap/node/progress' && req.method === 'GET') {
    const user = requireAuth(req, res);
    if (!user) return true;

    const roadmapId = urlObj.searchParams.get('roadmapId') || urlObj.searchParams.get('examId') || '';
    const nodeId = urlObj.searchParams.get('nodeId') || '';

    if (roadmapId) {
      const roadmap = getEnrichedRoadmap(db, roadmapId, user);
      if (!roadmap) {
        sendJson(res, 404, { error: `Roadmap not found: ${roadmapId}` });
        return true;
      }
      const nodes = nodeId
        ? roadmap.nodes.filter((n) => n.id === nodeId)
        : roadmap.nodes;
      sendJson(res, 200, {
        success: true,
        roadmapId,
        overallCompletionPercent: roadmap.overallCompletionPercent,
        nodes: nodes.map((n) => ({
          nodeId: n.id,
          title: n.title,
          completionPercent: n.completionPercent,
          completed: n.completed,
          isLocked: n.isLocked,
          completedVideos: n.videos.filter((v) => v.completed).length,
          totalVideos: n.videos.length,
        })),
      });
      return true;
    }

    const rows = db
      .prepare('SELECT * FROM user_roadmap_progress WHERE user_id = ? ORDER BY last_accessed_at DESC')
      .all(user.id);
    sendJson(res, 200, { success: true, nodes: rows });
    return true;
  }

  // 4. GET /api/roadmap/video/:videoId — Single video detail + roadmap node context
  const videoMatch = /^\/api\/roadmap\/video\/([^/]+)$/.exec(pathname);
  if (videoMatch && req.method === 'GET') {
    const videoId = decodeURIComponent(videoMatch[1]);
    const user = getOptionalUser ? getOptionalUser(req) : null;
    const requestedExamId = urlObj.searchParams.get('examId') || '';

    const row = db.prepare('SELECT * FROM youtube_videos WHERE id = ?').get(videoId);
    if (!row) {
      sendJson(res, 404, { error: `Video not found: ${videoId}` });
      return true;
    }
    const video = hydrateVideoRow(row);
    const examId =
      requestedExamId ||
      user?.learningProfile?.active_course_id ||
      video.examIds[0] ||
      'ugc-net';

    const roadmap = getEnrichedRoadmap(db, examId, user);
    let nodeContext = null;
    let videoState = null;

    if (roadmap) {
      for (const node of roadmap.nodes) {
        const found = node.videos.find((v) => v.videoId === videoId);
        if (found) {
          nodeContext = node;
          videoState = found;
          break;
        }
      }
    }

    // Fetch related RAG chunks for "Explain this concept" timestamps & notes
    let ragContext = [];
    try {
      ragContext = db
        .prepare(
          `SELECT id, content, chapter, source, url FROM rag_chunks
           WHERE course_id = ? AND (content LIKE ? OR chapter LIKE ?)
           LIMIT 3`
        )
        .all(examId, `%${video.title.split(' ')[0]}%`, `%${video.topicIds[0] || ''}%`);
    } catch {
      ragContext = [];
    }

    sendJson(res, 200, {
      success: true,
      video: {
        ...video,
        durationFormatted: formatDuration(video.durationSeconds),
        watchTime: videoState?.watchTime || 0,
        lastPositionSeconds: videoState?.lastPositionSeconds || 0,
        completed: videoState?.completed || false,
        locked: videoState?.locked || false,
        unlockRequirement: videoState?.unlockRequirement || null,
      },
      examId,
      examLocked: roadmap?.examLocked || false,
      node: nodeContext,
      ragContext,
    });
    return true;
  }

  // 5. POST /api/roadmap/video/heartbeat — Periodic watch time update
  if (pathname === '/api/roadmap/video/heartbeat' && req.method === 'POST') {
    const user = requireAuth(req, res);
    if (!user) return true;

    const body = await parseJsonBody(req);
    const {
      videoId,
      roadmapId,
      examId,
      nodeId,
      watchTimeSeconds = 0,
      lastPositionSeconds = 0,
      durationSeconds = null,
    } = body;

    if (!videoId) {
      sendJson(res, 400, { error: 'videoId is required.' });
      return true;
    }

    const resolvedRoadmapId = roadmapId || examId || user?.learningProfile?.active_course_id || 'ugc-net';
    if (!isUserEnrolledInExam(user, resolvedRoadmapId)) {
      sendJson(res, 403, { error: 'You are not enrolled in this exam roadmap.' });
      return true;
    }

    const beforeRoadmap = getEnrichedRoadmap(db, resolvedRoadmapId, user);
    if (!beforeRoadmap) {
      sendJson(res, 404, { error: `Roadmap not found: ${resolvedRoadmapId}` });
      return true;
    }

    let targetNode = beforeRoadmap.nodes.find((n) => n.id === nodeId) || null;
    if (!targetNode) {
      targetNode = beforeRoadmap.nodes.find((n) => n.videos.some((v) => v.videoId === videoId)) || null;
    }

    if (!targetNode) {
      sendJson(res, 404, { error: `Video ${videoId} is not mapped to roadmap ${resolvedRoadmapId}.` });
      return true;
    }

    const targetVideo = targetNode.videos.find((v) => v.videoId === videoId);
    if (targetNode.isLocked || targetVideo?.locked) {
      sendJson(res, 403, {
        error: targetVideo?.unlockRequirement || targetNode.unlockReason || 'Video is locked.',
        locked: true,
      });
      return true;
    }

    const progress = processVideoHeartbeat(db, {
      userId: user.id,
      videoId,
      roadmapId: resolvedRoadmapId,
      nodeId: targetNode.id,
      watchTimeSeconds,
      lastPositionSeconds,
      durationSeconds: durationSeconds || targetVideo?.duration,
      nodeVideoIds: targetNode.videos.map((v) => v.videoId),
    });
    recordDailyActivity(db, user.id);

    const afterRoadmap = getEnrichedRoadmap(db, resolvedRoadmapId, user);
    const nextVideoInfo = getNextUnlockedVideo(db, resolvedRoadmapId, user);

    sendJson(res, 200, {
      success: true,
      progress,
      nextVideo: nextVideoInfo?.video || null,
      overallCompletionPercent: afterRoadmap?.overallCompletionPercent ?? 0,
    });
    return true;
  }

  // 6. POST /api/roadmap/video/complete — Mark video complete (>=90% watched)
  if (pathname === '/api/roadmap/video/complete' && req.method === 'POST') {
    const user = requireAuth(req, res);
    if (!user) return true;

    const body = await parseJsonBody(req);
    const {
      videoId,
      roadmapId,
      examId,
      nodeId,
      watchTimeSeconds = null,
      durationSeconds = null,
    } = body;

    if (!videoId) {
      sendJson(res, 400, { error: 'videoId is required.' });
      return true;
    }

    const resolvedRoadmapId = roadmapId || examId || user?.learningProfile?.active_course_id || 'ugc-net';
    if (!isUserEnrolledInExam(user, resolvedRoadmapId)) {
      sendJson(res, 403, { error: 'You are not enrolled in this exam roadmap.' });
      return true;
    }

    const beforeRoadmap = getEnrichedRoadmap(db, resolvedRoadmapId, user);
    if (!beforeRoadmap) {
      sendJson(res, 404, { error: `Roadmap not found: ${resolvedRoadmapId}` });
      return true;
    }

    let targetNode = beforeRoadmap.nodes.find((n) => n.id === nodeId) || null;
    if (!targetNode) {
      targetNode = beforeRoadmap.nodes.find((n) => n.videos.some((v) => v.videoId === videoId)) || null;
    }
    if (!targetNode) {
      sendJson(res, 404, { error: `Video ${videoId} is not mapped to roadmap ${resolvedRoadmapId}.` });
      return true;
    }

    const targetVideo = targetNode.videos.find((v) => v.videoId === videoId);
    if (targetNode.isLocked || targetVideo?.locked) {
      sendJson(res, 403, {
        error: targetVideo?.unlockRequirement || targetNode.unlockReason || 'Video is locked.',
        locked: true,
      });
      return true;
    }

    const result = markVideoComplete(db, {
      userId: user.id,
      videoId,
      roadmapId: resolvedRoadmapId,
      nodeId: targetNode.id,
      watchTimeSeconds,
      durationSeconds: durationSeconds || targetVideo?.duration,
      nodeVideoIds: targetNode.videos.map((v) => v.videoId),
    });
    recordDailyActivity(db, user.id);

    const afterRoadmap = getEnrichedRoadmap(db, resolvedRoadmapId, user);
    const nextVideoInfo = getNextUnlockedVideo(db, resolvedRoadmapId, user);

    sendJson(res, 200, {
      success: true,
      result,
      nextVideo: nextVideoInfo?.video || null,
      nextNode: nextVideoInfo?.node || null,
      overallCompletionPercent: afterRoadmap?.overallCompletionPercent ?? 0,
    });
    return true;
  }

  // 7. POST /api/roadmap/admin/unlock — Admin manual unlock override
  if (pathname === '/api/roadmap/admin/unlock' && req.method === 'POST') {
    const user = requireAuth(req, res);
    if (!user) return true;
    if (user.role !== 'admin') {
      sendJson(res, 403, { error: 'Admin privileges required.' });
      return true;
    }

    const body = await parseJsonBody(req);
    const { userId, roadmapId, nodeId } = body;
    if (!userId || !roadmapId || !nodeId) {
      sendJson(res, 400, { error: 'userId, roadmapId, and nodeId are required.' });
      return true;
    }

    const override = adminUnlockNode(db, { userId, roadmapId, nodeId });
    sendJson(res, 200, { success: true, override });
    return true;
  }

  // 8. GET /api/roadmap/progress/:roadmapId — Full progress tree
  const progressMatch = /^\/api\/roadmap\/progress\/([^/]+)$/.exec(pathname);
  if (progressMatch && req.method === 'GET') {
    const user = requireAuth(req, res);
    if (!user) return true;
    const roadmapId = decodeURIComponent(progressMatch[1]);
    const roadmap = getEnrichedRoadmap(db, roadmapId, user);
    if (!roadmap) {
      sendJson(res, 404, { error: `Roadmap not found: ${roadmapId}` });
      return true;
    }
    sendJson(res, 200, { success: true, roadmap });
    return true;
  }

  // 9. GET /api/roadmap/next-video/:roadmapId OR GET /api/roadmap/:examId/next-video
  const nextVideoMatchA = /^\/api\/roadmap\/next-video\/([^/]+)$/.exec(pathname);
  const nextVideoMatchB = /^\/api\/roadmap\/([^/]+)\/next-video$/.exec(pathname);
  const nextMatch = nextVideoMatchA || nextVideoMatchB;
  if (nextMatch && req.method === 'GET') {
    const examId = decodeURIComponent(nextMatch[1]);
    const user = getOptionalUser ? getOptionalUser(req) : null;
    const nextInfo = getNextUnlockedVideo(db, examId, user);
    if (!nextInfo) {
      sendJson(res, 404, { error: `Roadmap not found: ${examId}` });
      return true;
    }
    sendJson(res, 200, { success: true, examId, ...nextInfo });
    return true;
  }

  // 10. GET /api/roadmap/:examId/node/:nodeId — Node detail with videos
  const nodeMatch = /^\/api\/roadmap\/([^/]+)\/node\/([^/]+)$/.exec(pathname);
  if (nodeMatch && req.method === 'GET') {
    const examId = decodeURIComponent(nodeMatch[1]);
    const nodeId = decodeURIComponent(nodeMatch[2]);
    const user = getOptionalUser ? getOptionalUser(req) : null;
    const roadmap = getEnrichedRoadmap(db, examId, user);
    if (!roadmap) {
      sendJson(res, 404, { error: `Roadmap not found: ${examId}` });
      return true;
    }
    const node = roadmap.nodes.find((n) => n.id === nodeId);
    if (!node) {
      sendJson(res, 404, { error: `Node ${nodeId} not found in roadmap ${examId}` });
      return true;
    }
    sendJson(res, 200, {
      success: true,
      examId,
      courseName: roadmap.courseName,
      shortCode: roadmap.shortCode,
      examLocked: roadmap.examLocked,
      overallCompletionPercent: roadmap.overallCompletionPercent,
      node,
    });
    return true;
  }

  // 11. GET /api/roadmap/:examId — Full roadmap tree with progress
  const examMatch = /^\/api\/roadmap\/([^/]+)$/.exec(pathname);
  if (examMatch && req.method === 'GET') {
    const examId = decodeURIComponent(examMatch[1]);
    const user = getOptionalUser ? getOptionalUser(req) : null;
    const roadmap = getEnrichedRoadmap(db, examId, user);
    if (!roadmap) {
      sendJson(res, 404, { error: `Roadmap not found: ${examId}` });
      return true;
    }
    sendJson(res, 200, { success: true, roadmap });
    return true;
  }

  return false;
}

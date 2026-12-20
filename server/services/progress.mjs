import { hydrateVideoRow } from './youtube.mjs';

export const VIDEO_COMPLETION_THRESHOLD = 0.9; // 90% watched
export const NODE_COMPLETION_THRESHOLD = 80; // 80% average node completion

/**
 * Determines whether a video is complete based on watch time vs duration.
 */
export function isVideoComplete(watchTimeSeconds, durationSeconds, explicitCompleted = false) {
  if (explicitCompleted) return true;
  const dur = Number(durationSeconds || 0);
  const watch = Number(watchTimeSeconds || 0);
  if (dur <= 0) return watch > 0;
  return watch >= dur * VIDEO_COMPLETION_THRESHOLD;
}

/**
 * Computes individual video completion percentage in [0, 100].
 */
export function calculateVideoPercent(watchTimeSeconds, durationSeconds, completed = false) {
  if (completed) return 100;
  const dur = Number(durationSeconds || 0);
  const watch = Number(watchTimeSeconds || 0);
  if (dur <= 0) return watch > 0 ? 100 : 0;
  const pct = Math.round((watch / dur) * 100);
  return Math.min(100, Math.max(0, pct));
}

/**
 * Computes node completion percentage [0..100] as the average of video completion percentages.
 */
export function calculateNodeCompletion(videos = []) {
  if (!Array.isArray(videos) || videos.length === 0) return 0;
  const sum = videos.reduce((acc, v) => {
    const pct = calculateVideoPercent(v.watchTime ?? v.watchTimeSeconds ?? 0, v.duration ?? v.durationSeconds ?? 0, Boolean(v.completed));
    return acc + pct;
  }, 0);
  return Math.round(sum / videos.length);
}

/**
 * Determines whether a node satisfies completion criteria (>= 80%).
 */
export function isNodeCompleted(completionPercent, manualCompleted = false) {
  if (manualCompleted) return true;
  return Number(completionPercent || 0) >= NODE_COMPLETION_THRESHOLD;
}

/**
 * Applies sequential video locking, node locking, prerequisite locking, and exam locking
 * to a list of roadmap nodes enriched with user progress.
 */
export function applyLockingRules(nodes = [], { examLocked = false, manualUnlockedNodeIds = new Set() } = {}) {
  const nodeCompletionMap = new Map();

  // First pass: calculate per-video completion & node completion percentages
  const intermediateNodes = nodes.map((node) => {
    const videos = (node.videos || []).map((v, idx) => {
      const watchTime = Number(v.watchTime || 0);
      const duration = Number(v.duration || 0);
      const completed = isVideoComplete(watchTime, duration, Boolean(v.completed));
      const percent = calculateVideoPercent(watchTime, duration, completed);
      return {
        ...v,
        order: v.order ?? idx + 1,
        watchTime,
        duration,
        completed,
        percent,
      };
    });

    const completionPercent =
      typeof node.completionPercentOverride === 'number'
        ? node.completionPercentOverride
        : calculateNodeCompletion(videos);
    const completed = isNodeCompleted(completionPercent, Boolean(node.completed));

    nodeCompletionMap.set(node.id, { completionPercent, completed });

    return {
      ...node,
      videos,
      completionPercent,
      completed,
    };
  });

  // Second pass: resolve node locking & video sequential locking
  return intermediateNodes.map((node, nodeIdx) => {
    const isAdminUnlocked = manualUnlockedNodeIds.has(node.id);
    const prereqs = Array.isArray(node.prerequisites) ? node.prerequisites : [];
    const prevNode = nodeIdx > 0 ? intermediateNodes[nodeIdx - 1] : null;

    let isLocked = false;
    let unlockReason = null;

    if (examLocked && !isAdminUnlocked) {
      isLocked = true;
      unlockReason = 'Enroll in this exam to unlock the video roadmap.';
    } else if (!isAdminUnlocked) {
      // Check previous sequential node >= 80%
      if (prevNode && !prevNode.completed && prevNode.completionPercent < NODE_COMPLETION_THRESHOLD) {
        isLocked = true;
        unlockReason = `Complete at least ${NODE_COMPLETION_THRESHOLD}% of "${prevNode.title}" to unlock.`;
      }
      // Check explicit prerequisite nodes
      if (!isLocked && prereqs.length > 0) {
        for (const preId of prereqs) {
          const preState = nodeCompletionMap.get(preId);
          if (!preState || (!preState.completed && preState.completionPercent < NODE_COMPLETION_THRESHOLD)) {
            const preObj = intermediateNodes.find((n) => n.id === preId);
            isLocked = true;
            unlockReason = `Complete prerequisite "${preObj?.title || preId}" (${NODE_COMPLETION_THRESHOLD}%+) to unlock.`;
            break;
          }
        }
      }
    }

    const videosWithLocks = node.videos.map((v, vIdx) => {
      if (isLocked) {
        return {
          ...v,
          locked: true,
          unlockRequirement: unlockReason,
        };
      }
      if (vIdx === 0) {
        return {
          ...v,
          locked: false,
          unlockRequirement: null,
        };
      }
      const prevVideo = node.videos[vIdx - 1];
      const videoLocked = !prevVideo.completed;
      return {
        ...v,
        locked: videoLocked,
        unlockRequirement: videoLocked
          ? `Complete "${prevVideo.title}" (≥90% watched) to unlock.`
          : null,
      };
    });

    return {
      ...node,
      isLocked,
      unlockReason,
      manualUnlocked: isAdminUnlocked,
      videos: videosWithLocks,
    };
  });
}

/**
 * Fetches user video progress rows mapped by video_id.
 */
export function getUserVideoProgressMap(db, userId) {
  if (!userId) return new Map();
  const rows = db
    .prepare('SELECT * FROM user_video_progress WHERE user_id = ?')
    .all(userId);
  const map = new Map();
  for (const r of rows) {
    map.set(r.video_id, r);
  }
  return map;
}

/**
 * Fetches user roadmap node progress rows mapped by node_id.
 */
export function getUserNodeProgressMap(db, userId, roadmapId = null) {
  if (!userId) return new Map();
  const rows = roadmapId
    ? db
        .prepare('SELECT * FROM user_roadmap_progress WHERE user_id = ? AND roadmap_id = ?')
        .all(userId, roadmapId)
    : db.prepare('SELECT * FROM user_roadmap_progress WHERE user_id = ?').all(userId);
  const map = new Map();
  for (const r of rows) {
    map.set(r.node_id, r);
  }
  return map;
}

/**
 * Updates node completion aggregate in `user_roadmap_progress` based on current node videos.
 */
export function recalculateNodeProgress(db, { userId, roadmapId, nodeId, nodeVideoIds = [] }) {
  if (!userId || !roadmapId || !nodeId) return null;

  const progressMap = getUserVideoProgressMap(db, userId);
  let videos = [];

  if (nodeVideoIds.length > 0) {
    const placeholders = nodeVideoIds.map(() => '?').join(',');
    const ytRows = db
      .prepare(`SELECT id, duration_seconds FROM youtube_videos WHERE id IN (${placeholders})`)
      .all(...nodeVideoIds);
    const durMap = new Map(ytRows.map((r) => [r.id, Number(r.duration_seconds || 0)]));

    videos = nodeVideoIds.map((vid) => {
      const p = progressMap.get(vid);
      return {
        videoId: vid,
        watchTime: Number(p?.watch_time_seconds || 0),
        duration: durMap.get(vid) || 0,
        completed: Boolean(p?.completed),
      };
    });
  } else {
    // Fallback: compute from all user_video_progress entries in this node
    const rows = db
      .prepare('SELECT * FROM user_video_progress WHERE user_id = ? AND roadmap_node_id = ?')
      .all(userId, nodeId);
    videos = rows.map((r) => {
      const yt = db.prepare('SELECT duration_seconds FROM youtube_videos WHERE id = ?').get(r.video_id);
      return {
        videoId: r.video_id,
        watchTime: Number(r.watch_time_seconds || 0),
        duration: Number(yt?.duration_seconds || 0),
        completed: Boolean(r.completed),
      };
    });
  }

  const completionPercent = calculateNodeCompletion(videos);
  const completed = isNodeCompleted(completionPercent);
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO user_roadmap_progress (
      user_id, roadmap_id, node_id, completion_percent, completed, completed_at, last_accessed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, node_id) DO UPDATE SET
      roadmap_id = excluded.roadmap_id,
      completion_percent = excluded.completion_percent,
      completed = CASE WHEN user_roadmap_progress.completed = 1 THEN 1 ELSE excluded.completed END,
      completed_at = COALESCE(user_roadmap_progress.completed_at, excluded.completed_at),
      last_accessed_at = excluded.last_accessed_at
  `).run(
    userId,
    roadmapId,
    nodeId,
    completionPercent,
    completed ? 1 : 0,
    completed ? now : null,
    now
  );

  // Also mirror completion to user_learning_progress so Dashboard/MyLearning stays synced
  try {
    db.prepare(`
      INSERT INTO user_learning_progress (
        id, user_id, course_id, resource_id, status, progress, last_accessed_at, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, course_id, resource_id) DO UPDATE SET
        status = excluded.status,
        progress = excluded.progress,
        last_accessed_at = excluded.last_accessed_at,
        completed_at = COALESCE(user_learning_progress.completed_at, excluded.completed_at)
    `).run(
      `ulp_node_${userId}_${nodeId}`,
      userId,
      roadmapId,
      `roadmap:lvl:${nodeId}`,
      completed ? 'completed' : completionPercent > 0 ? 'in_progress' : 'not_started',
      completionPercent,
      now,
      completed ? now : null
    );
  } catch {
    // Ignore if user_id or course_id FK doesn't match synthetic test IDs
  }

  return {
    nodeId,
    roadmapId,
    completionPercent,
    completed,
  };
}

/**
 * Processes a video watch heartbeat (typically every 30s) and auto-completes at >= 90%.
 */
export function processVideoHeartbeat(
  db,
  {
    userId,
    videoId,
    roadmapId,
    nodeId,
    watchTimeSeconds = 0,
    lastPositionSeconds = 0,
    durationSeconds = null,
    nodeVideoIds = [],
  }
) {
  const ytRow = db.prepare('SELECT * FROM youtube_videos WHERE id = ?').get(videoId);
  const effectiveDuration = Number(durationSeconds || ytRow?.duration_seconds || 0);
  const existing = db
    .prepare('SELECT * FROM user_video_progress WHERE user_id = ? AND video_id = ?')
    .get(userId, videoId);

  const prevWatch = Number(existing?.watch_time_seconds || 0);
  const nextWatch = Math.max(prevWatch, Math.round(Number(watchTimeSeconds) || 0));
  const nextPos = Math.max(0, Math.round(Number(lastPositionSeconds) || 0));
  const completed = isVideoComplete(nextWatch, effectiveDuration, Boolean(existing?.completed));
  const now = new Date().toISOString();
  const completedAt = existing?.completed_at || (completed ? now : null);

  const resolvedNodeId = nodeId || (ytRow ? hydrateVideoRow(ytRow).roadmapNodeIds[0] : 'default-node') || 'default-node';
  const resolvedRoadmapId = roadmapId || (ytRow ? hydrateVideoRow(ytRow).examIds[0] : 'ugc-net') || 'ugc-net';

  db.prepare(`
    INSERT INTO user_video_progress (
      user_id, video_id, roadmap_node_id, watch_time_seconds, completed,
      last_position_seconds, last_watched_at, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, video_id) DO UPDATE SET
      roadmap_node_id = excluded.roadmap_node_id,
      watch_time_seconds = MAX(user_video_progress.watch_time_seconds, excluded.watch_time_seconds),
      completed = CASE WHEN user_video_progress.completed = 1 THEN 1 ELSE excluded.completed END,
      last_position_seconds = excluded.last_position_seconds,
      last_watched_at = excluded.last_watched_at,
      completed_at = COALESCE(user_video_progress.completed_at, excluded.completed_at)
  `).run(
    userId,
    videoId,
    resolvedNodeId,
    nextWatch,
    completed ? 1 : 0,
    nextPos,
    now,
    completedAt
  );

  // Sync to user_learning_progress for dashboard continue-learning consistency
  try {
    const pct = calculateVideoPercent(nextWatch, effectiveDuration, completed);
    db.prepare(`
      INSERT INTO user_learning_progress (
        id, user_id, course_id, resource_id, status, progress, last_accessed_at, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, course_id, resource_id) DO UPDATE SET
        status = excluded.status,
        progress = excluded.progress,
        last_accessed_at = excluded.last_accessed_at,
        completed_at = COALESCE(user_learning_progress.completed_at, excluded.completed_at)
    `).run(
      `ulp_vid_${userId}_${videoId}`,
      userId,
      resolvedRoadmapId,
      `roadmap:vid:${videoId}`,
      completed ? 'completed' : 'in_progress',
      pct,
      now,
      completedAt
    );
  } catch {
    // Ignore FK mismatch in isolated unit tests
  }

  const nodeProgress = recalculateNodeProgress(db, {
    userId,
    roadmapId: resolvedRoadmapId,
    nodeId: resolvedNodeId,
    nodeVideoIds,
  });

  return {
    videoId,
    roadmapId: resolvedRoadmapId,
    nodeId: resolvedNodeId,
    watchTimeSeconds: nextWatch,
    lastPositionSeconds: nextPos,
    durationSeconds: effectiveDuration,
    percent: calculateVideoPercent(nextWatch, effectiveDuration, completed),
    completed,
    newlyCompleted: completed && !existing?.completed,
    nodeProgress,
  };
}

/**
 * Explicitly marks a video as completed (>= 90% threshold satisfied) and updates node completion.
 */
export function markVideoComplete(
  db,
  {
    userId,
    videoId,
    roadmapId,
    nodeId,
    watchTimeSeconds = null,
    durationSeconds = null,
    nodeVideoIds = [],
  }
) {
  const ytRow = db.prepare('SELECT * FROM youtube_videos WHERE id = ?').get(videoId);
  const effectiveDuration = Number(durationSeconds || ytRow?.duration_seconds || 0);
  const existing = db
    .prepare('SELECT * FROM user_video_progress WHERE user_id = ? AND video_id = ?')
    .get(userId, videoId);

  const minThresholdWatch =
    effectiveDuration > 0 ? Math.ceil(effectiveDuration * VIDEO_COMPLETION_THRESHOLD) : 1;
  const finalWatch = Math.max(
    Number(existing?.watch_time_seconds || 0),
    Number(watchTimeSeconds || 0),
    minThresholdWatch
  );
  const now = new Date().toISOString();

  const resolvedNodeId = nodeId || (ytRow ? hydrateVideoRow(ytRow).roadmapNodeIds[0] : 'default-node') || 'default-node';
  const resolvedRoadmapId = roadmapId || (ytRow ? hydrateVideoRow(ytRow).examIds[0] : 'ugc-net') || 'ugc-net';

  db.prepare(`
    INSERT INTO user_video_progress (
      user_id, video_id, roadmap_node_id, watch_time_seconds, completed,
      last_position_seconds, last_watched_at, completed_at
    ) VALUES (?, ?, ?, ?, 1, ?, ?, ?)
    ON CONFLICT(user_id, video_id) DO UPDATE SET
      roadmap_node_id = excluded.roadmap_node_id,
      watch_time_seconds = MAX(user_video_progress.watch_time_seconds, excluded.watch_time_seconds),
      completed = 1,
      last_watched_at = excluded.last_watched_at,
      completed_at = COALESCE(user_video_progress.completed_at, excluded.completed_at)
  `).run(
    userId,
    videoId,
    resolvedNodeId,
    finalWatch,
    effectiveDuration || finalWatch,
    now,
    existing?.completed_at || now
  );

  try {
    db.prepare(`
      INSERT INTO user_learning_progress (
        id, user_id, course_id, resource_id, status, progress, last_accessed_at, completed_at
      ) VALUES (?, ?, ?, ?, 'completed', 100, ?, ?)
      ON CONFLICT(user_id, course_id, resource_id) DO UPDATE SET
        status = 'completed',
        progress = 100,
        last_accessed_at = excluded.last_accessed_at,
        completed_at = COALESCE(user_learning_progress.completed_at, excluded.completed_at)
    `).run(
      `ulp_vid_${userId}_${videoId}`,
      userId,
      resolvedRoadmapId,
      `roadmap:vid:${videoId}`,
      now,
      existing?.completed_at || now
    );
  } catch {
    // Ignore FK mismatch in isolated unit tests
  }

  const nodeProgress = recalculateNodeProgress(db, {
    userId,
    roadmapId: resolvedRoadmapId,
    nodeId: resolvedNodeId,
    nodeVideoIds,
  });

  return {
    videoId,
    roadmapId: resolvedRoadmapId,
    nodeId: resolvedNodeId,
    watchTimeSeconds: finalWatch,
    durationSeconds: effectiveDuration,
    percent: 100,
    completed: true,
    nodeProgress,
  };
}

/**
 * Admin manual override to unlock a specific roadmap node for a user.
 */
export function adminUnlockNode(db, { userId, roadmapId, nodeId }) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO user_roadmap_progress (
      user_id, roadmap_id, node_id, completion_percent, completed, manual_unlocked, last_accessed_at
    ) VALUES (?, ?, ?, 0, 0, 1, ?)
    ON CONFLICT(user_id, node_id) DO UPDATE SET
      roadmap_id = excluded.roadmap_id,
      manual_unlocked = 1,
      last_accessed_at = excluded.last_accessed_at
  `).run(userId, roadmapId, nodeId, now);

  return { userId, roadmapId, nodeId, manualUnlocked: true };
}

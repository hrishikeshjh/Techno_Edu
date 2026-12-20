import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { initDatabase } from '../../server/db.mjs';
import {
  buildSearchQueries,
  computeQualityScore,
  curateTopicLectures,
  filterLectureCandidate,
  getChannelAuthority,
  parseIsoDuration,
  upsertYouTubeVideos,
} from '../../server/services/youtube.mjs';
import {
  adminUnlockNode,
  applyLockingRules,
  calculateNodeCompletion,
  isNodeCompleted,
  isVideoComplete,
  markVideoComplete,
  processVideoHeartbeat,
} from '../../server/services/progress.mjs';
import {
  getEnrichedRoadmap,
  getNextUnlockedVideo,
} from '../../server/services/roadmap.mjs';
import { handleRoadmapRoutes } from '../../server/api/roadmap.mjs';

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(k: string, v: string) {
      this.headers[k] = v;
    },
    end(chunk?: string) {
      if (chunk) this.body += String(chunk);
    },
  };
}

function sendJson(res: any, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

describe('YouTube Service & Quality Curation', () => {
  it('parses ISO-8601 durations and scores channel authority accurately', () => {
    expect(parseIsoDuration('PT1H12M45S')).toBe(4365);
    expect(parseIsoDuration('PT45M00S')).toBe(2700);
    expect(getChannelAuthority('NPTEL')).toBe(1.0);
    expect(getChannelAuthority('MIT OpenCourseWare')).toBe(1.0);
    expect(getChannelAuthority('Physics Wallah')).toBe(0.8);
    expect(getChannelAuthority('Crash Course')).toBe(0.7);
    expect(getChannelAuthority('Random Tutor')).toBe(0.5);
  });

  it('computes higher quality score for authoritative captioned lectures and filters invalid candidates', () => {
    const nptelScore = computeQualityScore({
      viewCount: 1_200_000,
      likeCount: 45_000,
      durationSeconds: 3200,
      channelTitle: 'NPTEL',
      captionAvailable: true,
      isHd: true,
    });
    const lowScore = computeQualityScore({
      viewCount: 500,
      likeCount: 2,
      durationSeconds: 180,
      channelTitle: 'Unknown',
      captionAvailable: false,
      isHd: false,
    });
    expect(nptelScore).toBeGreaterThan(lowScore);
    expect(nptelScore).toBeLessThanOrEqual(1);

    expect(
      filterLectureCandidate({
        id: 'vid1',
        title: 'Thermodynamics Lecture 1',
        durationSeconds: 2400,
        definition: 'hd',
        captionAvailable: true,
        liveBroadcastContent: 'none',
      })
    ).toBe(true);

    expect(
      filterLectureCandidate({
        id: 'short1',
        title: 'Quick Formula #shorts',
        durationSeconds: 45,
        definition: 'hd',
        captionAvailable: true,
      })
    ).toBe(false);

    const queries = buildSearchQueries({
      exam: 'jee-main',
      subject: 'physics',
      topic: 'thermodynamics',
    });
    expect(queries).toContain('jee-main physics thermodynamics lecture');
    expect(queries).toContain('thermodynamics full course');
  });

  it('curates 3-5 videos for JEE Physics Thermodynamics without API key fallback', async () => {
    const videos = await curateTopicLectures({
      exam: 'jee-main',
      subject: 'physics',
      topic: 'thermodynamics',
      nodeId: 'jee-phy-thermo',
      maxVideos: 5,
      apiKey: '',
    });
    expect(videos.length).toBeGreaterThanOrEqual(3);
    expect(videos.length).toBeLessThanOrEqual(5);
    expect(videos[0].roadmapNodeIds).toContain('jee-phy-thermo');
  });
});

describe('Locking Logic & Progress Calculation', () => {
  it('enforces 90% video completion and 80% node completion thresholds', () => {
    expect(isVideoComplete(899, 1000)).toBe(false);
    expect(isVideoComplete(900, 1000)).toBe(true);
    expect(calculateNodeCompletion([
      { watchTime: 1000, duration: 1000, completed: true },
      { watchTime: 600, duration: 1000, completed: false },
    ])).toBe(80);
    expect(isNodeCompleted(79)).toBe(false);
    expect(isNodeCompleted(80)).toBe(true);
  });

  it('applies sequential video locking, node locking, prerequisite locking, and admin override', () => {
    const nodes = [
      {
        id: 'n1',
        title: 'Node 1',
        order: 1,
        prerequisites: [],
        videos: [
          { videoId: 'v1', title: 'V1', duration: 1000, watchTime: 920, completed: true },
          { videoId: 'v2', title: 'V2', duration: 1000, watchTime: 200, completed: false },
        ],
      },
      {
        id: 'n2',
        title: 'Node 2',
        order: 2,
        prerequisites: ['n1'],
        videos: [
          { videoId: 'v3', title: 'V3', duration: 1000, watchTime: 0, completed: false },
        ],
      },
    ];

    const lockedResult = applyLockingRules(nodes);
    expect(lockedResult[0].isLocked).toBe(false);
    expect(lockedResult[0].videos[0].locked).toBe(false); // completed
    expect(lockedResult[0].videos[1].locked).toBe(false); // unlocked because v1 completed
    expect(lockedResult[0].completionPercent).toBe(60); // (100 + 20) / 2
    expect(lockedResult[1].isLocked).toBe(true); // Node 1 < 80%
    expect(lockedResult[1].videos[0].locked).toBe(true);

    // Admin override unlocks Node 2
    const overrideResult = applyLockingRules(nodes, {
      manualUnlockedNodeIds: new Set(['n2']),
    });
    expect(overrideResult[1].isLocked).toBe(false);
    expect(overrideResult[1].videos[0].locked).toBe(false);

    // Exam locking locks everything unless admin override
    const examLockedResult = applyLockingRules(nodes, { examLocked: true });
    expect(examLockedResult[0].isLocked).toBe(true);
    expect(examLockedResult[0].videos[0].locked).toBe(true);
  });
});

describe('Roadmap API & Full Watch -> Complete -> Unlock Integration', () => {
  let tmpDir: string;
  let db: DatabaseSync;
  let jeeUser: any;
  let adminUser: any;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'technoedu-roadmap-'));
    const dbPath = path.join(tmpDir, 'test.db');
    db = new DatabaseSync(dbPath);
    initDatabase(db);

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO users (id, full_name, email, password_hash, salt, role, is_verified, created_at, updated_at)
       VALUES ('u-jee', 'JEE Student', 'jee@example.com', 'hash', 'salt', 'student', 1, ?, ?)`
    ).run(now, now);
    db.prepare(
      `INSERT INTO users (id, full_name, email, password_hash, salt, role, is_verified, created_at, updated_at)
       VALUES ('u-admin', 'Admin User', 'admin@example.com', 'hash', 'salt', 'admin', 1, ?, ?)`
    ).run(now, now);

    jeeUser = {
      id: 'u-jee',
      role: 'student',
      learningProfile: { active_course_id: 'jee-main', primary_course_id: 'jee-main' },
      enrollments: [{ course_id: 'jee-main' }],
    };

    adminUser = {
      id: 'u-admin',
      role: 'admin',
      learningProfile: { active_course_id: 'jee-main', primary_course_id: 'jee-main' },
      enrollments: [],
    };
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const callApi = async ({
    method,
    url,
    body = null,
    user = jeeUser,
  }: {
    method: string;
    url: string;
    body?: any;
    user?: any;
  }) => {
    const req = { method, url, headers: {} };
    const res = createMockRes();
    const urlObj = new URL(url, 'http://localhost:3000');
    await handleRoadmapRoutes({
      req,
      res,
      pathname: urlObj.pathname,
      urlObj,
      db,
      sendJson,
      parseJsonBody: async () => body || {},
      requireAuth: () => user,
      getOptionalUser: () => user,
    });
    return { status: res.statusCode, json: JSON.parse(res.body || '{}') };
  };

  it('deduplicates videos across topics during upsert', () => {
    const res = upsertYouTubeVideos(db, [
      {
        id: 'dup_vid_1',
        title: 'Thermo Lecture',
        thumbnailUrl: 'https://i.ytimg.com/vi/dup_vid_1/hqdefault.jpg',
        channelTitle: 'NPTEL',
        durationSeconds: 1800,
        examIds: ['jee-main'],
        topicIds: ['thermodynamics'],
        roadmapNodeIds: ['jee-phy-thermo'],
      },
      {
        id: 'dup_vid_1',
        title: 'Thermo Lecture',
        thumbnailUrl: 'https://i.ytimg.com/vi/dup_vid_1/hqdefault.jpg',
        channelTitle: 'NPTEL',
        durationSeconds: 1800,
        examIds: ['neet-ug'],
        topicIds: ['ktg'],
        roadmapNodeIds: ['neet-lvl-4'],
      },
    ]);
    expect(res.inserted).toBe(1);
    expect(res.updated).toBe(1);
    const row: any = db.prepare('SELECT exam_ids, roadmap_node_ids FROM youtube_videos WHERE id = ?').get('dup_vid_1');
    expect(JSON.parse(row.exam_ids)).toEqual(['jee-main', 'neet-ug']);
    expect(JSON.parse(row.roadmap_node_ids)).toEqual(['jee-phy-thermo', 'neet-lvl-4']);
  });

  it('completes a video via heartbeat (>=90%), unlocks the next video, and unlocks next node at >=80%', async () => {
    // 1. Load JEE roadmap
    const rmRes = await callApi({ method: 'GET', url: '/api/roadmap/jee-main' });
    expect(rmRes.status).toBe(200);
    const roadmap = rmRes.json.roadmap;
    expect(roadmap.examId).toBe('jee-main');
    expect(roadmap.examLocked).toBe(false);

    const node1 = roadmap.nodes[0];
    const node2 = roadmap.nodes[1];
    expect(node1.isLocked).toBe(false);
    expect(node2.isLocked).toBe(true);
    expect(node1.videos.length).toBeGreaterThanOrEqual(2);
    expect(node1.videos[0].locked).toBe(false);
    expect(node1.videos[1].locked).toBe(true);

    // 2. Trying to send heartbeat for locked video 2 is rejected with 403
    const lockedAttempt = await callApi({
      method: 'POST',
      url: '/api/roadmap/video/heartbeat',
      body: {
        videoId: node1.videos[1].videoId,
        roadmapId: 'jee-main',
        nodeId: node1.id,
        watchTimeSeconds: 120,
      },
    });
    expect(lockedAttempt.status).toBe(403);

    // 3. Send heartbeat at >=90% of video 1 -> auto-completes video 1 and unlocks video 2
    const dur1 = node1.videos[0].duration || 1000;
    const hbRes = await callApi({
      method: 'POST',
      url: '/api/roadmap/video/heartbeat',
      body: {
        videoId: node1.videos[0].videoId,
        roadmapId: 'jee-main',
        nodeId: node1.id,
        watchTimeSeconds: Math.ceil(dur1 * 0.92),
        lastPositionSeconds: Math.ceil(dur1 * 0.92),
        durationSeconds: dur1,
      },
    });
    expect(hbRes.status).toBe(200);
    expect(hbRes.json.progress.completed).toBe(true);
    expect(hbRes.json.nextVideo.videoId).toBe(node1.videos[1].videoId);

    // 4. Complete remaining videos in node 1 to reach >=80% and unlock node 2
    for (let i = 1; i < node1.videos.length; i++) {
      const v = node1.videos[i];
      const compRes = await callApi({
        method: 'POST',
        url: '/api/roadmap/video/complete',
        body: {
          videoId: v.videoId,
          roadmapId: 'jee-main',
          nodeId: node1.id,
          durationSeconds: v.duration || 1000,
        },
      });
      expect(compRes.status).toBe(200);
    }

    // 5. Verify persistence across fresh roadmap fetch
    const refreshed = getEnrichedRoadmap(db, 'jee-main', jeeUser);
    expect(refreshed?.nodes[0].completed).toBe(true);
    expect(refreshed?.nodes[0].completionPercent).toBeGreaterThanOrEqual(80);
    expect(refreshed?.nodes[1].isLocked).toBe(false);
    expect(refreshed?.nodes[1].videos[0].locked).toBe(false);

    const nextInfo = getNextUnlockedVideo(db, 'jee-main', jeeUser);
    expect(nextInfo?.node?.id).toBe(node2.id);
    expect(nextInfo?.video?.locked).toBe(false);
    expect(nextInfo?.video?.completed).toBe(false);
    expect(node2.videos.some((v: any) => v.videoId === nextInfo?.video?.videoId)).toBe(true);
  });

  it('enforces cross-exam isolation and supports admin manual unlock', async () => {
    // Student enrolled only in jee-main cannot access/mutate ugc-net
    const ugcRes = await callApi({ method: 'GET', url: '/api/roadmap/ugc-net' });
    expect(ugcRes.status).toBe(200);
    expect(ugcRes.json.roadmap.examLocked).toBe(true);

    const mutateRes = await callApi({
      method: 'POST',
      url: '/api/roadmap/video/complete',
      body: { videoId: 'iz6jdPJQB9c', roadmapId: 'ugc-net', nodeId: 'ugc-lvl-1' },
    });
    expect(mutateRes.status).toBe(403);

    // Admin unlocks node 3 for jeeUser
    const unlockRes = await callApi({
      method: 'POST',
      url: '/api/roadmap/admin/unlock',
      user: adminUser,
      body: { userId: 'u-jee', roadmapId: 'jee-main', nodeId: 'jee-lvl-3' },
    });
    expect(unlockRes.status).toBe(200);

    const jeeRm = getEnrichedRoadmap(db, 'jee-main', jeeUser);
    expect(jeeRm?.nodes[2].isLocked).toBe(false);
  });

  it('supports search and direct processVideoHeartbeat/markVideoComplete helpers', () => {
    const searchRes = processVideoHeartbeat(db, {
      userId: 'u-jee',
      videoId: 'WUvTyaaNkzM',
      roadmapId: 'jee-main',
      nodeId: 'jee-lvl-1',
      watchTimeSeconds: 300,
      lastPositionSeconds: 300,
      durationSeconds: 1000,
    });
    expect(searchRes.percent).toBe(30);
    expect(searchRes.completed).toBe(false);

    const comp = markVideoComplete(db, {
      userId: 'u-jee',
      videoId: 'WUvTyaaNkzM',
      roadmapId: 'jee-main',
      nodeId: 'jee-lvl-1',
      durationSeconds: 1000,
    });
    expect(comp.completed).toBe(true);
    expect(comp.percent).toBe(100);
    adminUnlockNode(db, { userId: 'u-jee', roadmapId: 'jee-main', nodeId: 'jee-lvl-4' });
  });
});

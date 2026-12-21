import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import {
  applyLockingRules,
  calculateVideoPercent,
  getUserNodeProgressMap,
  getUserVideoProgressMap,
} from './progress.mjs';
import {
  formatDuration,
  getChannelAuthority,
  hydrateVideoRow,
  parseDisplayDuration,
  searchStoredVideos,
  seedCuratedVideosIfEmpty,
} from './youtube.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

let cachedBaseCatalog = null;

function loadTsModule(relativePath) {
  const fullPath = path.resolve(ROOT_DIR, relativePath);
  if (!fs.existsSync(fullPath)) return {};
  const source = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  const script = new vm.Script(
    `(function(exports, module) {\n${transpiled.outputText}\n})`,
    { filename: fullPath }
  );
  const fn = script.runInThisContext();
  fn(mod.exports, mod);
  return mod.exports;
}

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'node';
}

function inferSubjectId(examId, topicText) {
  const t = String(topicText || '').toLowerCase();
  if (examId === 'jee-main') {
    if (t.includes('physics') || t.includes('electro') || t.includes('rotation') || t.includes('thermo') || t.includes('mechanics')) {
      return 'jee-phy';
    }
    if (t.includes('chem') || t.includes('equilibrium') || t.includes('crystal')) return 'jee-chem';
    return 'jee-math';
  }
  if (examId === 'neet-ug') {
    if (t.includes('physics') || t.includes('mechanics') || t.includes('electro')) return 'neet-phy';
    if (t.includes('chem') || t.includes('organic')) return 'neet-chem';
    return 'neet-bio';
  }
  if (examId === 'ugc-net') {
    if (t.includes('paper 2') || t.includes('cs') || t.includes('commerce')) return 'ugc-p2-cs';
    return 'ugc-p1';
  }
  if (examId === 'gate') {
    if (t.includes('linear algebra') || t.includes('math')) return 'gate-math';
    return 'gate-cs';
  }
  if (examId === 'upsc-cse') {
    if (t.includes('polity') || t.includes('parliament') || t.includes('constitution')) return 'upsc-polity';
    if (t.includes('history')) return 'upsc-history';
    if (t.includes('geo') || t.includes('monsoon')) return 'upsc-geo';
    return 'upsc-econ';
  }
  return `${examId}-core`;
}

/**
 * Builds the full base catalog of exam roadmaps from:
 * 1. src/data/roadmapData.ts (curated flagship roadmaps)
 * 2. courses table + src/data/examsData.ts (dynamic roadmaps for all other exams)
 */
export function loadRoadmapCatalog(db = null) {
  if (!cachedBaseCatalog) {
    const catalog = {};
    const { EXAM_ROADMAPS } = loadTsModule('src/data/roadmapData.ts');
    const { examsData } = loadTsModule('src/data/examsData.ts');

    // 1. Flagship roadmaps from roadmapData.ts
    for (const [key, rm] of Object.entries(EXAM_ROADMAPS || {})) {
      const examId = rm.courseId || key;
      const nodes = (rm.levels || []).map((lvl, idx) => ({
        id: lvl.id,
        title: lvl.title,
        description: lvl.description,
        topic: lvl.topic,
        subjectId: inferSubjectId(examId, lvl.topic),
        difficulty: lvl.difficulty,
        order: lvl.levelNumber ?? idx + 1,
        estimatedHours: Number(((lvl.estimatedMinutes || 60) / 60).toFixed(1)),
        xpReward: lvl.xpReward || 100,
        prerequisites: idx > 0 ? [rm.levels[idx - 1].id] : [],
        fallbackVideos: (lvl.videos || []).map((v, vIdx) => ({
          videoId: v.youtubeId || v.id,
          legacyId: v.id,
          title: v.title,
          thumbnail: `https://i.ytimg.com/vi/${v.youtubeId || v.id}/hqdefault.jpg`,
          duration: parseDisplayDuration(v.duration) || 900,
          channel: v.channel || 'Educational Channel',
          order: vIdx + 1,
          keyTakeaway: v.keyTakeaway || '',
          qualityScore: getChannelAuthority(v.channel),
        })),
        resources: [
          {
            id: `${lvl.id}-basic-notes`,
            title: `${lvl.title} — Core Concept Notes`,
            type: 'notes',
            summary: lvl.basicNotes?.summary || '',
            keyPoints: lvl.basicNotes?.keyPoints || [],
          },
          ...(lvl.advancedNotes
            ? [
                {
                  id: `${lvl.id}-adv-notes`,
                  title: lvl.advancedNotes.title,
                  type: 'advanced_notes',
                  summary: lvl.advancedNotes.strategy,
                  keyPoints: lvl.advancedNotes.highYieldInsights || [],
                  pyqTip: lvl.advancedNotes.pyqTip,
                },
              ]
            : []),
        ],
        quiz: lvl.quiz || [],
      }));

      // Add Thermodynamics node for JEE Main so Physics Thermodynamics is explicitly navigable
      if (examId === 'jee-main' && !nodes.some((n) => n.id === 'jee-phy-thermo')) {
        nodes.push({
          id: 'jee-phy-thermo',
          title: 'Thermodynamics & Kinetic Theory of Gases',
          description:
            'Master First & Second Laws of Thermodynamics, Carnot efficiency, Cp/Cv relations, and cyclic PV diagrams.',
          topic: 'Physics: Thermodynamics',
          subjectId: 'jee-phy',
          difficulty: 'Advanced',
          order: nodes.length + 1,
          estimatedHours: 2.5,
          xpReward: 300,
          prerequisites: ['jee-lvl-4'],
          fallbackVideos: [],
          resources: [
            {
              id: 'jee-phy-thermo-notes',
              title: 'Thermodynamics Laws & Formula Matrix',
              type: 'notes',
              summary: 'Sign conventions (Physics vs Chemistry), reversible vs irreversible work, and Carnot theorem.',
              keyPoints: [
                'First Law: ΔQ = ΔU + W; ΔU = nCvΔT for any process of an ideal gas.',
                'Mayer relation: Cp - Cv = R; adiabatic process PV^γ = constant.',
                'Carnot efficiency η = 1 - T_cold / T_hot (Kelvin scale).',
              ],
            },
          ],
          quiz: [],
        });
      }

      catalog[examId] = {
        examId,
        courseName: rm.courseName,
        shortCode: rm.shortCode,
        tagline: rm.tagline,
        topics: rm.topics || [],
        nodes,
      };
    }

    // 2. Additional exams from examsData.ts (CUET, CAT, SSC, CLAT, GRE, etc.)
    const aliasMap = {
      upsc: 'upsc-cse',
      'ugc-net': 'ugc-net',
      neet: 'neet-ug',
      'neet-ug': 'neet-ug',
      jee: 'jee-main',
      'jee-main': 'jee-main',
      gate: 'gate',
    };

    for (const ex of examsData || []) {
      const canonicalId = aliasMap[ex.id] || ex.id;
      if (catalog[canonicalId]) continue;
      const topics = ex.popularTopics || ex.syllabusHighlights || [ex.name];
      const nodes = topics.slice(0, 5).map((topic, idx) => {
        const nodeId = `${canonicalId}-lvl-${idx + 1}`;
        return {
          id: nodeId,
          title: topic,
          description: `Structured video roadmap for ${ex.shortCode || ex.name}: ${topic}.`,
          topic,
          subjectId: `${canonicalId}-${slugify(topic)}`,
          difficulty: idx === 0 ? 'Foundation' : idx < 3 ? 'Core' : 'Advanced',
          order: idx + 1,
          estimatedHours: 1.5,
          xpReward: (idx + 1) * 100,
          prerequisites: idx > 0 ? [`${canonicalId}-lvl-${idx}`] : [],
          fallbackVideos: [],
          resources: (ex.openSourcePlatforms || []).slice(0, 2).map((p, pIdx) => ({
            id: `${nodeId}-res-${pIdx}`,
            title: p.name,
            type: 'external',
            summary: p.description,
            url: p.url,
          })),
          quiz: [],
        };
      });

      catalog[canonicalId] = {
        examId: canonicalId,
        courseName: ex.name,
        shortCode: ex.shortCode || ex.id.toUpperCase(),
        tagline: ex.description || `Complete step-by-step roadmap for ${ex.name}`,
        topics,
        nodes,
      };
    }

    // 3. Ensure canonical DB courses like cuet & comp-sci exist in catalog
    if (!catalog['cuet']) {
      catalog['cuet'] = {
        examId: 'cuet',
        courseName: 'CUET UG/PG',
        shortCode: 'CUET',
        tagline: 'Central University Entrance Test roadmap for General Test, English, and Domain Subjects',
        topics: ['General Test: Quantitative & Logical Reasoning', 'Language & Reading Comprehension'],
        nodes: [
          {
            id: 'cuet-lvl-1',
            title: 'General Test: Quantitative & Logical Reasoning',
            description: 'Percentages, Ratios, Data Interpretation, and Analytical Syllogisms.',
            topic: 'Quantitative Aptitude',
            subjectId: 'cuet-gt',
            difficulty: 'Foundation',
            order: 1,
            estimatedHours: 1.5,
            xpReward: 100,
            prerequisites: [],
            fallbackVideos: [],
            resources: [],
            quiz: [],
          },
          {
            id: 'cuet-lvl-2',
            title: 'Language & Reading Comprehension Mastery',
            description: 'Critical reading passages, grammar rules, and verbal ability.',
            topic: 'Reading Comprehension',
            subjectId: 'cuet-eng',
            difficulty: 'Core',
            order: 2,
            estimatedHours: 1.5,
            xpReward: 150,
            prerequisites: ['cuet-lvl-1'],
            fallbackVideos: [],
            resources: [],
            quiz: [],
          },
        ],
      };
    }

    if (!catalog['comp-sci']) {
      catalog['comp-sci'] = {
        examId: 'comp-sci',
        courseName: 'Computer Science & AI',
        shortCode: 'CS & AI',
        tagline: 'University-grade CS curriculum from Algorithms to Deep Learning',
        topics: ['Algorithms & Data Structures', 'Neural Networks & AI'],
        nodes: [
          {
            id: 'cs-lvl-1',
            title: 'Algorithms & Data Structures Foundations',
            description: 'MIT 6.006 & NPTEL algorithmic design, trees, graphs, and complexity.',
            topic: 'Algorithms & Data Structures',
            subjectId: 'cs-algo',
            difficulty: 'Foundation',
            order: 1,
            estimatedHours: 2.0,
            xpReward: 150,
            prerequisites: [],
            fallbackVideos: [],
            resources: [],
            quiz: [],
          },
          {
            id: 'cs-lvl-2',
            title: 'Neural Networks & Deep Learning Foundations',
            description: 'Perceptrons, gradient descent, backpropagation, and representation learning.',
            topic: 'Artificial Intelligence',
            subjectId: 'cs-ai',
            difficulty: 'Applied',
            order: 2,
            estimatedHours: 2.0,
            xpReward: 200,
            prerequisites: ['cs-lvl-1'],
            fallbackVideos: [],
            resources: [],
            quiz: [],
          },
        ],
      };
    }

    cachedBaseCatalog = catalog;
  }

  return cachedBaseCatalog;
}

/**
 * Maps videos from `youtube_videos` table to a roadmap node (3-5 videos per node),
 * merging direct `roadmap_node_ids` matches, exam/topic tag matches, and fallback videos.
 */
export function resolveVideosForNode(db, examId, node, allDbVideos = null) {
  const dbVideos =
    allDbVideos ||
    db.prepare('SELECT * FROM youtube_videos ORDER BY quality_score DESC, view_count DESC').all().map(hydrateVideoRow);

  const selected = new Map();

  // 1. Direct node ID mapping
  for (const v of dbVideos) {
    if (v.roadmapNodeIds.includes(node.id)) {
      selected.set(v.id, v);
    }
  }

  // 2. Fallback videos originally embedded on the node in roadmapData.ts
  for (const fv of node.fallbackVideos || []) {
    if (!selected.has(fv.videoId)) {
      selected.set(fv.videoId, {
        id: fv.videoId,
        title: fv.title,
        description: fv.keyTakeaway || '',
        thumbnailUrl: fv.thumbnail,
        channelTitle: fv.channel,
        durationSeconds: fv.duration,
        viewCount: 250000,
        likeCount: 8000,
        qualityScore: fv.qualityScore || 0.75,
        topicTags: [slugify(node.topic)],
        examIds: [examId],
        subjectIds: [node.subjectId].filter(Boolean),
        topicIds: [slugify(node.topic)],
        roadmapNodeIds: [node.id],
      });
    }
  }

  // 3. Topic/keyword similarity fill up to 3-5 videos if needed
  if (selected.size < 3) {
    const nodeTokens = `${node.title} ${node.topic} ${node.description}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2);

    const scored = [];
    for (const v of dbVideos) {
      if (selected.has(v.id)) continue;
      const examMatch = v.examIds.includes(examId) ? 1.0 : 0.2;
      const haystack = `${v.title} ${v.description} ${v.topicTags.join(' ')} ${v.topicIds.join(' ')}`.toLowerCase();
      let tokenHits = 0;
      for (const tok of nodeTokens) {
        if (haystack.includes(tok)) tokenHits++;
      }
      if (tokenHits > 0) {
        scored.push({
          video: v,
          score: examMatch + (tokenHits / Math.max(1, nodeTokens.length)) + (v.qualityScore || 0.5),
        });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    for (const item of scored) {
      if (selected.size >= 5) break;
      selected.set(item.video.id, item.video);
    }
  }

  // 4. Final fallback to top-quality foundational lectures so every node always has >= 3 videos
  if (selected.size < 3) {
    for (const v of dbVideos) {
      if (selected.size >= 3) break;
      if (!selected.has(v.id)) {
        selected.set(v.id, v);
      }
    }
  }

  return Array.from(selected.values())
    .slice(0, 5)
    .map((v, idx) => ({
      videoId: v.id,
      title: v.title,
      description: v.description || '',
      thumbnail: v.thumbnailUrl || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
      duration: Number(v.durationSeconds || 0),
      durationFormatted: formatDuration(v.durationSeconds || 0),
      channel: v.channelTitle || 'Educational Channel',
      viewCount: Number(v.viewCount || 0),
      likeCount: Number(v.likeCount || 0),
      qualityScore: Number(v.qualityScore || 0.5),
      order: idx + 1,
      watchTime: 0,
      completed: false,
      lastPositionSeconds: 0,
      lastWatchedAt: null,
      locked: false,
    }));
}

/**
 * Checks whether the user is enrolled in the target exam.
 */
export function isUserEnrolledInExam(user, examId) {
  if (!user) return true; // Guest preview mode if unauthenticated helper call
  if (user.role === 'admin') return true;
  const enrollments = user.enrollments || [];
  if (enrollments.length === 0) return false;
  return enrollments.some((e) => (e.course_id || e.courseId) === examId);
}

/**
 * Builds the complete enriched roadmap tree with user progress and locking state.
 */
export function getEnrichedRoadmap(db, examId, user = null, { enforceEnrollmentLock = true } = {}) {
  seedCuratedVideosIfEmpty(db);
  const catalog = loadRoadmapCatalog(db);
  const baseRoadmap = catalog[examId];
  if (!baseRoadmap) return null;

  const allDbVideos = db
    .prepare('SELECT * FROM youtube_videos ORDER BY quality_score DESC, view_count DESC')
    .all()
    .map(hydrateVideoRow);

  const userId = user?.id || null;
  const videoProgMap = getUserVideoProgressMap(db, userId);
  const nodeProgMap = getUserNodeProgressMap(db, userId, examId);
  const manualUnlockedNodeIds = new Set();

  for (const [nId, row] of nodeProgMap.entries()) {
    if (row.manual_unlocked) manualUnlockedNodeIds.add(nId);
  }

  const rawNodes = baseRoadmap.nodes.map((node) => {
    const videos = resolveVideosForNode(db, examId, node, allDbVideos).map((v) => {
      const vp = videoProgMap.get(v.videoId);
      return {
        ...v,
        watchTime: Number(vp?.watch_time_seconds || 0),
        completed: Boolean(vp?.completed),
        lastPositionSeconds: Number(vp?.last_position_seconds || 0),
        lastWatchedAt: vp?.last_watched_at || null,
      };
    });

    const np = nodeProgMap.get(node.id);

    return {
      id: node.id,
      title: node.title,
      description: node.description,
      topic: node.topic,
      subjectId: node.subjectId,
      difficulty: node.difficulty,
      order: node.order,
      estimatedHours: node.estimatedHours,
      xpReward: node.xpReward,
      prerequisites: node.prerequisites,
      resources: node.resources,
      quiz: node.quiz,
      videos,
      completed: Boolean(np?.completed),
    };
  });

  const examLocked = enforceEnrollmentLock && user ? !isUserEnrolledInExam(user, examId) : false;
  const nodes = applyLockingRules(rawNodes, { examLocked, manualUnlockedNodeIds });

  const totalVideos = nodes.reduce((acc, n) => acc + n.videos.length, 0);
  const completedVideos = nodes.reduce(
    (acc, n) => acc + n.videos.filter((v) => v.completed).length,
    0
  );
  const completedNodes = nodes.filter((n) => n.completed).length;
  const overallCompletionPercent =
    nodes.length > 0
      ? Math.round(nodes.reduce((acc, n) => acc + n.completionPercent, 0) / nodes.length)
      : 0;
  const totalSeconds = nodes.reduce(
    (acc, n) => acc + n.videos.reduce((va, v) => va + (v.duration || 0), 0),
    0
  );
  const watchedSeconds = nodes.reduce(
    (acc, n) =>
      acc +
      n.videos.reduce(
        (va, v) => va + Math.min(v.duration || 0, v.completed ? v.duration || 0 : v.watchTime || 0),
        0
      ),
    0
  );
  const remainingHours = Number((Math.max(0, totalSeconds - watchedSeconds) / 3600).toFixed(1));

  return {
    examId: baseRoadmap.examId,
    courseName: baseRoadmap.courseName,
    shortCode: baseRoadmap.shortCode,
    tagline: baseRoadmap.tagline,
    topics: baseRoadmap.topics,
    examLocked,
    isEnrolled: !examLocked,
    overallCompletionPercent,
    totalNodes: nodes.length,
    completedNodes,
    totalVideos,
    completedVideos,
    remainingHours,
    nodes,
  };
}

/**
 * Returns the next unlocked incomplete video across a roadmap.
 */
export function getNextUnlockedVideo(db, examId, user = null) {
  const roadmap = getEnrichedRoadmap(db, examId, user);
  if (!roadmap) return null;
  if (roadmap.examLocked) {
    return { examLocked: true, video: null, node: null };
  }

  for (const node of roadmap.nodes) {
    if (node.isLocked) continue;
    for (const video of node.videos) {
      if (!video.locked && !video.completed) {
        return {
          examLocked: false,
          node: {
            id: node.id,
            title: node.title,
            order: node.order,
            completionPercent: node.completionPercent,
          },
          video,
        };
      }
    }
  }

  // Fallback to first video if everything is complete
  const firstNode = roadmap.nodes[0];
  const firstVideo = firstNode?.videos?.[0] || null;
  return {
    examLocked: false,
    allCompleted: roadmap.completedVideos === roadmap.totalVideos && roadmap.totalVideos > 0,
    node: firstNode
      ? {
          id: firstNode.id,
          title: firstNode.title,
          order: firstNode.order,
          completionPercent: firstNode.completionPercent,
        }
      : null,
    video: firstVideo,
  };
}

/**
 * Lists all exams that have roadmaps with user enrollment & progress summary.
 */
export function listExamsWithRoadmaps(db, user = null) {
  seedCuratedVideosIfEmpty(db);
  const catalog = loadRoadmapCatalog(db);
  const userId = user?.id || null;
  const nodeProgMap = getUserNodeProgressMap(db, userId);

  const hasExplicitEnrollments =
    Boolean(user) &&
    user.role !== 'admin' &&
    Array.isArray(user.enrollments) &&
    user.enrollments.length > 0;

  return Object.values(catalog)
    .filter((rm) => !hasExplicitEnrollments || isUserEnrolledInExam(user, rm.examId))
    .map((rm) => {
    const enrolled = user ? isUserEnrolledInExam(user, rm.examId) : true;
    const completedNodes = rm.nodes.filter((n) => Boolean(nodeProgMap.get(n.id)?.completed)).length;
    const avgPct =
      rm.nodes.length > 0
        ? Math.round(
            rm.nodes.reduce(
              (acc, n) => acc + Number(nodeProgMap.get(n.id)?.completion_percent || 0),
              0
            ) / rm.nodes.length
          )
        : 0;

    return {
      examId: rm.examId,
      courseName: rm.courseName,
      shortCode: rm.shortCode,
      tagline: rm.tagline,
      nodeCount: rm.nodes.length,
      completedNodes,
      completionPercent: avgPct,
      isEnrolled: enrolled,
      topics: rm.topics,
    };
  });
}

/**
 * Searches roadmap videos across SQLite `youtube_videos` and enriches with RAG chunks if available.
 */
export function searchRoadmapVideos(db, { query = '', examId = '', subjectId = '', limit = 20 } = {}) {
  seedCuratedVideosIfEmpty(db);
  const videos = searchStoredVideos(db, { query, examId, subjectId, limit });
  return videos.map((v) => ({
    ...v,
    durationFormatted: formatDuration(v.durationSeconds),
  }));
}

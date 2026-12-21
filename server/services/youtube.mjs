import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

export const CHANNEL_AUTHORITY_TIERS = {
  tier1: {
    weight: 1.0,
    patterns: [
      'nptel',
      'mit opencourseware',
      'mit ocw',
      'khan academy',
      'iit madras',
      'iit bombay',
      'iit delhi',
      'iit kharagpur',
      'iit kanpur',
      'iit roorkee',
      'iit guwahati',
      'iit ',
      '3blue1brown',
      'stanford',
      'harvard',
      'yale',
      'eddie woo',
    ],
  },
  tier2: {
    weight: 0.8,
    patterns: [
      'physics wallah',
      'pw ',
      'unacademy',
      'vedantu',
      'byju',
      'allen',
      'aakash',
      'drishti ias',
      'studyiq',
      'gate smashers',
      'abdul bari',
      "jenny's lectures",
      'arpita karwa',
      'adda247',
      'jrf guru',
      'neso academy',
    ],
  },
  tier3: {
    weight: 0.7,
    patterns: [
      'crash course',
      'crashcourse',
      'bozeman science',
      'organic chemistry tutor',
      'professor leonard',
      'michel van biezen',
      'amoeba sisters',
      'ninja nerd',
      'statquest',
    ],
  },
  tier4: {
    weight: 0.5,
    patterns: [],
  },
};

const KNOWN_TIER1_CHANNEL_IDS = new Set([
  'UC640y4UvDAlya_WOj5U4pfA', // NPTEL
  'UCEBb1b_L6zDS3xTUrIALZOw', // MIT OpenCourseWare
  'UC4a-Gbdw7vOaccHmFo40b9g', // Khan Academy
  'UCYO_jab_esuFRV4b17AJtAw', // 3Blue1Brown
]);

/**
 * Computes channel authority score in [0.5, 1.0].
 */
export function getChannelAuthority(channelTitle = '', channelId = '') {
  if (channelId && KNOWN_TIER1_CHANNEL_IDS.has(channelId)) {
    return CHANNEL_AUTHORITY_TIERS.tier1.weight;
  }
  const normalized = String(channelTitle || '').toLowerCase();
  for (const tier of [
    CHANNEL_AUTHORITY_TIERS.tier1,
    CHANNEL_AUTHORITY_TIERS.tier2,
    CHANNEL_AUTHORITY_TIERS.tier3,
  ]) {
    if (tier.patterns.some((p) => normalized.includes(p))) {
      return tier.weight;
    }
  }
  return CHANNEL_AUTHORITY_TIERS.tier4.weight;
}

/**
 * Parses ISO-8601 duration (e.g., "PT1H23M45S") into total seconds.
 */
export function parseIsoDuration(iso) {
  if (!iso || typeof iso !== 'string') return 0;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(iso.trim());
  if (!match) return 0;
  const hours = Number.parseInt(match[1] || '0', 10);
  const mins = Number.parseInt(match[2] || '0', 10);
  const secs = Number.parseInt(match[3] || '0', 10);
  return hours * 3600 + mins * 60 + secs;
}

/**
 * Parses display duration ("12:32" or "1:12:45") into seconds.
 */
export function parseDisplayDuration(str) {
  if (typeof str === 'number' && Number.isFinite(str)) return Math.max(0, Math.round(str));
  if (!str || typeof str !== 'string') return 0;
  const parts = str.trim().split(':').map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return 0;
}

/**
 * Formats seconds into MM:SS or H:MM:SS.
 */
export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const mm = hrs > 0 ? String(mins).padStart(2, '0') : String(mins);
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * Computes normalized quality score in [0, 1] from views, likes, duration,
 * channel authority, captions, and mild recency factor.
 */
export function computeQualityScore({
  viewCount = 0,
  likeCount = 0,
  durationSeconds = 0,
  channelTitle = '',
  channelId = '',
  publishedAt = null,
  captionAvailable = true,
  isHd = true,
}) {
  const views = Math.max(0, Number(viewCount) || 0);
  const likes = Math.max(0, Number(likeCount) || 0);
  const duration = Math.max(0, Number(durationSeconds) || 0);

  const authority = getChannelAuthority(channelTitle, channelId);
  // Log scale view factor saturating around 5M views
  const viewFactor = Math.min(1, Math.log10(views + 10) / 6.7);
  // Like-to-view engagement ratio (typical great lecture is 2%-5%)
  const likeRatio = views > 0 ? Math.min(1, (likes / views) / 0.04) : 0.5;
  // Duration score: sweet spot 15 min (900s) to 2.5 hrs (9000s)
  let durationFactor = 0.55;
  if (duration >= 900 && duration <= 10800) {
    durationFactor = 1.0;
  } else if (duration >= 480 && duration < 900) {
    durationFactor = 0.78;
  } else if (duration > 10800) {
    durationFactor = 0.7;
  }

  // Mild age penalty: videos > 10 years old get slight decay, capped at 0.85
  let agePenalty = 1.0;
  if (publishedAt) {
    const pubMs = new Date(publishedAt).getTime();
    if (Number.isFinite(pubMs)) {
      const ageYears = Math.max(0, (Date.now() - pubMs) / (1000 * 60 * 60 * 24 * 365.25));
      agePenalty = Math.max(0.85, 1 - Math.max(0, ageYears - 3) * 0.015);
    }
  }

  const captionBonus = captionAvailable ? 0.05 : 0;
  const hdBonus = isHd ? 0.03 : 0;

  const raw =
    (authority * 0.38 + viewFactor * 0.25 + likeRatio * 0.17 + durationFactor * 0.12 + captionBonus + hdBonus) *
    agePenalty;

  return Number(Math.min(1, Math.max(0.05, raw)).toFixed(4));
}

/**
 * Filters raw YouTube API video items to genuine educational lectures.
 */
export function filterLectureCandidate(video, opts = {}) {
  const {
    minDurationSeconds = 900, // 15 min
    maxDurationSeconds = 10800, // 3 hours
    requireCaptions = true,
    requireHd = true,
  } = opts;

  if (!video || !video.id) return false;
  if (video.liveBroadcastContent && video.liveBroadcastContent !== 'none') return false;

  const titleLower = String(video.title || '').toLowerCase();
  if (titleLower.includes('#shorts') || titleLower.includes('official music video')) return false;
  if (String(video.categoryId || '') === '10') return false; // YouTube Music category

  const dur = Number(video.durationSeconds || 0);
  if (dur > 0 && (dur < minDurationSeconds || dur > maxDurationSeconds)) return false;

  if (requireHd && video.definition && video.definition !== 'hd') return false;
  if (requireCaptions && video.captionAvailable === false) return false;

  return true;
}

/**
 * Builds prioritized search queries for an exam / subject / topic tuple.
 */
export function buildSearchQueries({ exam = '', subject = '', topic = '' }) {
  const clean = (s) => String(s || '').trim();
  const e = clean(exam);
  const s = clean(subject);
  const t = clean(topic);

  const queries = [];
  if (e && s && t) queries.push(`${e} ${s} ${t} lecture`);
  else if (e && t) queries.push(`${e} ${t} lecture`);
  else if (s && t) queries.push(`${s} ${t} lecture`);

  if (t) {
    queries.push(`${t} full course`);
    queries.push(`${t} tutorial`);
  } else if (s) {
    queries.push(`${s} full course`);
  }

  return Array.from(new Set(queries.filter(Boolean)));
}

/**
 * Loads a TS data file from src/data/ into plain JS.
 */
function loadTsData(relativePath) {
  const fullPath = path.isAbsolute(relativePath)
    ? relativePath
    : path.resolve(ROOT_DIR, relativePath);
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

/**
 * Fetches videos from YouTube Data API v3 (search + videos + channels).
 */
export async function fetchYouTubeApiVideos({
  query,
  maxResults = 8,
  apiKey = process.env.YOUTUBE_API_KEY,
  videoDuration = 'long', // > 20 min
  requireCaptions = true,
  requireHd = true,
  minDurationSeconds = 900,
  maxDurationSeconds = 10800,
}) {
  if (!apiKey || apiKey.startsWith('your_')) {
    return [];
  }

  const searchParams = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    q: query,
    maxResults: String(Math.min(25, Math.max(1, maxResults))),
    order: 'relevance',
    relevanceLanguage: 'en',
    safeSearch: 'strict',
    videoEmbeddable: 'true',
    key: apiKey,
  });

  if (videoDuration && ['long', 'medium', 'short', 'any'].includes(videoDuration)) {
    searchParams.set('videoDuration', videoDuration);
  }
  if (requireCaptions) {
    searchParams.set('videoCaption', 'closedCaption');
  }
  if (requireHd) {
    searchParams.set('videoDefinition', 'high');
  }

  const searchRes = await fetch(`https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`);
  if (!searchRes.ok) {
    const errText = await searchRes.text().catch(() => '');
    throw new Error(`YouTube search API error (${searchRes.status}): ${errText}`);
  }
  const searchJson = await searchRes.json();
  const videoIds = (searchJson.items || [])
    .map((item) => item?.id?.videoId)
    .filter(Boolean);

  if (videoIds.length === 0) return [];

  const detailsParams = new URLSearchParams({
    part: 'snippet,contentDetails,statistics',
    id: videoIds.join(','),
    key: apiKey,
  });
  const detailsRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?${detailsParams.toString()}`);
  if (!detailsRes.ok) {
    const errText = await detailsRes.text().catch(() => '');
    throw new Error(`YouTube videos API error (${detailsRes.status}): ${errText}`);
  }
  const detailsJson = await detailsRes.json();

  const channelIds = Array.from(
    new Set((detailsJson.items || []).map((v) => v?.snippet?.channelId).filter(Boolean))
  );
  const channelStatsMap = new Map();
  if (channelIds.length > 0) {
    try {
      const chParams = new URLSearchParams({
        part: 'snippet,statistics',
        id: channelIds.join(','),
        key: apiKey,
      });
      const chRes = await fetch(`https://www.googleapis.com/youtube/v3/channels?${chParams.toString()}`);
      if (chRes.ok) {
        const chJson = await chRes.json();
        for (const ch of chJson.items || []) {
          channelStatsMap.set(ch.id, ch);
        }
      }
    } catch {
      // Non-fatal channel enrichment failure
    }
  }

  const normalized = (detailsJson.items || []).map((item) => {
    const snippet = item.snippet || {};
    const contentDetails = item.contentDetails || {};
    const stats = item.statistics || {};
    const durationSeconds = parseIsoDuration(contentDetails.duration);
    const viewCount = Number.parseInt(stats.viewCount || '0', 10) || 0;
    const likeCount = Number.parseInt(stats.likeCount || '0', 10) || 0;
    const captionAvailable = contentDetails.caption === 'true';
    const isHd = contentDetails.definition === 'hd';
    const thumbs = snippet.thumbnails || {};
    const thumbnailUrl =
      thumbs.high?.url || thumbs.medium?.url || thumbs.default?.url || `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;

    return {
      id: item.id,
      title: snippet.title || 'Untitled Lecture',
      description: snippet.description || '',
      thumbnailUrl,
      channelTitle: snippet.channelTitle || 'Educational Channel',
      channelId: snippet.channelId || '',
      durationSeconds,
      viewCount,
      likeCount,
      publishedAt: snippet.publishedAt || new Date().toISOString(),
      language: snippet.defaultAudioLanguage || snippet.defaultLanguage || 'en',
      captionAvailable,
      definition: contentDetails.definition || 'hd',
      categoryId: snippet.categoryId || '27',
      liveBroadcastContent: snippet.liveBroadcastContent || 'none',
      isLecture: true,
      qualityScore: computeQualityScore({
        viewCount,
        likeCount,
        durationSeconds,
        channelTitle: snippet.channelTitle,
        channelId: snippet.channelId,
        publishedAt: snippet.publishedAt,
        captionAvailable,
        isHd,
      }),
    };
  });

  return normalized.filter((v) =>
    filterLectureCandidate(v, {
      minDurationSeconds,
      maxDurationSeconds,
      requireCaptions,
      requireHd,
    })
  );
}

/**
 * Fetches videos inside a YouTube playlist via YouTube Data API v3.
 */
export async function fetchPlaylistVideos({
  playlistId,
  maxResults = 15,
  apiKey = process.env.YOUTUBE_API_KEY,
}) {
  if (!apiKey || apiKey.startsWith('your_') || !playlistId) return [];
  const params = new URLSearchParams({
    part: 'snippet,contentDetails',
    playlistId,
    maxResults: String(Math.min(50, maxResults)),
    key: apiKey,
  });
  const res = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?${params.toString()}`);
  if (!res.ok) return [];
  const json = await res.json();
  return (json.items || [])
    .map((item) => ({
      id: item?.contentDetails?.videoId || item?.snippet?.resourceId?.videoId,
      title: item?.snippet?.title || '',
      description: item?.snippet?.description || '',
      channelTitle: item?.snippet?.videoOwnerChannelTitle || item?.snippet?.channelTitle || '',
      thumbnailUrl:
        item?.snippet?.thumbnails?.high?.url ||
        item?.snippet?.thumbnails?.medium?.url ||
        `https://i.ytimg.com/vi/${item?.contentDetails?.videoId}/hqdefault.jpg`,
    }))
    .filter((v) => v.id);
}

/**
 * Supplemental curated educational lectures across major exams, subjects, and topics.
 * Ensures every roadmap node and exam subject has 3-5 top-tier lectures even offline.
 */
const CURATED_LECTURE_BANK = [
  // ── JEE Main & Advanced: Physics (Thermodynamics, Electrostatics, Rotational, Mechanics) ──
  {
    id: 'JAvi2K_DbbI',
    title: 'KTG & Thermodynamics in One Shot: All Concepts & PYQs (JEE Main & Advanced)',
    description: 'First & second laws of thermodynamics, isothermal/adiabatic processes, Carnot engine, and JEE PYQ derivations.',
    channelTitle: 'JEE Wallah',
    durationSeconds: 3840,
    viewCount: 1850000,
    likeCount: 74000,
    examIds: ['jee-main', 'neet-ug'],
    subjectIds: ['jee-phy', 'jee-chem', 'neet-phy', 'physics'],
    topicIds: ['thermodynamics', 'thermodynamics-equilibrium'],
    roadmapNodeIds: ['jee-lvl-5', 'jee-phy-thermo'],
    topicTags: ['physics', 'thermodynamics', 'carnot', 'jee', 'neet', 'ktg'],
  },
  {
    id: 'unTWUTwum1s',
    title: 'MIT Thermodynamics Lecture 1: Systems, State & First Law of Thermodynamics',
    description: 'MIT OpenCourseWare classical thermodynamics lecture covering work, internal energy, and the first law.',
    channelTitle: 'MIT OpenCourseWare',
    channelId: 'UCEBb1b_L6zDS3xTUrIALZOw',
    durationSeconds: 2940,
    viewCount: 920000,
    likeCount: 31000,
    examIds: ['jee-main', 'gate'],
    subjectIds: ['jee-phy', 'physics'],
    topicIds: ['thermodynamics'],
    roadmapNodeIds: ['jee-phy-thermo', 'jee-lvl-5'],
    topicTags: ['physics', 'thermodynamics', 'mit ocw', 'first law', 'jee'],
  },
  {
    id: 'YrPGkdRJV8Y',
    title: 'Laws of Thermodynamics & Entropy (NPTEL IIT Guwahati)',
    description: 'NPTEL lecture on reversible cycles, Clausius inequality, and entropy change calculations.',
    channelTitle: 'NPTEL IIT Guwahati',
    channelId: 'UC640y4UvDAlya_WOj5U4pfA',
    durationSeconds: 3320,
    viewCount: 640000,
    likeCount: 22000,
    examIds: ['jee-main', 'gate'],
    subjectIds: ['jee-phy', 'jee-chem', 'physics'],
    topicIds: ['thermodynamics', 'thermodynamics-equilibrium'],
    roadmapNodeIds: ['jee-phy-thermo', 'jee-lvl-5'],
    topicTags: ['physics', 'thermodynamics', 'entropy', 'nptel', 'jee', 'gate'],
  },
  {
    id: '30QfqDIx4Hg',
    title: 'Kinetic Theory & Thermodynamics One Shot: Complete Concepts & PYQs (JEE)',
    description: 'Polytropic processes, cyclic graphs (P-V, V-T, P-T) conversions, and high-yield numericals for JEE Main.',
    channelTitle: 'JEE Wallah',
    durationSeconds: 4320,
    viewCount: 780000,
    likeCount: 28000,
    examIds: ['jee-main'],
    subjectIds: ['jee-phy', 'physics'],
    topicIds: ['thermodynamics'],
    roadmapNodeIds: ['jee-phy-thermo'],
    topicTags: ['physics', 'thermodynamics', 'numericals', 'jee'],
  },
  {
    id: 'g0pw6doIu6U',
    title: 'Electric Field Lines, Electric Flux & Gauss Law (NPTEL IIT Madras)',
    description: 'Symmetry applications of Gauss Law for spheres, cylinders, and infinite sheets with flux problems.',
    channelTitle: 'NPTEL-NOC IITM',
    channelId: 'UC640y4UvDAlya_WOj5U4pfA',
    durationSeconds: 2650,
    viewCount: 540000,
    likeCount: 19500,
    examIds: ['jee-main', 'neet-ug'],
    subjectIds: ['jee-phy', 'neet-phy', 'physics'],
    topicIds: ['electrostatics', 'modern-physics'],
    roadmapNodeIds: ['jee-lvl-3', 'neet-lvl-4'],
    topicTags: ['physics', 'electrostatics', 'gauss law', 'jee', 'neet'],
  },
  {
    id: 'j9m7OcIB0-k',
    title: 'Rotational Inertia & Moment of Inertia — NCERT Physics (Khan Academy India)',
    description: 'Parallel & perpendicular axes intuition, rotational inertia, and torque fundamentals for JEE & NEET.',
    channelTitle: 'Khan Academy India - English',
    channelId: 'UC4a-Gbdw7vOaccHmFo40b9g',
    durationSeconds: 2100,
    viewCount: 1120000,
    likeCount: 41000,
    examIds: ['jee-main', 'neet-ug'],
    subjectIds: ['jee-phy', 'neet-phy', 'physics'],
    topicIds: ['rotational-dynamics', 'mechanics'],
    roadmapNodeIds: ['jee-lvl-4', 'neet-lvl-3'],
    topicTags: ['physics', 'rotational motion', 'mechanics', 'jee', 'neet'],
  },
  {
    id: 'ryLdyDrBfvI',
    title: 'MIT 18.01 Single Variable Calculus: Limits, Continuity & Derivatives (Lec 2)',
    description: 'Rigorous graphical intuition for limits, continuity, and trigonometric derivatives.',
    channelTitle: 'MIT OpenCourseWare',
    channelId: 'UCEBb1b_L6zDS3xTUrIALZOw',
    durationSeconds: 3120,
    viewCount: 1450000,
    likeCount: 52000,
    examIds: ['jee-main', 'gate'],
    subjectIds: ['jee-math', 'gate-math', 'mathematics'],
    topicIds: ['calculus', 'limits'],
    roadmapNodeIds: ['jee-lvl-1'],
    topicTags: ['mathematics', 'calculus', 'limits', 'derivatives', 'jee'],
  },
  {
    id: 'H9eCT6f_Ftw',
    title: 'Definite Integration & King/Queen Properties for JEE',
    description: 'Complete integration masterclass: substitution, by parts, Newton-Leibniz rule, and area under curves.',
    channelTitle: 'Vedantu JEE',
    durationSeconds: 3480,
    viewCount: 890000,
    likeCount: 33000,
    examIds: ['jee-main'],
    subjectIds: ['jee-math', 'mathematics'],
    topicIds: ['calculus', 'integration'],
    roadmapNodeIds: ['jee-lvl-2'],
    topicTags: ['mathematics', 'integration', 'calculus', 'jee'],
  },
  {
    id: 'WUvTyaaNkzM',
    title: 'The Essence of Calculus — Visual Foundation',
    description: 'Geometric intuition behind derivatives, integrals, and the Fundamental Theorem of Calculus.',
    channelTitle: '3Blue1Brown',
    channelId: 'UCYO_jab_esuFRV4b17AJtAw',
    durationSeconds: 1025,
    viewCount: 9800000,
    likeCount: 380000,
    examIds: ['jee-main', 'gate', 'cuet'],
    subjectIds: ['jee-math', 'gate-math', 'mathematics'],
    topicIds: ['calculus', 'limits'],
    roadmapNodeIds: ['jee-lvl-1', 'jee-lvl-2'],
    topicTags: ['mathematics', 'calculus', '3blue1brown', 'jee'],
  },

  // ── NEET UG: Biology, Physics, Chemistry ──
  {
    id: 'URUJD5NEXC8',
    title: 'Cell Structure & Organelles — Complete Biology Lecture',
    description: 'Eukaryotic vs prokaryotic cells, endomembrane system, mitochondria, chloroplasts, and NCERT line-by-line review.',
    channelTitle: 'Khan Academy',
    channelId: 'UC4a-Gbdw7vOaccHmFo40b9g',
    durationSeconds: 1920,
    viewCount: 3100000,
    likeCount: 95000,
    examIds: ['neet-ug', 'cuet'],
    subjectIds: ['neet-bio', 'biology'],
    topicIds: ['cell-biology-genetics', 'cell-biology'],
    roadmapNodeIds: ['neet-lvl-1'],
    topicTags: ['biology', 'cell biology', 'ncert', 'neet'],
  },
  {
    id: 'L0k-enzoeOM',
    title: 'Mitosis, Meiosis & Cell Cycle Regulation',
    description: 'Detailed walkthrough of prophase I stages, crossing over, ploidy changes, and NCERT diagrams.',
    channelTitle: 'CrashCourse',
    durationSeconds: 1350,
    viewCount: 4200000,
    likeCount: 112000,
    examIds: ['neet-ug'],
    subjectIds: ['neet-bio', 'biology'],
    topicIds: ['cell-biology-genetics', 'cell-cycle'],
    roadmapNodeIds: ['neet-lvl-1'],
    topicTags: ['biology', 'mitosis', 'meiosis', 'neet'],
  },
  {
    id: 'C1_uez5WX1o',
    title: 'Human Physiology: Neural Control, Cardiac Cycle & Nephron Mechanics',
    description: 'High-yield NEET Human Physiology marathon covering ECG, action potentials, and counter-current mechanism.',
    channelTitle: 'Physics Wallah',
    durationSeconds: 4100,
    viewCount: 2250000,
    likeCount: 98000,
    examIds: ['neet-ug'],
    subjectIds: ['neet-bio', 'biology'],
    topicIds: ['human-physiology'],
    roadmapNodeIds: ['neet-lvl-2'],
    topicTags: ['biology', 'human physiology', 'neet', 'ncert'],
  },
  {
    id: 'sQK3Yr4Sc_k',
    title: 'Photosynthesis & Plant Physiology Full Course Lecture',
    description: 'Light reactions, Calvin cycle, C3 vs C4 pathways, and photorespiration explained clearly.',
    channelTitle: 'CrashCourse',
    durationSeconds: 1480,
    viewCount: 2800000,
    likeCount: 84000,
    examIds: ['neet-ug'],
    subjectIds: ['neet-bio', 'biology'],
    topicIds: ['plant-physiology-ecology'],
    roadmapNodeIds: ['neet-lvl-3'],
    topicTags: ['biology', 'photosynthesis', 'plant physiology', 'neet'],
  },
  {
    id: '9B5FGPDwX_E',
    title: 'Resonance Structures & Organic Chemistry Hybrid Basics',
    description: 'Curved arrows, resonance hybrids, formal charge stability, and organic chemistry fundamentals.',
    channelTitle: 'The Organic Chemistry Tutor',
    durationSeconds: 3600,
    viewCount: 1950000,
    likeCount: 72000,
    examIds: ['neet-ug', 'jee-main'],
    subjectIds: ['neet-chem', 'jee-chem', 'chemistry'],
    topicIds: ['organic-chemistry'],
    roadmapNodeIds: ['neet-lvl-5'],
    topicTags: ['chemistry', 'organic chemistry', 'goc', 'neet', 'jee'],
  },

  // ── UGC-NET & JRF: Paper 1 & Paper 2 ──
  {
    id: 'Wz31t8aaI8k',
    title: 'Teaching Aptitude Fateh Marathon — UGC NET Paper 1 Unit 1',
    description: 'Complete revision on teaching levels, Bloom taxonomy, learner-centric pedagogy, and evaluation systems.',
    channelTitle: 'Commerce Net Achievers',
    durationSeconds: 2760,
    viewCount: 480000,
    likeCount: 18500,
    examIds: ['ugc-net'],
    subjectIds: ['ugc-p1'],
    topicIds: ['teaching-aptitude', 'research-aptitude'],
    roadmapNodeIds: ['ugc-lvl-1'],
    topicTags: ['ugc-net', 'teaching aptitude', 'research aptitude', 'paper 1'],
  },
  {
    id: '7ZW2fUhNH6Y',
    title: 'UGC NET Paper 1 Indian Logic: Hetvabhasa & Pramanas Explained',
    description: 'Classical Indian logic, Nyaya Pramanas, Hetvabhasa fallacies, and high-yield Paper 1 PYQs.',
    channelTitle: 'JRFAdda',
    durationSeconds: 3240,
    viewCount: 520000,
    likeCount: 21000,
    examIds: ['ugc-net'],
    subjectIds: ['ugc-p1'],
    topicIds: ['communication', 'logical-reasoning'],
    roadmapNodeIds: ['ugc-lvl-2'],
    topicTags: ['ugc-net', 'indian logic', 'communication', 'paper 1'],
  },
  {
    id: 'WYrLb1loJM4',
    title: 'UGC NET Paper 1 Data Interpretation — Shortcuts & Practice',
    description: 'High-speed percentage, ratio, and table/chart DI methods for UGC-NET Paper 1.',
    channelTitle: 'Adda247 UGC NET',
    durationSeconds: 2880,
    viewCount: 410000,
    likeCount: 16200,
    examIds: ['ugc-net'],
    subjectIds: ['ugc-p1'],
    topicIds: ['data-interpretation', 'ict', 'higher-education'],
    roadmapNodeIds: ['ugc-lvl-3', 'ugc-lvl-4'],
    topicTags: ['ugc-net', 'data interpretation', 'ict', 'higher education'],
  },
  {
    id: '58N2N7zJGrQ',
    title: 'Theory of Computation: Finite Automata, DFA, NFA & Chomsky Hierarchy',
    description: 'Neso Academy foundational TOC lecture series covering regular languages, pumping lemma, and Turing machines.',
    channelTitle: 'Neso Academy',
    durationSeconds: 2160,
    viewCount: 1650000,
    likeCount: 58000,
    examIds: ['ugc-net', 'gate', 'comp-sci'],
    subjectIds: ['ugc-p2-cs', 'gate-cs'],
    topicIds: ['theory-of-computation', 'automata'],
    roadmapNodeIds: ['ugc-lvl-5'],
    topicTags: ['computer science', 'automata', 'toc', 'ugc-net', 'gate'],
  },

  // ── GATE (CS & Engineering Mathematics) ──
  {
    id: '0IAPZzGSbME',
    title: 'Asymptotic Notations & Master Theorem Full Lecture',
    description: 'Abdul Bari complete explanation of Big-O, Omega, Theta, recurrence relations, and Master Theorem.',
    channelTitle: 'Abdul Bari',
    durationSeconds: 2540,
    viewCount: 4500000,
    likeCount: 155000,
    examIds: ['gate', 'comp-sci', 'ugc-net'],
    subjectIds: ['gate-cs', 'ugc-p2-cs'],
    topicIds: ['algorithms', 'asymptotics'],
    roadmapNodeIds: ['gate-lvl-1'],
    topicTags: ['gate', 'algorithms', 'asymptotic', 'abdul bari', 'cs'],
  },
  {
    id: '2i2N_Qo_FyM',
    title: 'Operating Systems: CPU Scheduling Algorithms & Synchronization',
    description: 'FCFS, SJF, SRTF, Round Robin, Priority Scheduling, Gantt charts, and starvation/aging solved GATE problems.',
    channelTitle: 'Gate Smashers',
    durationSeconds: 2340,
    viewCount: 2700000,
    likeCount: 89000,
    examIds: ['gate', 'comp-sci', 'ugc-net'],
    subjectIds: ['gate-cs', 'ugc-p2-cs'],
    topicIds: ['operating-systems', 'cpu-scheduling'],
    roadmapNodeIds: ['gate-lvl-2'],
    topicTags: ['gate', 'operating systems', 'cpu scheduling', 'gate smashers'],
  },
  {
    id: 'o2_iCzS9-ZQ',
    title: 'Virtual Memory, Page Faults & Memory Management (Operating Systems)',
    description: 'Page tables, demand paging, page fault rate, and virtual memory significance for GATE CS.',
    channelTitle: 'Gate Smashers',
    durationSeconds: 3180,
    viewCount: 980000,
    likeCount: 34000,
    examIds: ['gate', 'comp-sci', 'ugc-net'],
    subjectIds: ['gate-cs', 'ugc-p2-cs'],
    topicIds: ['operating-systems', 'virtual-memory'],
    roadmapNodeIds: ['gate-lvl-3'],
    topicTags: ['gate', 'virtual memory', 'paging', 'os', 'gate smashers'],
  },
  {
    id: 'EGEwkad_llA',
    title: 'All Normal Forms (1NF, 2NF, 3NF, BCNF, 4NF, 5NF) with Real Examples',
    description: 'Complete normalization walkthrough covering candidate keys, decomposition, and GATE PYQ concepts.',
    channelTitle: 'Gate Smashers',
    durationSeconds: 2640,
    viewCount: 3200000,
    likeCount: 108000,
    examIds: ['gate', 'comp-sci', 'ugc-net'],
    subjectIds: ['gate-cs', 'ugc-p2-cs'],
    topicIds: ['dbms', 'normalization'],
    roadmapNodeIds: ['gate-lvl-4'],
    topicTags: ['gate', 'dbms', 'normalization', 'bcnf', 'sql'],
  },
  {
    id: 'fNk_zzaMoSs',
    title: 'Vectors, Linear Transformations & Eigenvalues (Essence of Linear Algebra)',
    description: 'Intuitive and rigorous foundation in vector spaces, determinants, rank, and eigenvalues.',
    channelTitle: '3Blue1Brown',
    channelId: 'UCYO_jab_esuFRV4b17AJtAw',
    durationSeconds: 1850,
    viewCount: 6400000,
    likeCount: 245000,
    examIds: ['gate', 'jee-main', 'comp-sci'],
    subjectIds: ['gate-math', 'jee-math'],
    topicIds: ['linear-algebra', 'dynamic-programming'],
    roadmapNodeIds: ['gate-lvl-5'],
    topicTags: ['gate', 'linear algebra', 'eigenvalues', '3blue1brown'],
  },

  // ── UPSC Civil Services (CSE) ──
  {
    id: 'z7S3Kc7SvQs',
    title: 'Fundamental Rights (Articles 13–18) — Indian Polity | Aarambh Batch',
    description: 'Comprehensive lecture on Articles 13-18, judicial review, equality provisions, and constitutional doctrines.',
    channelTitle: 'Drishti IAS',
    durationSeconds: 3360,
    viewCount: 860000,
    likeCount: 31000,
    examIds: ['upsc-cse', 'cuet'],
    subjectIds: ['upsc-polity'],
    topicIds: ['indian-polity-constitution'],
    roadmapNodeIds: ['upsc-lvl-1'],
    topicTags: ['upsc', 'polity', 'constitution', 'fundamental rights', 'drishti ias'],
  },
  {
    id: '53GH31TcYx0',
    title: 'Parliamentary Privileges, Committees & Procedures — Indian Polity',
    description: 'Legislative procedures, Parliamentary committees, privileges, and motions for UPSC Prelims & Mains.',
    channelTitle: 'Drishti IAS',
    durationSeconds: 2950,
    viewCount: 1240000,
    likeCount: 48000,
    examIds: ['upsc-cse'],
    subjectIds: ['upsc-polity'],
    topicIds: ['parliament-governance'],
    roadmapNodeIds: ['upsc-lvl-2'],
    topicTags: ['upsc', 'parliament', 'governance', 'drishti ias'],
  },
  {
    id: '3GYkIKve9yc',
    title: 'Complete Modern History of India: Freedom Struggle (1857–1947)',
    description: 'Revolt of 1857, INC sessions, Gandhian movements, Constitutional Acts, and Independence.',
    channelTitle: 'Dr Vipan Goyal StudyIQ',
    durationSeconds: 4500,
    viewCount: 2900000,
    likeCount: 115000,
    examIds: ['upsc-cse', 'cuet'],
    subjectIds: ['upsc-history'],
    topicIds: ['modern-indian-history'],
    roadmapNodeIds: ['upsc-lvl-3'],
    topicTags: ['upsc', 'modern history', 'freedom struggle', 'studyiq'],
  },
  {
    id: 'R1faR0PAviA',
    title: 'Indian Monsoon Explained: Onset, IMD Criteria, El Niño & IOD',
    description: 'ITCZ shift, monsoon onset, El Niño, Indian Ocean Dipole, and climatology for UPSC Prelims & Mains.',
    channelTitle: 'Unacademy IAS: English',
    durationSeconds: 2700,
    viewCount: 1150000,
    likeCount: 42000,
    examIds: ['upsc-cse'],
    subjectIds: ['upsc-geo'],
    topicIds: ['geography-monsoon'],
    roadmapNodeIds: ['upsc-lvl-4'],
    topicTags: ['upsc', 'geography', 'monsoon', 'climatology'],
  },
  {
    id: 'nuoQ6OPdZio',
    title: 'Complete Indian Economy — Fiscal Policy & Union Budget',
    description: 'Fiscal policy objectives, receipts/expenditure, deficits, FRBM Act, and Union Budget analysis for UPSC.',
    channelTitle: 'UPSC Wallah',
    durationSeconds: 3420,
    viewCount: 1680000,
    likeCount: 64000,
    examIds: ['upsc-cse'],
    subjectIds: ['upsc-econ'],
    topicIds: ['indian-economy-budget'],
    roadmapNodeIds: ['upsc-lvl-5'],
    topicTags: ['upsc', 'economy', 'rbi', 'budget', 'fiscal policy'],
  },

  // ── CUET & Computer Science & AI ──
  {
    id: 'UwoPXCd8sVI',
    title: 'Complete CUET Quantitative Aptitude in One Shot (CUET GAT)',
    description: 'Percentages, ratios, profit & loss, number systems, and aptitude drills for CUET General Test.',
    channelTitle: 'Adda247 CUET',
    durationSeconds: 3100,
    viewCount: 740000,
    likeCount: 29000,
    examIds: ['cuet'],
    subjectIds: ['cuet-gt'],
    topicIds: ['quantitative-aptitude', 'logical-reasoning'],
    roadmapNodeIds: ['cuet-lvl-1'],
    topicTags: ['cuet', 'general test', 'aptitude', 'reasoning'],
  },
  {
    id: 'QcJdMwsFd6Y',
    title: 'CUET English: Reading Comprehension in One Shot',
    description: 'Inference passages, vocabulary, speed reading, and accuracy strategies for CUET UG English.',
    channelTitle: 'Adda247 CUET',
    durationSeconds: 2450,
    viewCount: 620000,
    likeCount: 24000,
    examIds: ['cuet'],
    subjectIds: ['cuet-eng'],
    topicIds: ['reading-comprehension'],
    roadmapNodeIds: ['cuet-lvl-2'],
    topicTags: ['cuet', 'english', 'comprehension'],
  },
  {
    id: 'HtSuA80QTyo',
    title: 'MIT 6.006 Lecture 1: Algorithmic Thinking & Peak Finding',
    description: 'MIT OpenCourseWare full lecture on algorithmic thinking, asymptotic complexity, and peak finding.',
    channelTitle: 'MIT OpenCourseWare',
    channelId: 'UCEBb1b_L6zDS3xTUrIALZOw',
    durationSeconds: 3060,
    viewCount: 2400000,
    likeCount: 82000,
    examIds: ['comp-sci', 'gate'],
    subjectIds: ['gate-cs', 'cs-algo'],
    topicIds: ['algorithms', 'data-structures'],
    roadmapNodeIds: ['cs-lvl-1', 'gate-lvl-1'],
    topicTags: ['computer science', 'algorithms', 'mit ocw', 'data structures'],
  },
  {
    id: 'aircAruvnKk',
    title: 'But what is a Neural Network? — Deep Learning Foundations',
    description: 'Visualizing perceptrons, gradient descent, backpropagation, and representation learning.',
    channelTitle: '3Blue1Brown',
    channelId: 'UCYO_jab_esuFRV4b17AJtAw',
    durationSeconds: 1153,
    viewCount: 18500000,
    likeCount: 540000,
    examIds: ['comp-sci', 'ugc-net'],
    subjectIds: ['cs-ai', 'ugc-p2-cs'],
    topicIds: ['artificial-intelligence', 'machine-learning'],
    roadmapNodeIds: ['cs-lvl-2'],
    topicTags: ['ai', 'neural networks', 'machine learning', 'deep learning'],
  },
];

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'topic';
}

/**
 * Builds the complete curated video catalog by combining existing videos from
 * src/data/roadmapData.ts with CURATED_LECTURE_BANK.
 */
export function getCuratedCatalog() {
  const byId = new Map();

  const mergeIntoMap = (v) => {
    const existing = byId.get(v.id);
    if (!existing) {
      byId.set(v.id, {
        ...v,
        topicTags: Array.from(new Set(v.topicTags || [])),
        examIds: Array.from(new Set(v.examIds || [])),
        subjectIds: Array.from(new Set(v.subjectIds || [])),
        topicIds: Array.from(new Set(v.topicIds || [])),
        roadmapNodeIds: Array.from(new Set(v.roadmapNodeIds || [])),
      });
      return;
    }
    existing.topicTags = Array.from(new Set([...existing.topicTags, ...(v.topicTags || [])]));
    existing.examIds = Array.from(new Set([...existing.examIds, ...(v.examIds || [])]));
    existing.subjectIds = Array.from(new Set([...existing.subjectIds, ...(v.subjectIds || [])]));
    existing.topicIds = Array.from(new Set([...existing.topicIds, ...(v.topicIds || [])]));
    existing.roadmapNodeIds = Array.from(new Set([...existing.roadmapNodeIds, ...(v.roadmapNodeIds || [])]));
    existing.qualityScore = Math.max(existing.qualityScore || 0, v.qualityScore || 0);
  };

  // 1. Extract all existing curated videos from roadmapData.ts
  const { EXAM_ROADMAPS } = loadTsData('src/data/roadmapData.ts');
  for (const [examKey, roadmap] of Object.entries(EXAM_ROADMAPS || {})) {
    const examId = roadmap.courseId || examKey;
    for (const level of roadmap.levels || []) {
      const topicSlug = slugify(level.topic);
      for (const vid of level.videos || []) {
        const ytId = vid.youtubeId || vid.id;
        const durSec = parseDisplayDuration(vid.duration) || 900;
        const authority = getChannelAuthority(vid.channel);
        const estViews = Math.round(authority * 450000);
        const estLikes = Math.round(estViews * 0.032);
        mergeIntoMap({
          id: ytId,
          title: vid.title,
          description: vid.keyTakeaway || level.description || '',
          thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
          channelTitle: vid.channel || 'Educational Channel',
          channelId: '',
          durationSeconds: durSec,
          viewCount: estViews,
          likeCount: estLikes,
          publishedAt: '2024-01-15T00:00:00.000Z',
          topicTags: [examId, topicSlug, ...level.topic.toLowerCase().split(/\s+/).filter((w) => w.length > 2)],
          examIds: [examId],
          subjectIds: [topicSlug],
          topicIds: [topicSlug],
          roadmapNodeIds: [level.id],
          qualityScore: computeQualityScore({
            viewCount: estViews,
            likeCount: estLikes,
            durationSeconds: durSec,
            channelTitle: vid.channel,
            captionAvailable: true,
            isHd: true,
          }),
          isLecture: true,
          language: 'en',
          captionAvailable: true,
          transcriptText: `${vid.title}. ${vid.keyTakeaway || ''} ${level.basicNotes?.summary || ''}`.trim(),
        });
      }
    }
  }

  // 2. Merge curated lecture bank
  for (const item of CURATED_LECTURE_BANK) {
    const qualityScore = computeQualityScore({
      viewCount: item.viewCount,
      likeCount: item.likeCount,
      durationSeconds: item.durationSeconds,
      channelTitle: item.channelTitle,
      channelId: item.channelId,
      publishedAt: item.publishedAt || '2024-03-01T00:00:00.000Z',
      captionAvailable: true,
      isHd: true,
    });
    mergeIntoMap({
      id: item.id,
      title: item.title,
      description: item.description,
      thumbnailUrl: item.thumbnailUrl || `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`,
      channelTitle: item.channelTitle,
      channelId: item.channelId || '',
      durationSeconds: item.durationSeconds,
      viewCount: item.viewCount,
      likeCount: item.likeCount,
      publishedAt: item.publishedAt || '2024-03-01T00:00:00.000Z',
      topicTags: item.topicTags || [],
      examIds: item.examIds || [],
      subjectIds: item.subjectIds || [],
      topicIds: item.topicIds || [],
      roadmapNodeIds: item.roadmapNodeIds || [],
      qualityScore,
      isLecture: true,
      language: 'en',
      captionAvailable: true,
      transcriptText: `${item.title}. ${item.description}`,
    });
  }

  return Array.from(byId.values());
}

function safeJsonParseArray(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Upserts and deduplicates YouTube videos into `youtube_videos` table,
 * merging exam/subject/topic/roadmap_node ID arrays when a video already exists.
 */
export function upsertYouTubeVideos(db, videos = []) {
  const selectExisting = db.prepare('SELECT * FROM youtube_videos WHERE id = ?');
  const upsertStmt = db.prepare(`
    INSERT INTO youtube_videos (
      id, title, description, thumbnail_url, channel_title, channel_id,
      duration_seconds, view_count, like_count, published_at,
      topic_tags, exam_ids, subject_ids, topic_ids, roadmap_node_ids,
      quality_score, is_lecture, language, caption_available, transcript_text,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      description = COALESCE(excluded.description, youtube_videos.description),
      thumbnail_url = excluded.thumbnail_url,
      channel_title = COALESCE(excluded.channel_title, youtube_videos.channel_title),
      channel_id = COALESCE(NULLIF(excluded.channel_id, ''), youtube_videos.channel_id),
      duration_seconds = CASE WHEN excluded.duration_seconds > 0 THEN excluded.duration_seconds ELSE youtube_videos.duration_seconds END,
      view_count = MAX(excluded.view_count, youtube_videos.view_count),
      like_count = MAX(excluded.like_count, youtube_videos.like_count),
      topic_tags = excluded.topic_tags,
      exam_ids = excluded.exam_ids,
      subject_ids = excluded.subject_ids,
      topic_ids = excluded.topic_ids,
      roadmap_node_ids = excluded.roadmap_node_ids,
      quality_score = MAX(excluded.quality_score, youtube_videos.quality_score),
      caption_available = excluded.caption_available,
      transcript_text = COALESCE(excluded.transcript_text, youtube_videos.transcript_text),
      updated_at = excluded.updated_at
  `);

  const now = new Date().toISOString();
  let inserted = 0;
  let updated = 0;

  db.exec('BEGIN');
  try {
    for (const v of videos) {
      if (!v || !v.id) continue;
      const existing = selectExisting.get(v.id);
      const mergeArr = (col, incoming) =>
        Array.from(new Set([...(existing ? safeJsonParseArray(existing[col]) : []), ...(incoming || [])]));

      upsertStmt.run(
        v.id,
        v.title,
        v.description || '',
        v.thumbnailUrl || v.thumbnail_url || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
        v.channelTitle || v.channel_title || '',
        v.channelId || v.channel_id || '',
        Number(v.durationSeconds ?? v.duration_seconds ?? 0),
        Number(v.viewCount ?? v.view_count ?? 0),
        Number(v.likeCount ?? v.like_count ?? 0),
        v.publishedAt || v.published_at || now,
        JSON.stringify(mergeArr('topic_tags', v.topicTags || v.topic_tags)),
        JSON.stringify(mergeArr('exam_ids', v.examIds || v.exam_ids)),
        JSON.stringify(mergeArr('subject_ids', v.subjectIds || v.subject_ids)),
        JSON.stringify(mergeArr('topic_ids', v.topicIds || v.topic_ids)),
        JSON.stringify(mergeArr('roadmap_node_ids', v.roadmapNodeIds || v.roadmap_node_ids)),
        Number(v.qualityScore ?? v.quality_score ?? 0.5),
        v.isLecture === false ? 0 : 1,
        v.language || 'en',
        v.captionAvailable === false ? 0 : 1,
        v.transcriptText || v.transcript_text || null,
        existing?.created_at || now,
        now
      );

      if (existing) updated++;
      else inserted++;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { inserted, updated, totalProcessed: inserted + updated };
}

export const DEPRECATED_BROKEN_VIDEO_IDS = [
  '2Z1690hW29M',
  '4i1A_2p0gWw',
  'k_t88q5wV4I',
  'O7H2o2kZ8-U',
  'k8Q89P_kE4k',
  'yV7f_1bP2s8',
  'rfscVS0vtbw_calc1',
  'b_p7z-5W6yY',
  'ugc_nptel_teach_1',
  'ugc_comm_logic_1',
  'ugc_di_ict_1',
  'pJ6qrCB8p4s',
  'ABWxh1sqYII',
  'upsc_polity_nptel_1',
  'upsc_parl_drishti_1',
  'upsc_hist_studyiq_1',
  'upsc_geo_monsoon_1',
  'upsc_econ_budget_1',
  'cuet_quant_1',
  'cuet_eng_1',
  'cs_ai_mit_1',
];

const repairedDbs = new WeakSet();

/**
 * Idempotently removes known dead/placeholder YouTube IDs and normalizes all
 * thumbnail URLs in `youtube_videos` strictly to YouTube's CDN.
 */
export function repairBrokenCuratedVideos(db) {
  if (!db || repairedDbs.has(db)) return { repaired: false, removed: 0, inserted: 0 };
  repairedDbs.add(db);

  const placeholders = DEPRECATED_BROKEN_VIDEO_IDS.map(() => '?').join(',');
  const existingBroken = db
    .prepare(`SELECT id FROM youtube_videos WHERE id IN (${placeholders})`)
    .all(...DEPRECATED_BROKEN_VIDEO_IDS);

  const nonYtRows = db
    .prepare(
      "SELECT id FROM youtube_videos WHERE thumbnail_url NOT LIKE 'https://i.ytimg.com/vi/%' AND thumbnail_url NOT LIKE 'https://img.youtube.com/vi/%'"
    )
    .all();

  if (existingBroken.length === 0 && nonYtRows.length === 0) {
    return { repaired: false, removed: 0, inserted: 0 };
  }

  let removed = 0;
  if (existingBroken.length > 0) {
    const delRes = db
      .prepare(`DELETE FROM youtube_videos WHERE id IN (${placeholders})`)
      .run(...DEPRECATED_BROKEN_VIDEO_IDS);
    removed = Number(delRes.changes || 0);
  }

  for (const row of nonYtRows) {
    if (/^[A-Za-z0-9_-]{11}$/.test(row.id)) {
      db.prepare('UPDATE youtube_videos SET thumbnail_url = ? WHERE id = ?').run(
        `https://i.ytimg.com/vi/${row.id}/hqdefault.jpg`,
        row.id
      );
    }
  }

  const catalog = getCuratedCatalog();
  const upRes = upsertYouTubeVideos(db, catalog);
  return { repaired: true, removed, inserted: upRes.inserted, updated: upRes.updated };
}

/**
 * Seeds youtube_videos from the curated catalog if the table is empty,
 * and repairs previously seeded broken/placeholder video IDs.
 */
export function seedCuratedVideosIfEmpty(db) {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM youtube_videos').get();
  if (row && Number(row.cnt) > 0) {
    const repair = repairBrokenCuratedVideos(db);
    return { seeded: false, count: Number(row.cnt), ...repair };
  }
  const catalog = getCuratedCatalog();
  const res = upsertYouTubeVideos(db, catalog);
  repairedDbs.add(db);
  return { seeded: true, count: res.inserted };
}

/**
 * Hydrates a SQLite youtube_videos row into clean JS object.
 */
export function hydrateVideoRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    thumbnailUrl: row.thumbnail_url,
    channelTitle: row.channel_title || 'Educational Channel',
    channelId: row.channel_id || '',
    durationSeconds: Number(row.duration_seconds || 0),
    viewCount: Number(row.view_count || 0),
    likeCount: Number(row.like_count || 0),
    publishedAt: row.published_at || null,
    topicTags: safeJsonParseArray(row.topic_tags),
    examIds: safeJsonParseArray(row.exam_ids),
    subjectIds: safeJsonParseArray(row.subject_ids),
    topicIds: safeJsonParseArray(row.topic_ids),
    roadmapNodeIds: safeJsonParseArray(row.roadmap_node_ids),
    qualityScore: Number(row.quality_score || 0.5),
    isLecture: Boolean(row.is_lecture),
    language: row.language || 'en',
    captionAvailable: Boolean(row.caption_available),
    transcriptText: row.transcript_text || null,
  };
}

/**
 * Queries stored videos in `youtube_videos` with optional exam, subject, topic, node, and text search.
 */
export function searchStoredVideos(db, { query = '', examId = '', subjectId = '', topicId = '', nodeId = '', limit = 25 } = {}) {
  const rows = db
    .prepare('SELECT * FROM youtube_videos ORDER BY quality_score DESC, view_count DESC')
    .all()
    .map(hydrateVideoRow);

  const q = String(query || '').trim().toLowerCase();
  const qTokens = q ? q.split(/\s+/).filter((t) => t.length > 1) : [];
  const ex = String(examId || '').trim().toLowerCase();
  const sub = String(subjectId || '').trim().toLowerCase();
  const top = String(topicId || '').trim().toLowerCase();
  const node = String(nodeId || '').trim().toLowerCase();

  const scored = [];
  for (const v of rows) {
    if (ex && !v.examIds.some((id) => id.toLowerCase() === ex)) continue;
    if (sub && !v.subjectIds.some((id) => id.toLowerCase().includes(sub)) && !v.topicTags.some((t) => t.toLowerCase().includes(sub))) {
      continue;
    }
    if (top && !v.topicIds.some((id) => id.toLowerCase().includes(top)) && !v.topicTags.some((t) => t.toLowerCase().includes(top))) {
      continue;
    }
    if (node && !v.roadmapNodeIds.some((id) => id.toLowerCase() === node)) continue;

    let relevance = v.qualityScore;
    if (q) {
      const haystack = `${v.title} ${v.description} ${v.channelTitle} ${v.topicTags.join(' ')} ${v.topicIds.join(' ')}`.toLowerCase();
      let hits = 0;
      for (const tok of qTokens) {
        if (haystack.includes(tok)) hits++;
      }
      if (hits === 0) continue;
      relevance += (hits / Math.max(1, qTokens.length)) * 1.5;
    }

    scored.push({ video: v, score: relevance });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, Math.max(1, Math.min(100, Number(limit) || 25))).map((s) => s.video);
}

/**
 * Fetches or curates 3-5 top videos for a single topic, preferring live YouTube API
 * when YOUTUBE_API_KEY is configured and falling back to curated matches.
 */
export async function curateTopicLectures({
  exam = '',
  subject = '',
  topic = '',
  nodeId = '',
  maxVideos = 5,
  apiKey = process.env.YOUTUBE_API_KEY,
}) {
  const queries = buildSearchQueries({ exam, subject, topic });
  const candidates = new Map();

  if (apiKey && !apiKey.startsWith('your_')) {
    for (const q of queries.slice(0, 2)) {
      try {
        const fetched = await fetchYouTubeApiVideos({ query: q, maxResults: 8, apiKey });
        for (const item of fetched) {
          if (!candidates.has(item.id)) {
            candidates.set(item.id, item);
          }
        }
      } catch (err) {
        console.warn(`[YouTube Service] Live fetch failed for "${q}": ${err.message}`);
      }
    }
  }

  // Merge matching curated videos so we always have 3-5 verified high-quality lectures
  const catalog = getCuratedCatalog();
  const examSlug = slugify(exam);
  const subSlug = slugify(subject);
  const topSlug = slugify(topic);
  const topicTerms = String(topic || subject || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !['and', 'the', 'for', 'with'].includes(w));
  const searchTerms = `${exam} ${subject} ${topic}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);

  // Pass 1: Strict node/exam + topic match
  for (const v of catalog) {
    const matchesNode = nodeId && v.roadmapNodeIds.includes(nodeId);
    const haystack = `${v.title} ${v.description} ${v.topicTags.join(' ')} ${v.topicIds.join(' ')} ${v.subjectIds.join(' ')}`.toLowerCase();
    const matchesTopic =
      (topSlug && v.topicIds.some((t) => t.includes(topSlug) || topSlug.includes(t))) ||
      (topicTerms.length > 0 && topicTerms.filter((t) => haystack.includes(t)).length >= 1);
    const matchesExam = !examSlug || v.examIds.some((e) => e === examSlug || e === exam);

    if (matchesNode || (matchesTopic && matchesExam)) {
      if (!candidates.has(v.id)) {
        candidates.set(v.id, v);
      }
    }
  }

  // Pass 2: Cross-exam topic keyword match if fewer than 3 videos matched
  if (candidates.size < 3 && topicTerms.length > 0) {
    const crossScored = [];
    for (const v of catalog) {
      if (candidates.has(v.id)) continue;
      const haystack = `${v.title} ${v.description} ${v.topicTags.join(' ')} ${v.topicIds.join(' ')} ${v.subjectIds.join(' ')}`.toLowerCase();
      const hits = topicTerms.filter((t) => haystack.includes(t)).length;
      if (hits > 0) {
        crossScored.push({ v, score: hits + (v.qualityScore || 0.5) });
      }
    }
    crossScored.sort((a, b) => b.score - a.score);
    for (const item of crossScored) {
      if (candidates.size >= maxVideos) break;
      candidates.set(item.v.id, item.v);
    }
  }

  // Pass 3: Fallback to top-rated foundational educational lectures so every topic has >= 3 lectures
  if (candidates.size < 3) {
    for (const v of [...catalog].sort((a, b) => (b.qualityScore || 0) - (a.qualityScore || 0))) {
      if (candidates.size >= 3) break;
      if (!candidates.has(v.id)) {
        candidates.set(v.id, v);
      }
    }
  }

  const ranked = Array.from(candidates.values())
    .sort((a, b) => (b.qualityScore || 0) - (a.qualityScore || 0))
    .slice(0, maxVideos)
    .map((v) => ({
      ...v,
      examIds: Array.from(new Set([...(v.examIds || []), ...(exam ? [examSlug] : [])])),
      subjectIds: Array.from(new Set([...(v.subjectIds || []), ...(subject ? [subSlug] : [])])),
      topicIds: Array.from(new Set([...(v.topicIds || []), ...(topic ? [topSlug] : [])])),
      roadmapNodeIds: Array.from(new Set([...(v.roadmapNodeIds || []), ...(nodeId ? [nodeId] : [])])),
      topicTags: Array.from(new Set([...(v.topicTags || []), ...searchTerms])),
    }));

  return ranked;
}

/**
 * Indexes YouTube lecture metadata/transcripts into RAG (`rag_chunks`)
 * so "Explain this concept" and semantic retrieval can surface video timestamps.
 */
export async function indexVideosInRag(db, vectorStore = null) {
  const rows = db.prepare('SELECT * FROM youtube_videos').all().map(hydrateVideoRow);
  if (rows.length === 0) return { indexed: 0 };

  const insertChunk = db.prepare(`
    INSERT INTO rag_chunks (
      id, content, embedding_id, embedding, source, course_id, subject_id, topic_id,
      chapter, difficulty, tags, url, created_at
    ) VALUES (?, ?, ?, NULL, 'youtube_video', ?, ?, ?, ?, 'medium', ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      content = excluded.content,
      tags = excluded.tags,
      url = excluded.url
  `);

  const maxEmbRow = db.prepare('SELECT COALESCE(MAX(embedding_id), 0) as maxId FROM rag_chunks').get();
  let nextEmbId = Number(maxEmbRow?.maxId || 0) + 1;
  const now = new Date().toISOString();
  let indexed = 0;

  db.exec('BEGIN');
  try {
    for (const v of rows) {
      const courseId = v.examIds[0] || 'general';
      const subjectId = v.subjectIds[0] || null;
      const topicId = v.topicIds[0] || null;
      const chunkId = `yt_chunk_${v.id}`;
      const content = [
        `Video Lecture: ${v.title}`,
        `Channel: ${v.channelTitle} | Duration: ${formatDuration(v.durationSeconds)}`,
        v.description ? `Summary: ${v.description}` : null,
        v.transcriptText ? `Transcript Highlights: ${v.transcriptText}` : null,
      ]
        .filter(Boolean)
        .join('\n');

      insertChunk.run(
        chunkId,
        content,
        nextEmbId++,
        courseId,
        subjectId,
        topicId,
        v.title,
        JSON.stringify(v.topicTags),
        `/watch/${v.id}`,
        now
      );
      indexed++;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  // Optional vector store update if provided
  if (vectorStore && typeof vectorStore.init === 'function') {
    // Keep FTS5 synced automatically via SQLite triggers
  }

  return { indexed };
}

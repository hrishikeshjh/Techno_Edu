# YouTube Lecture Roadmap System (`docs/roadmap-videos.md`)

TechnoEdu maps top educational YouTube lectures onto structured, Coursera-style exam roadmaps across **UGC-NET, NEET UG, JEE Main & Advanced, GATE, UPSC CSE, CUET, Computer Science & AI**, and the complete exam directory.

---

## 1. Architecture Overview

| Layer | File(s) | Responsibility |
| --- | --- | --- |
| Database Schema | `server/db.mjs` | `youtube_videos`, `user_video_progress`, `user_roadmap_progress` tables & indexes |
| YouTube Service | `server/services/youtube.mjs` | YouTube Data API v3 fetch, channel authority & quality scoring, lecture filtering, dedupe upsert, curated catalog fallback, RAG indexing |
| Fetch Pipeline CLI | `server/scripts/youtube/fetch-videos.mjs` | CLI curation pipeline (`--exam`, `--subject`, `--topic`, `--clear`, `--dry-run`) |
| Progress & Locking | `server/services/progress.mjs` | 90% video completion, 80% node completion, sequential/node/prerequisite/exam locking, admin manual unlock |
| Roadmap Service | `server/services/roadmap.mjs` | Builds enriched `ExamRoadmapTree` combining `src/data/roadmapData.ts`, `src/data/examsData.ts`, and `youtube_videos` |
| API Routes | `server/api/roadmap.mjs` & `server/apiMiddleware.mjs` | `/api/roadmap/*` REST endpoints + `/api/dashboard` roadmap summary |
| Frontend State & API | `src/types/roadmap.ts`, `src/lib/roadmapApi.ts`, `src/store/roadmapStore.ts` | Typed client & Zustand store with optimistic heartbeat updates |
| UI Components | `src/components/roadmap/*` | `ProgressRing`, `LockOverlay`, `VideoCard`, `VideoPlayer`, `VideoQueue`, `RoadmapNode`, `RoadmapOverview`, `ProgressSidebar`, `RoadmapSelector` |
| Pages | `src/pages/RoadmapPage.tsx`, `src/pages/WatchPage.tsx` | `/roadmap/:examId`, `/roadmap/:examId/node/:nodeId`, `/watch/:videoId` |

---

## 2. Database Schema

- **`youtube_videos`**: Stores normalized video metadata (`id`, `title`, `description`, `thumbnail_url`, `channel_title`, `channel_id`, `duration_seconds`, `view_count`, `like_count`, `published_at`, `topic_tags`, `exam_ids`, `subject_ids`, `topic_ids`, `roadmap_node_ids`, `quality_score`, `is_lecture`, `language`, `caption_available`, `transcript_text`).
- **`user_video_progress`**: Tracks per-user `watch_time_seconds`, `last_position_seconds`, `completed`, `last_watched_at`, `completed_at` (`UNIQUE(user_id, video_id)`).
- **`user_roadmap_progress`**: Tracks per-user node `completion_percent`, `completed`, and `manual_unlocked` (`UNIQUE(user_id, node_id)`).

---

## 3. Locking & Unlock Rules

1. **Sequential Video Locking**: Video `N + 1` in a module remains locked until Video `N` reaches `watch_time >= duration * 0.9` (90% watched) or is marked complete.
2. **Node Locking**: Module `N + 1` remains locked until Module `N` reaches `completionPercent >= 80%` (average completion across the module's videos).
3. **Prerequisite Locking**: Any node with explicit `prerequisites` remains locked until every prerequisite node has `>= 80%` completion.
4. **Exam Enrollment Locking**: Unenrolled students see `examLocked: true` on non-enrolled roadmaps and cannot submit progress mutations until enrolled.
5. **Admin Override**: Admins can unlock any node for a student via `POST /api/roadmap/admin/unlock`.

---

## 4. Video Quality Scoring & Filters

Channel authority weights:
- **Tier 1 (1.0)**: NPTEL, MIT OCW, Khan Academy, IITs, Stanford, Harvard, 3Blue1Brown
- **Tier 2 (0.8)**: Physics Wallah, Unacademy, Vedantu, Byju's, Allen, Aakash, Drishti IAS, StudyIQ, Gate Smashers, Abdul Bari
- **Tier 3 (0.7)**: Crash Course, Bozeman Science, Organic Chemistry Tutor, Neso Academy
- **Tier 4 (0.5)**: Other verified educational channels

Lecture filters exclude live streams, `#shorts`, music category videos, non-HD streams, and videos without captions when fetching via YouTube Data API v3.

---

## 5. API Endpoints

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/roadmap/exams` | `GET` | List exams with roadmaps & enrollment/progress status |
| `/api/roadmap/:examId` | `GET` | Full roadmap tree with nodes, videos, locking, and progress |
| `/api/roadmap/:examId/node/:nodeId` | `GET` | Single node detail with video queue and resources |
| `/api/roadmap/:examId/next-video` | `GET` | Next unlocked incomplete video for the exam |
| `/api/roadmap/next-video/:roadmapId` | `GET` | Alias for next unlocked video |
| `/api/roadmap/progress/:roadmapId` | `GET` | Authenticated full progress tree |
| `/api/roadmap/node/progress` | `GET` | Node progress summary |
| `/api/roadmap/video/:videoId` | `GET` | Video details, node context, and RAG concept snippets |
| `/api/roadmap/video/heartbeat` | `POST` | Periodic (30s) watch-time update; auto-completes at ≥90% |
| `/api/roadmap/video/complete` | `POST` | Mark video complete & unlock next lecture/node |
| `/api/roadmap/admin/unlock` | `POST` | Admin manual node unlock override |
| `/api/roadmap/search` | `GET` | Search curated videos across roadmaps (`?q=...&examId=...`) |

---

## 6. CLI & Weekly Cron Schedule

Set `YOUTUBE_API_KEY` in `.env` for live YouTube Data API v3 fetching (optional; falls back cleanly to TechnoEdu's curated educational catalog when unset).

```bash
# Initial full population
npm run youtube:fetch -- --exam=all --clear

# Targeted subject & topic fetch
npm run youtube:fetch -- --exam=jee-main --subject=physics --topic=thermodynamics

# Dry run
npm run youtube:fetch -- --exam=all --dry-run
```

Suggested weekly cron job (Sundays at 03:00):
```cron
0 3 * * 0 cd /path/to/technoedu && npm run youtube:fetch -- --exam=all
```

# Backend Architecture Guide

TechnoEdu's backend is a **single Node.js (`>=22.13`) process** built on Node standard library modules (`node:http`, `node:crypto`, `node:sqlite`) plus `faiss-node` — no Express/Fastify runtime overhead.

---

## 1. Entry Points & Request Lifecycle

```text
Incoming HTTP Request
  │
  ├── Production: server/prodServer.mjs
  │     ├── /*       → Static files from dist/ (immutable /assets/* cache, SPA fallback, CSP/HSTS)
  │     └── /api/*   → createApiRequestHandler()
  │
  └── Development: vite.config.ts (command === 'serve' only)
        └── /api/*   → apiMiddleware() (wraps the exact same createApiRequestHandler())
```

Inside [`server/apiMiddleware.mjs`](../server/apiMiddleware.mjs):
1. **Security headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Resource-Policy: same-origin`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, HSTS in production.
2. **CORS:** credentialed reflection strictly for trusted origins (`APP_URL` / `VITE_APP_URL`, same `Host`, or `localhost`/`127.0.0.1` outside production).
3. **CSRF check:** rejects cross-origin `POST`/`PUT`/`DELETE` requests when `Origin` is untrusted (`403`).
4. **Rate limiting:** per-IP in-memory sliding buckets on auth endpoints (`429` + `Retry-After`).
5. **Body parsing:** JSON parser capped at **1 MB** (`413` on oversized bodies, `400` on invalid JSON).
6. **Domain dispatch:** routes directly or delegates to `handleAdminRoutes`, `handleRoadmapRoutes`, or `handleRagRoutes`.

---

## 2. Startup & Environment Validation

Implemented in [`server/env.mjs`](../server/env.mjs) and invoked by both `prodServer.mjs` and `createApiRequestHandler()`:

- Loads `.env` and `.env.local` without overriding existing environment variables (skipped when `TECHNOEDU_SKIP_ENV_FILES=1`).
- **Hard fail in production (`NODE_ENV=production`)** if any of these are missing or contain placeholder values:
  - `AUTH_SESSION_SECRET` (must be a 64-character hex string)
  - `EMAIL_PROVIDER_API_KEY` and `EMAIL_FROM`
  - `APP_URL` (or `VITE_APP_URL`)
- **Startup initialization:**
  1. Opens SQLite DB (`getDb()`) and runs idempotent schema creation + migrations (`initDatabase(db)`).
  2. Runs `seedCuratedVideosIfEmpty(db)` which also runs `repairBrokenCuratedVideos(db)` to remove dead/placeholder YouTube IDs and normalize thumbnail URLs to `i.ytimg.com`.
  3. Runs `cleanupExpiredAuthData(db)` immediately and schedules periodic cleanup every **6 hours** (`.unref()` so it never blocks shutdown).

---

## 3. Database Layer (`server/db.mjs`)

Uses Node's built-in **`node:sqlite` (`DatabaseSync`)** with `PRAGMA foreign_keys = ON`.

- **DB file resolution:**
  1. `TECHNOEDU_DB_PATH` (used in production to point at the persistent `/data` volume)
  2. `/tmp/technoedu.db` (if `VERCEL` env var is set)
  3. `data/technoedu.db` (local development default)

### All 27 Tables by Domain

| Domain | Tables |
| :--- | :--- |
| **Auth & Security** | `users` (inline `avatar_url` migration), `sessions`, `email_verifications`, `password_resets` |
| **Course Catalog** | `courses`, `course_subjects`, `course_topics`, `learning_resources` |
| **Personalization & Isolation** | `user_learning_profiles`, `user_course_enrollments`, `user_preferences` |
| **Student Activity & Streaks** | `user_learning_progress`, `user_study_planner_tasks`, `user_mock_attempts`, `user_daily_activity` |
| **Video & Blueprint Roadmaps** | `youtube_videos`, `user_video_progress`, `user_roadmap_progress`, `user_roadmap_step_progress` |
| **RAG & AI Mock Tests** | `rag_chunks`, `rag_chunks_fts` (FTS5 BM25 virtual table), `rag_ingestion_log`, `rag_embedding_cache`, `rag_metrics`, `rag_feedback`, `rag_mock_tests`, `rag_mock_results` |

---

## 4. Authentication, Sessions & Roles (`server/auth.mjs`)

- **Password hashing:** `crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512')` with a 16-byte random salt, verified using `crypto.timingSafeEqual`.
- **Opaque token hashing:** session tokens, OTP codes, and password-reset tokens are stored hashed using HMAC-SHA256 keyed by `AUTH_SESSION_SECRET` (`hashToken`).
- **Session cookies:**
  - Production/HTTPS: `__Host-technoedu_token` (`HttpOnly; Secure; SameSite=Lax; Path=/`).
  - Local HTTP: `technoedu_token` (`HttpOnly; SameSite=Lax; Path=/`).
  - On `/api/auth/refresh`, the token **rotates** in SQLite, preserves its original lifetime class (`1 day` vs `30 days`), and caps total session lifetime at **90 days** from creation.
- **Google OAuth & Email:** verifies Google ID tokens server-side against `GOOGLE_CLIENT_ID` (never trusts arbitrary `body.avatarUrl`). Sends verification OTPs and password-reset emails via Resend (`https://api.resend.com/emails`) inside a safe wrapper that logs failures without leaking account existence.
- **Admin auto-promotion:** verified accounts matching comma-separated `ADMIN_EMAILS` are automatically promoted to `role = 'admin'`.
- **Guards:** `requireAuth(req, res)` (valid session + verified email) and `requireAdmin(req, res)` (`requireAuth` + `role === 'admin'`).

---

## 5. Enrollment-Based Course Isolation

Students only see data for courses they enrolled in during onboarding or **Learning Settings (`/settings/learning`)**:

- `GET /api/courses` returns the list of active courses so onboarding & enrollment UIs can offer new exams.
- `GET /api/courses/:slug` and `GET /api/courses/:slug/subjects` return **`403`** for non-admin users who are not enrolled.
- `GET /api/resources` and `GET /api/search` strictly scope results to the student's active/enrolled course (or `visibility = 'all_courses'`).
- `POST /api/progress` and `POST /api/mock/attempt` reject unenrolled `courseId` values (`403`).
- `server/services/blueprints.mjs` filters `listBlueprintSummaries` to enrolled exams and returns `403` from progress/checklist/CBT endpoints for unenrolled non-admin students.
- `server/services/roadmap.mjs` filters `listExamsWithRoadmaps` and sets `examLocked = true` on unenrolled roadmaps.
- Admins (`role === 'admin'`) bypass enrollment restrictions across catalog, roadmap, and blueprint endpoints.

---

## 6. Star-Based Daily Streak (`server/services/streak.mjs`)

- `recordDailyActivity(db, userId)` upserts `(user_id, YYYY-MM-DD)` in `user_daily_activity`, incrementing `actions_count`. Triggered by:
  - `GET /api/dashboard` & `GET /api/streak`
  - `POST /api/progress`
  - `POST /api/planner/task` (when marking completed)
  - `POST /api/mock/attempt`
  - `POST /api/roadmap/video/heartbeat` & `/complete`
  - `POST /api/roadmap/blueprints/:examId/step/:stepId/study` & `/cbt-submit`
- `getUserStreak(db, userId)` merges `user_daily_activity` with distinct UTC dates from `user_learning_progress`, `user_video_progress`, `user_roadmap_step_progress`, and `user_mock_attempts`, returning:
  - `currentStreak` (consecutive days ending today or yesterday)
  - `longestStreak`
  - `totalStars` (1 star per distinct active day)
  - `activeToday`
  - `last7Days` (7-element star strip array)
  - `milestoneNext` (`3, 7, 14, 30, 60, 100, 180, 365`)

---

## 7. Roadmaps, YouTube Repair & 36 Exam Blueprints

### YouTube Video Service (`server/services/youtube.mjs`)
- Combines `src/data/roadmapData.ts` with `CURATED_LECTURE_BANK` into `youtube_videos`.
- `repairBrokenCuratedVideos(db)` runs once per DB instance on startup: deletes known dead/placeholder IDs, rewrites any non-YouTube thumbnail URL to `https://i.ytimg.com/vi/<id>/hqdefault.jpg`, and re-upserts verified live entries.

### Video Roadmap Locking (`server/services/roadmap.mjs`, `server/services/progress.mjs`)
- Video completes when **`watchTime >= 90%`** of duration.
- Roadmap node completes when average completion across its videos is **`>= 80%`**.
- Sequential rules lock subsequent videos/nodes until prerequisites complete (admins can manually unlock via `/api/roadmap/admin/unlock`).

### 36 Exam Blueprints (`server/services/blueprints.mjs`)
- Transpiles `src/data/blueprints/*.ts` at runtime using `typescript` + `node:vm` so frontend UI and backend grading share a **single source of truth**.
- Enforces three strict server-side gates:
  1. Enrollment check (or admin role).
  2. All checklist tasks completed for Step `N` before Step `N`'s mini-CBT unlocks.
  3. Server-side grading of `cbt-submit` against the blueprint answer key — passing (`passPercent`, typically 60%+) unlocks Step `N+1`.

---

## 8. RAG & AI Mock Test Engine (`server/rag/`)

- **Dual provider config (`config.mjs`):**
  - Local **Ollama** (`nomic-embed-text` + `llama3.2:3b`), or
  - Any **OpenAI-compatible API** (production uses Gemini: `gemini-3.5-flash-lite` + `gemini-embedding-001`).
  - Rolling-window embedding throttle (`RAG_EMBEDDING_API_MAX_INPUTS_PER_MINUTE`, default `90/min`) + retry with backoff for `429`/`503`.
  - `getPublicRagConfig()` strips API keys before exposing config to `/api/rag/status`.
- **Retrieval pipeline (`retriever.mjs`):**
  1. Query Cache (TTL `RAG_QUERY_CACHE_TTL`, default `3600s`)
  2. Query Expansion
  3. Hybrid Search (`hybrid-search.mjs`): FAISS cosine similarity (with SQLite BLOB dot-product fallback in `vectorstore.mjs`) weighted at `RAG_HYBRID_WEIGHT` (`0.7`) + SQLite FTS5 BM25 keyword score (`0.3`)
  4. Reranking (`reranker.mjs`)
  5. Contextual Compression (`compressor.mjs`)
- **Question generation & mock tests (`routes.mjs`):** supports SSE streaming, batch generation, question refinement/variations/validation, feedback, and persistent test storage + grading in `rag_mock_tests` / `rag_mock_results`.

For deep details, see [`rag-ingestion.md`](./rag-ingestion.md) and [`rag-phase3.md`](./rag-phase3.md).

---

## 9. Admin Management API (`server/admin.mjs`)

All `/api/admin/*` endpoints require `requireAdmin(req, res)`:
- Platform overview KPIs (`/overview`)
- Student CRUD, enrollment assignment, and session revocation (`/users/*`)
- Courses, subjects, topics, and learning resources CRUD (`/courses/*`, `/subjects/*`, `/topics/*`, `/resources/*`)
- Blog creation, editing, featuring, moderation, and deletion (`/blogs/*`)
- Course progress analytics and leaderboard (`/progress`)
- Curated YouTube video inspection and editing (`/videos/*`)

---

## 10. Related Docs

- [API Endpoint Reference](./api-reference.md)
- [Production Deployment Guide](../DEPLOYMENT.md)
- [RAG Ingestion Pipeline](./rag-ingestion.md)
- [RAG Phase 3 Query Engine](./rag-phase3.md)
- [YouTube Lecture Roadmaps](./roadmap-videos.md)

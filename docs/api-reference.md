# API Reference

All endpoints live under `/api/*` and return `application/json` (or `text/event-stream` for streaming RAG generation). Responses include `Cache-Control: no-store` and strict security headers.

**Auth legend:**
- `Public` — no session required
- `Optional` — returns extra user-scoped state when signed in
- `Auth` — requires valid session cookie/bearer token + verified email (`401`/`403` otherwise)
- `Admin` — requires `Auth` + `role === 'admin'` (`403` otherwise)

---

## 1. Authentication & Profile (`server/apiMiddleware.mjs`)

| Method | Path | Auth | Notes |
| :---: | :--- | :---: | :--- |
| `GET` | `/api/auth/config` | Public | Returns Google OAuth client ID presence & email provider status (no secrets) |
| `POST` | `/api/auth/signup` | Public | Creates account; sends OTP via Resend when email provider is configured |
| `POST` | `/api/auth/verify-email` / `/api/auth/verify-otp` | Public | Verifies 6-digit OTP; mints session cookie |
| `POST` | `/api/auth/resend-verification` | Public | Enumeration-safe OTP resend |
| `POST` | `/api/auth/login` | Public | Rate-limited email/password login (`PBKDF2-SHA512`) |
| `POST` | `/api/auth/google` | Public | Verifies Google ID token audience server-side |
| `POST` | `/api/auth/refresh` | Auth | Rotates session token; preserves original TTL class; 90-day absolute cap |
| `POST` | `/api/auth/logout` | Public | Deletes session & clears legacy and `__Host-` cookies |
| `GET` | `/api/auth/me` | Auth | Current user, `learningProfile`, and `enrollments` |
| `POST` | `/api/auth/avatar` | Auth | Saves validated data/HTTPS avatar URL or clears it (`null`) |
| `POST` | `/api/auth/forgot-password` | Public | Enumeration-safe password reset email trigger |
| `POST` | `/api/auth/reset-password` | Public | Validates hashed reset token and updates password |

---

## 2. Onboarding, Personalization & Courses (`server/apiMiddleware.mjs`)

| Method | Path | Auth | Notes |
| :---: | :--- | :---: | :--- |
| `POST` | `/api/onboarding` | Auth | Saves initial goals, primary course, subjects, and enrollment |
| `GET` | `/api/learning-profile` | Auth | Fetches user learning profile & enrollments |
| `PUT` | `/api/learning-profile` | Auth | Updates preparation level, target year, daily availability |
| `POST` | `/api/learning-profile/switch-course` | Auth | Switches `activeCourseId` among enrolled courses |
| `POST` | `/api/learning-profile/change-primary` | Auth | Updates primary examination goal |
| `POST` | `/api/learning-profile/enroll` | Auth | Adds a secondary course enrollment |
| `POST` | `/api/learning-profile/unenroll` | Auth | Removes a secondary enrollment (preserves historical progress) |
| `POST` | `/api/learning-profile/update-subjects` | Auth | Updates selected subjects for a course |
| `GET` | `/api/courses` | Auth | Lists active courses (powers Onboarding & Learning Settings) |
| `GET` | `/api/courses/:slug` | Auth | Course details + subjects/topics (**`403` if unenrolled non-admin**) |
| `GET` | `/api/courses/:slug/subjects` | Auth | Subjects + topics (**`403` if unenrolled non-admin**) |
| `GET` | `/api/resources` | Auth | Course-isolated learning resources (`403` for unenrolled `courseId`) |
| `GET` | `/api/search?q=` | Auth | Course-isolated resource search |

---

## 3. Dashboard, Progress, Planner & Daily Streak (`server/apiMiddleware.mjs`)

| Method | Path | Auth | Notes |
| :---: | :--- | :---: | :--- |
| `GET` | `/api/dashboard` | Auth | Active course, planner, real attempt stats, roadmap summary, and `streak`; records daily activity |
| `GET` | `/api/streak` | Auth | Returns `{ currentStreak, longestStreak, totalStars, activeToday, last7Days, milestoneNext }`; records daily activity |
| `GET` | `/api/progress` | Auth | Returns saved learning progress (`?courseId=`) |
| `POST` | `/api/progress` | Auth | Upserts progress (**enrollment-checked**); records daily activity |
| `POST` | `/api/planner/task` | Auth | Creates a study task or toggles completion (records daily activity on complete) |
| `POST` | `/api/mock/attempt` | Auth | Saves mock attempt (**enrollment-checked**); records daily activity |
| `GET` / `POST` / `DELETE` | `/api/blogs` | Auth | Protected blog access & management (deletion is admin-only) |

---

## 4. Video Roadmaps & 36 Exam Blueprints (`server/api/roadmap.mjs`)

| Method | Path | Auth | Notes |
| :---: | :--- | :---: | :--- |
| `GET` | `/api/roadmap/exams` | Optional | Roadmaps list (filtered to enrolled courses for non-admin users) |
| `GET` | `/api/roadmap/search` | Optional | Search curated YouTube lectures (`q`, `examId`, `subjectId`, `limit`) |
| `GET` | `/api/roadmap/blueprints` | Optional | Blueprint catalog + progress summaries (enrolled-only for students) |
| `GET` | `/api/roadmap/blueprints/:examId/progress` | Optional | Step lock states & CBT stats (**`403` if unenrolled non-admin**) |
| `POST` | `/api/roadmap/blueprints/:examId/step/:stepId/study` | Auth | Saves 3-task checklist; unlocks CBT once complete; records daily activity |
| `POST` | `/api/roadmap/blueprints/:examId/step/:stepId/cbt-submit` | Auth | Server-side CBT grading; unlocks next step on pass (`passPercent%+`); records daily activity |
| `GET` | `/api/roadmap/node/progress` | Auth | Node completion summary |
| `GET` | `/api/roadmap/video/:videoId` | Optional | Single video detail + roadmap node context |
| `POST` | `/api/roadmap/video/heartbeat` | Auth | Updates watch time; records daily activity |
| `POST` | `/api/roadmap/video/complete` | Auth | Marks video complete (`>=90%`) and unlocks next; records daily activity |
| `POST` | `/api/roadmap/admin/unlock` | Admin | Manual node unlock override |
| `GET` | `/api/roadmap/progress/:roadmapId` | Auth | Full progress tree |
| `GET` | `/api/roadmap/:examId/next-video` | Auth | Next unlocked incomplete video (alias: `/api/roadmap/next-video/:roadmapId`) |
| `GET` | `/api/roadmap/:examId/node/:nodeId` | Optional | Single node with mapped videos & resources |
| `GET` | `/api/roadmap/:examId` | Optional | Full enriched video roadmap tree |

---

## 5. RAG & AI Mock Tests (`server/rag/routes.mjs`)

| Method | Path | Auth | Notes |
| :---: | :--- | :---: | :--- |
| `GET` | `/api/rag/status` | Public | Provider status, reachability, available models (secrets redacted) |
| `GET` | `/api/rag/metrics` | Public | Retrieval/generation observability metrics |
| `GET` | `/api/rag/search` | Auth | Hybrid FAISS + FTS5 semantic search |
| `GET` | `/api/rag/chunks` | Auth / Admin | Inspect indexed chunks |
| `POST` | `/api/rag/ingest` | Admin | Trigger ingestion into vector store |
| `POST` | `/api/rag/generate-questions` | Auth | Generates RAG-grounded questions (supports SSE streaming) |
| `POST` | `/api/rag/generate-questions/batch` | Auth | Batch question generation |
| `POST` | `/api/rag/refine-question` | Auth | Refine an existing question |
| `POST` | `/api/rag/variations` | Auth | Generate difficulty/style variations |
| `POST` | `/api/rag/validate-question` | Auth | Validate correctness & clarity |
| `POST` | `/api/rag/feedback` | Auth | Store question quality feedback |
| `GET` / `POST` | `/api/rag/tests` | Auth | List user test history / create new sealed mock test |
| `GET` / `DELETE` | `/api/rag/tests/:testId` | Auth | Load test (answers sealed pre-submit) / delete test |
| `POST` | `/api/rag/tests/:testId/submit` | Auth | Grade test server-side & persist result |
| `GET` | `/api/rag/tests/:testId/results` | Auth | Full answer key, explanations & attempt report |

---

## 6. Admin Console (`server/admin.mjs`)

All routes require **`Admin`** (`requireAdmin`).

| Method | Path | Notes |
| :---: | :--- | :--- |
| `GET` | `/api/admin/overview` | Platform metrics summary |
| `GET` | `/api/admin/users` | Filter/search students (`q`, `role`, `courseId`, `verified`) |
| `GET` / `PUT` / `DELETE` | `/api/admin/users/:id` | Inspect, edit, or remove student (self-guards apply) |
| `POST` / `DELETE` | `/api/admin/users/:id/enroll[/:courseId]` | Enroll/unenroll a student in a course |
| `POST` | `/api/admin/users/:id/revoke-sessions` | Invalidate all active sessions for a student |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/admin/courses[/:id]` | Course CRUD (`GET /courses/:id/structure` returns full tree) |
| `POST` / `PUT` / `DELETE` | `/api/admin/subjects[/:id]` | Subject CRUD |
| `POST` / `PUT` / `DELETE` | `/api/admin/topics[/:id]` | Topic CRUD |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/admin/resources[/:id]` | Learning resource CRUD |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/admin/blogs[/:id]` | Blog CRUD, moderation & featured toggles |
| `GET` | `/api/admin/progress` | Course metrics & student leaderboard |
| `GET` / `PUT` / `DELETE` | `/api/admin/videos[/:id]` | Curated YouTube video management |

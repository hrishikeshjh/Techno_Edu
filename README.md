<div align="center">

# TechnoEdu (Techno Wallah)

### Full-Stack Examination Preparation Platform, Visual Roadmaps & RAG AI Mock Test Engine

[![Live App](https://img.shields.io/badge/Live-Railway_Production-0B0D0E?logo=railway&logoColor=white&style=for-the-badge)](https://technoedu-production.up.railway.app)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522.13-339933?logo=nodedotjs&logoColor=white&style=for-the-badge)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=black&style=for-the-badge)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white&style=for-the-badge)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-38B2AC?logo=tailwindcss&logoColor=white&style=for-the-badge)](https://tailwindcss.com/)
[![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite&logoColor=white&style=for-the-badge)](https://nodejs.org/api/sqlite.html)
[![FAISS](https://img.shields.io/badge/Vector_Search-FAISS_%2B_FTS5-4F46E5?style=for-the-badge)](https://github.com/facebookresearch/faiss)

**A non-commercial, full-stack exam preparation platform pairing 36 structured exam blueprints (2025–2026 patterns), curated open-source study materials, locked video-lecture ladders, proctored fullscreen CBT mock tests, star-based daily streaks, and a hybrid RAG AI question generator.**

[Features](#key-features) • [Architecture](#architecture) • [Exam Coverage](#exam-coverage-36-blueprints) • [Routes](#routing-map) • [Quick Start](#getting-started) • [Docs](#documentation) • [Deployment](#deployment)

</div>

---

## Key Features

| Area | What's Built |
| :--- | :--- |
| **36 Visual Exam Blueprints** | End-to-end node-and-arrow roadmap graphs (`START → Step → CBT Gate → ... → Exam Ready`), proportional study-time bars, subject breakdowns, expandable syllabus trees, and kid-simple explanations aligned to 2025–2026 patterns. |
| **Sequential Lock + CBT Gates** | Students cannot jump ahead — every step requires completing its 3-task checklist and passing a server-graded mini-CBT (**60%+**) before the next step unlocks. |
| **Fullscreen Proctored CBT Tests** | Blind launch cards (answers hidden pre-test), auto-fullscreen enforcement, 3-strike anti-cheat (`visibilitychange`, blur, fullscreen exit, copy/cut/paste, shortcuts), 4-state question palette, auto-submit on strike 3, and post-submit violation reports. |
| **Hybrid RAG AI Test Generator** | Combines **FAISS vector similarity** (with SQLite BLOB fallback) and **SQLite FTS5 BM25** keyword search, query expansion, reranking, contextual compression, and SSE streaming across **Gemini / OpenAI-compatible APIs** or local **Ollama**. |
| **YouTube Video Lecture Roadmaps** | Curated lectures mapped sequentially (≥90% watched completes a video; ≥80% average unlocks the next node). YouTube-only thumbnail CDN (`i.ytimg.com`) with resolution fallback and automatic startup repair of dead IDs. |
| **Star-Based Daily Streak** | Persistent SQLite streak tracker (`user_daily_activity` + historical study/video/roadmap/mock dates) displayed with gold stars, a 7-day star strip, total stars, best streak, and milestone progress bar across Dashboard, Profile, and Navbar. |
| **Strict Course Isolation** | If a student enrolls in JEE, they see **only JEE** (and vice versa) across exams, roadmaps, directories, search, mock generators, and history until they add another exam in Student Personalization Settings. Enforced both in UI and server APIs (`403` for unenrolled non-admins). |
| **Full Admin Panel (`/admin`)** | Role-gated management console for students, enrollments, active session revocation, courses/subjects/topics/resources CRUD, blogs moderation, progress leaderboard, and curated YouTube videos. |
| **Hardened Authentication** | PBKDF2-SHA512 (`100k` rounds), HMAC-SHA256-peppered session/OTP hashes, `__Host-` `HttpOnly`/`Secure`/`SameSite=Lax` cookies, refresh token rotation, Google OAuth, Resend OTP verification & password reset, and profile avatars. |
| **Open Resource Library** | 128-exam complete directory, curated open textbooks/PYQs (NCERT, NPTEL/SWAYAM, MIT OCW, OpenStax, Khan Academy, e-GyanKosh, NDLI, PRS), and R2-synced knowledge blog. |

---

## Architecture

TechnoEdu runs as a **single Node.js (`>=22.13`) process** with zero Express dependency — raw `node:http` in production ([`server/prodServer.mjs`](./server/prodServer.mjs)) and a Vite middleware plugin in dev ([`vite.config.ts`](./vite.config.ts)), sharing the exact same request handler ([`server/apiMiddleware.mjs`](./server/apiMiddleware.mjs)).

```mermaid
flowchart LR
  Browser["React 18 + TS SPA<br/>(Vite / Tailwind / Framer Motion)"] --> Server["Node >=22.13 HTTP Server<br/>server/prodServer.mjs"]
  Server -->|"/* static"| Dist["Built SPA (dist/)"]
  Server -->|"/api/*"| MW["server/apiMiddleware.mjs<br/>Security • CORS • CSRF • Auth • Rate Limit"]
  MW --> Auth["Auth & Profile<br/>Courses • Streak"]
  MW --> Admin["/api/admin/*<br/>server/admin.mjs"]
  MW --> Roadmap["/api/roadmap/*<br/>server/api/roadmap.mjs"]
  MW --> RAG["/api/rag/*<br/>server/rag/routes.mjs"]
  Auth --> DB[("SQLite (node:sqlite)<br/>27 tables")]
  Admin --> DB
  Roadmap --> DB
  Roadmap --> YT["YouTube Data / i.ytimg.com<br/>+ 36 TS Blueprints"]
  RAG --> DB
  RAG --> FAISS[("FAISS + FTS5<br/>Hybrid Vector Store")]
  RAG --> LLM["Gemini / OpenAI-Compatible API<br/>or Local Ollama"]
  Auth --> Resend["Resend Email API<br/>(OTP & Password Reset)"]
```

See **[`docs/backend.md`](./docs/backend.md)** for the full deep-dive and **[`docs/api-reference.md`](./docs/api-reference.md)** for every endpoint.

---

## Exam Coverage (36 Blueprints)

All 36 exams live under [`src/data/blueprints/`](./src/data/blueprints/) and are shared as a **single source of truth** between the React UI and the server-side grading engine ([`server/services/blueprints.mjs`](./server/services/blueprints.mjs)).

| Group | Count | Exams |
| :--- | :---: | :--- |
| **Core Flagship & Academic Tracks** | 7 | JEE, NEET, GATE, UPSC, UGC-NET, CUET, CS & AI |
| **Central Govt, Banking, Railways, Defence & Teaching** | 8 | SSC CGL, Banking, RRB, Defence, CTET, SSC JE, EPFO, LIC AAO |
| **West Bengal State Exams** | 4 | WBCS, WBPSC, WBP, WBHRB |
| **Law, Management & Design Entrances** | 8 | CLAT, AILET, SLAT, CAT, XAT, SNAP, NMAT, NIFT |
| **Study Abroad & English Proficiency** | 9 | GRE, GMAT, SAT, ACT, LSAT, TOEFL, IELTS, PTE, DET |

In addition, [`src/data/completeExamDirectory.ts`](./src/data/completeExamDirectory.ts) indexes **128 examinations** across West Bengal, All India, and International categories.

---

## Routing Map

| Group | Routes | Access |
| :--- | :--- | :--- |
| **Public & Legal** | `/`, `/about`, `/contact`, `/privacy`, `/terms`, `/cookies`, `/disclaimer`, `/refund-policy`, `/accessibility`, `/blogs`, `/blogs/:slug` | Public |
| **Auth & Onboarding** | `/login`, `/signup`, `/verify-email`, `/forgot-password`, `/onboarding` | Public / Auth |
| **Personal Workspace** | `/dashboard`, `/planner`, `/my-learning`, `/profile`, `/settings/learning` | Authenticated |
| **Course-Isolated Hubs** | `/courses/:slug`, `/courses/:slug/subjects`, `/courses/:slug/resources`, `/courses/:slug/pyq`, `/courses/:slug/mock-tests`, `/courses/:slug/lectures` | Enrolled only |
| **Roadmaps & Curriculum** | `/roadmaps`, `/roadmaps/:examId`, `/roadmaps/:examId/curriculum`, `/exams/:examId/roadmap`, `/roadmap/:examId`, `/roadmap/:examId/node/:nodeId`, `/watch/:videoId` | Enrolled only (admin bypass) |
| **Directories & Library** | `/exams`, `/exams/:id`, `/exams/ugc-net`, `/library`, `/study-materials`, `/platforms`, `/directory` | Enrolled only (admin bypass) |
| **Proctored CBT & RAG** | `/mock-test-generator`, `/mock-test/:testId`, `/mock-test/results/:testId`, `/mock-test-history` | Authenticated (standalone fullscreen for `/mock-test/:testId`) |
| **Admin Console** | `/admin` | Admin only (`ADMIN_EMAILS`) |

---

## Project Structure

```text
technoedu/
├── .github/
│   ├── ISSUE_TEMPLATE/              # Bug report & exam resource templates
│   ├── PULL_REQUEST_TEMPLATE.md     # PR verification checklist
│   └── workflows/
│       └── verify-pdf-directory.yml # Weekly PDF catalog verification CI
├── docs/
│   ├── backend.md                   # Complete backend architecture guide
│   ├── api-reference.md             # Categorized REST & SSE API reference
│   ├── rag-ingestion.md             # RAG document ingestion pipeline
│   ├── rag-phase3.md                # Hybrid retrieval, reranking & caching
│   └── roadmap-videos.md            # YouTube roadmap & progress locking docs
├── server/
│   ├── prodServer.mjs               # Production HTTP server (dist/ + /api/*)
│   ├── apiMiddleware.mjs            # Core router, CORS, CSRF, headers, rate limit
│   ├── env.mjs                      # Env loader & strict prod validation
│   ├── db.mjs                       # node:sqlite schema (27 tables) & seeding
│   ├── auth.mjs                     # PBKDF2, HMAC sessions, __Host- cookies, roles
│   ├── admin.mjs                    # /api/admin/* management endpoints
│   ├── api/
│   │   └── roadmap.mjs              # /api/roadmap/* & blueprint CBT endpoints
│   ├── services/
│   │   ├── blueprints.mjs           # TS blueprint loader & server-side grading
│   │   ├── roadmap.mjs              # Enriched video roadmap builder
│   │   ├── progress.mjs             # 90% video / 80% node locking engine
│   │   ├── streak.mjs               # Star-based daily study streak service
│   │   └── youtube.mjs              # Curated lectures, scoring & startup repair
│   ├── rag/                         # FAISS, FTS5 hybrid search, reranker, SSE gen
│   └── scripts/                     # RAG ingestion & YouTube fetch CLIs
├── src/
│   ├── components/
│   │   ├── admin/                   # Overview, Students, Courses, Resources, Blogs, Progress tabs
│   │   ├── auth/                    # ProtectedRoute guard
│   │   ├── common/                  # DailyStreakCard, CourseLockedGate, UserAvatar, CourseSwitcher, etc.
│   │   ├── layout/                  # Navbar, MobileNav, Footer
│   │   ├── rag/                     # MockTestGenerator, MockTestRunner (3-strike CBT), History
│   │   ├── roadmap/                 # ExamCurriculumVisualizer, StepCbtModal, VideoCard, VideoPlayer
│   │   └── ugc-net/                 # Dedicated UGC-NET hub sections
│   ├── context/                     # AuthContext, ThemeContext, NotificationContext
│   ├── data/                        # Blueprints (36), examsData, completeExamDirectory (128), materials
│   ├── lib/                         # blueprintApi, adminApi, ragApi, roadmapApi, personalization/*
│   ├── pages/                       # Route page components
│   ├── store/                       # Zustand stores (ragStore, roadmapStore)
│   └── utils/                       # pdfResolver, youtubeThumb (YT-only CDN fallback)
├── tests/
│   ├── admin/                       # Admin RBAC & CRUD tests
│   ├── auth/                        # Auth, CSRF, cookies, rate-limit & avatar tests
│   ├── rag/                         # Provider & frontend CBT/RAG tests
│   └── roadmap/                     # Blueprints, locking & backend roadmap tests
├── Dockerfile                       # Multi-stage container (optional Ollama build arg)
├── docker-compose.yml               # Local/VPS Docker stack with Ollama
├── railway.json                     # Railway deploy & healthcheck config
├── vercel.json                      # Redirects legacy static URL -> Railway
├── DEPLOYMENT.md                    # Production Railway/Docker deployment guide
├── CONTRIBUTING.md                  # Contribution workflow & PR checklist
├── SECURITY.md                      # Security architecture & reporting policy
└── package.json
```

---

## Getting Started

### Prerequisites
- **Node.js `>= 22.13`** (required for built-in `node:sqlite`)
- **npm**
- Optional: a [Gemini API key](https://aistudio.google.com/apikey) (recommended) or local [Ollama](https://ollama.com/) for RAG generation

### Local Setup

```bash
# 1. Clone and install
git clone https://github.com/hrishikeshjh/technoedu.git
cd technoedu
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env — at minimum leave defaults for local dev, or add Gemini/Google/Resend keys.

# 3. Run development server (Vite + API middleware on port 3000)
npm run dev

# 4. Build for production (runs tsc + vite build)
npm run build

# 5. Start production server locally
npm start
```

### Common Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Vite dev server with live API middleware (`http://localhost:3000`) |
| `npm run build` | Type-check (`tsc`) and build production bundle into `dist/` |
| `npm start` | Run `node server/prodServer.mjs` serving `dist/` + `/api/*` |
| `npm test` | Run Vitest suite (`tests/rag/frontend.test.tsx`, `tests/roadmap/*`) |
| `npm run test:auth` | Run auth, CSRF, cookie, rate-limit & avatar tests |
| `npm run test:admin` | Run admin RBAC & CRUD tests |
| `node --test tests/roadmap/blueprints.test.mjs` | Verify all 36 blueprints & strict sequential lock rules |
| `npm run test:rag:providers` | Verify Ollama / OpenAI-compatible provider layer |
| `npm run rag:ingest` | Run full RAG ingestion pipeline (see [`docs/rag-ingestion.md`](./docs/rag-ingestion.md)) |
| `npm run youtube:fetch:all` | Refresh curated lectures using `YOUTUBE_API_KEY` |

---

## Environment Variables

Copy [`.env.example`](./.env.example) to `.env` or configure in Railway. Never commit real secrets.

| Variable | Scope | Required in Prod | Description |
| :--- | :--- | :---: | :--- |
| `NODE_ENV` | Server | Yes (`production`) | Enables `__Host-` secure cookies, HSTS, strict env checks |
| `PORT` | Server | Optional (`3000`) | HTTP listening port |
| `APP_URL` / `VITE_APP_URL` | Server / Public | Yes | Public HTTPS origin for CORS, CSRF, and reset links |
| `AUTH_SESSION_SECRET` | Server | Yes | 64-char random hex (`openssl rand -hex 32`) HMAC pepper |
| `EMAIL_PROVIDER_API_KEY` / `EMAIL_FROM` | Server | Yes | Resend-compatible API key and verified sender address |
| `ADMIN_EMAILS` | Server | Optional | Comma-separated verified emails auto-promoted to `admin` |
| `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` | Server / Public | Optional | Google OAuth 2.0 Web Client ID |
| `TECHNOEDU_DB_PATH` | Server | Recommended | Persistent SQLite file path (e.g. `/data/technoedu.db`) |
| `RAG_OPENAI_BASE_URL` / `RAG_OPENAI_API_KEY` | Server | Recommended | OpenAI-compatible API endpoint/key (e.g. Gemini) |
| `RAG_LLM_API_MODEL` / `RAG_EMBEDDING_API_MODEL` | Server | Optional | e.g. `gemini-3.5-flash-lite` + `gemini-embedding-001` |
| `RAG_EMBEDDING_API_MAX_INPUTS_PER_MINUTE` | Server | Optional (`90`) | Client-side rolling-window embedding rate throttle |
| `RAG_VECTOR_STORE_PATH` | Server | Optional | Path to FAISS index directory (default `./data/vectorstore`) |
| `YOUTUBE_API_KEY` | Server | Optional | Live YouTube Data API v3 fetch (falls back to curated bank) |
| `CLOUDFLARE_ACCOUNT_ID`, `R2_*` | Server / Public | Optional | Cloudflare R2 storage & CDN URLs for blogs |

---

## Deployment

TechnoEdu is stateful (**SQLite + FAISS on disk**), so it runs on a persistent container host with a mounted volume — currently **Railway** at [`https://technoedu-production.up.railway.app`](https://technoedu-production.up.railway.app) (`vercel.json` permanently redirects the legacy static host to Railway).

See **[`DEPLOYMENT.md`](./DEPLOYMENT.md)** for full Railway + Docker Compose setup, volume mounts (`/data`), RAG ingestion over SSH, and post-deploy verification.

---

## Documentation

| Document | Contents |
| :--- | :--- |
| [`docs/backend.md`](./docs/backend.md) | Complete backend architecture, security model, DB tables, streaks, blueprints & RAG |
| [`docs/api-reference.md`](./docs/api-reference.md) | Every `/api/*` endpoint grouped by domain with auth & access rules |
| [`docs/rag-ingestion.md`](./docs/rag-ingestion.md) | Chunking, embedding, `--resume`, and ingestion scripts |
| [`docs/rag-phase3.md`](./docs/rag-phase3.md) | Hybrid retrieval, reranking, compression, caching & streaming |
| [`docs/roadmap-videos.md`](./docs/roadmap-videos.md) | YouTube lecture mapping, quality scoring & watch-progress locking |
| [`DEPLOYMENT.md`](./DEPLOYMENT.md) | Production Railway/Docker deployment guide |
| [`CONTRIBUTING.md`](./CONTRIBUTING.md) | How to contribute, add exams/blueprints, and pass checks |
| [`SECURITY.md`](./SECURITY.md) | Security architecture and vulnerability reporting |

---

## License & Attribution

- **Source code:** Private/institutional project (intended for MIT if published openly).
- **Educational content & outbound links:** All textbooks, lecture series, and official question papers remain the property of their respective providers (NCERT, NPTEL/SWAYAM, MIT OCW, OpenStax, Khan Academy, ETS, UPSC, NTA, WBPSC, etc.) under their own open licenses or public distribution terms.

<div align="center">

**Built for focused, distraction-free, accessible competitive exam preparation.**

</div>

MASTER PROMPT: YOUTUBE LECTURES INTEGRATION WITH COURSERA-STYLE ROADMAP
Implement a comprehensive YouTube lecture integration system that maps top educational videos to TechnoEdu's exam roadmaps with Coursera-style progress tracking and video locking.

## SCOPE
Build a complete video learning platform integrated into TechnoEdu's existing roadmap system:
1. Fetch top YouTube lectures for each exam/subject/topic
2. Map videos to existing roadmap structure
3. Coursera-style UI: thumbnails, completion bars, progress tracking
4. Video locking: next video locked until current is completed
5. Works across all exams (UGC-NET, NEET, JEE, UPSC, GATE, etc.) and all subjects

## EXISTING INFRASTRUCTURE TO LEVERAGE
- **Roadmap Data**: `/src/data/roadmapData.ts` - existing roadmap structure
- **Exam Data**: `/src/data/examsData.ts`, `completeExamDirectory.ts`
- **Subject Data**: `/src/data/studyMaterialData.ts`
- **User Progress**: `user_learning_profiles`, `rag_mock_results` tables
- **Auth**: JWT session with `user.enrollments` for course access
- **RAG System**: Can enhance video search with semantic retrieval

## IMPLEMENTATION REQUIREMENTS

### 1. YOUTUBE DATA SERVICE (`server/services/youtube.mjs`)

#### A. YouTube API Integration
- Use YouTube Data API v3 (search, videos, channels, playlists)
- Search queries: "{exam} {subject} {topic} lecture", "{topic} full course", "{topic} tutorial"
- Filters: duration (long > 20min for lectures), relevance, view count, rating
- Channel whitelist: NPTEL, Khan Academy, Unacademy, Physics Wallah, Crash Course, MIT OCW, etc.

#### B. Video Metadata Storage
```sql
CREATE TABLE youtube_videos (
  id TEXT PRIMARY KEY,              -- YouTube video ID
  title TEXT NOT NULL,
  description TEXT,
  thumbnail_url TEXT NOT NULL,
  channel_title TEXT,
  channel_id TEXT,
  duration_seconds INTEGER,
  view_count INTEGER,
  like_count INTEGER,
  published_at DATETIME,
  topic_tags TEXT,                  -- JSON array: ["physics", "thermodynamics", "jee"]
  exam_ids TEXT,                    -- JSON array: ["jee-main", "neet-ug"]
  subject_ids TEXT,                 -- JSON array: ["physics", "chemistry"]
  topic_ids TEXT,                   -- JSON array: ["thermodynamics", "electrostatics"]
  roadmap_node_ids TEXT,            -- JSON array: ["rn_thermo_1", "rn_thermo_2"]
  quality_score REAL,               -- 0-1 based on views, likes, duration, channel authority
  is_lecture BOOLEAN DEFAULT 1,     -- vs tutorial, short, etc.
  language TEXT DEFAULT 'en',
  caption_available BOOLEAN,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_yt_exam ON youtube_videos(exam_ids);
CREATE INDEX idx_yt_subject ON youtube_videos(subject_ids);
CREATE INDEX idx_yt_topic ON youtube_videos(topic_ids);
CREATE INDEX idx_yt_roadmap ON youtube_videos(roadmap_node_ids);
CREATE INDEX idx_yt_quality ON youtube_videos(quality_score DESC);
```

#### C. Video Fetching & Curation Pipeline
```javascript
// server/scripts/youtube/fetch-videos.mjs
// 1. For each exam → subject → topic in roadmapData:
//    - Build search query
//    - Call YouTube API
//    - Filter: duration 15min-3hrs, HD, captions, educational channels
//    - Score: views × likes × channel_authority / age_penalty
//    - Select top 3-5 per topic
// 2. Store in youtube_videos table with roadmap_node_ids mapping
// 3. Dedupe across topics
// 4. Schedule: run weekly via cron
```

### 2. ROADMAP INTEGRATION SERVICE (`server/services/roadmap.mjs`)

#### A. Enhanced Roadmap Nodes
Extend existing roadmap structure:
```typescript
interface RoadmapNode {
  id: string;
  title: string;
  description: string;
  order: number;
  estimatedHours: number;
  videos: VideoProgress[];        // NEW: mapped videos
  completionPercent: number;      // NEW: 0-100
  isLocked: boolean;              // NEW: depends on previous node
  prerequisites: string[];        // NEW: node IDs that must complete first
  resources: Resource[];          // Existing: PDFs, notes, etc.
}

interface VideoProgress {
  videoId: string;
  title: string;
  thumbnail: string;
  duration: number;               // seconds
  channel: string;
  order: number;
  watchTime: number;              // seconds watched
  completed: boolean;             // watched ≥ 90%
  lastWatchedAt: Date | null;
  locked: boolean;                // locked until previous video completes
}
```

#### B. Video-to-Roadmap Mapping
- Map `youtube_videos.roadmap_node_ids` → `roadmapData.ts` nodes
- Each node gets 3-5 videos (intro, deep-dive, practice, revision, advanced)
- Auto-assign based on topic tags + semantic similarity (RAG)

### 3. USER PROGRESS TRACKING (`server/services/progress.mjs`)

#### A. Progress Tables
```sql
CREATE TABLE user_video_progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  video_id TEXT NOT NULL,
  roadmap_node_id TEXT NOT NULL,
  watch_time_seconds INTEGER DEFAULT 0,
  completed BOOLEAN DEFAULT 0,
  last_position_seconds INTEGER DEFAULT 0,
  last_watched_at DATETIME,
  completed_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, video_id)
);

CREATE TABLE user_roadmap_progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  roadmap_id TEXT NOT NULL,
  node_id TEXT NOT NULL,
  completion_percent REAL DEFAULT 0,
  completed BOOLEAN DEFAULT 0,
  completed_at DATETIME,
  last_accessed_at DATETIME,
  UNIQUE(user_id, node_id)
);

CREATE INDEX idx_uvp_user ON user_video_progress(user_id);
CREATE INDEX idx_uvp_video ON user_video_progress(video_id);
CREATE INDEX idx_urp_user ON user_roadmap_progress(user_id);
CREATE INDEX idx_urp_roadmap ON user_roadmap_progress(roadmap_id);
```

#### B. Progress API
- `POST /api/roadmap/video/heartbeat` - periodic watch time updates
- `POST /api/roadmap/video/complete` - mark complete (≥90% watched)
- `GET /api/roadmap/progress/:roadmapId` - full progress tree
- `GET /api/roadmap/next-video/:roadmapId` - next unlocked video

### 4. VIDEO LOCKING LOGIC

#### A. Locking Rules
1. **Sequential Locking**: Video N+1 locked until Video N completed (≥90% watched)
2. **Node Locking**: Roadmap Node N+1 locked until Node N ≥ 80% complete
3. **Prerequisite Locking**: Custom prerequisites per node
4. **Exam Locking**: Entire roadmap locked until user enrolls in exam

#### B. Unlock Conditions
- Video complete: `watch_time ≥ duration × 0.9`
- Node complete: `avg(video completion) ≥ 0.8`
- Manual override: Admin can unlock

### 5. FRONTEND COMPONENTS (`src/components/roadmap/`)

```
src/components/roadmap/
├── RoadmapOverview.tsx          # Full roadmap tree with progress bars
├── RoadmapNode.tsx              # Single node with videos
├── VideoPlayer.tsx              # YouTube embed with progress tracking
├── VideoCard.tsx                # Thumbnail card with completion ring
├── ProgressRing.tsx             # Circular completion indicator (Coursera-style)
├── LockOverlay.tsx              # Locked state with unlock requirements
├── ProgressSidebar.tsx          # Sidebar with overall progress
├── VideoQueue.tsx               # Upcoming videos list
└── RoadmapSelector.tsx          # Exam → Roadmap picker
```

#### A. Coursera-Style Video Card
```
┌─────────────────────────────────────┐
│  ████████░░ 72%  🔓  Thermodynamics  │  ← Progress ring + lock + title
│  ████████████░░  45:23 / 1:12:45    │  ← Progress bar + time
│  NPTEL • 1.2M views • 4.8★         │  ← Channel + stats
│  [▶ Continue]  [🔒 Locked: Next]    │  ← Actions
└─────────────────────────────────────┘
```

#### B. Progress Ring Component
- SVG circular progress (stroke-dasharray)
- Color: green (complete), blue (in-progress), gray (locked)
- Tooltip: "45:23 / 1:12:45 watched"

#### C. Video Player with Tracking
- YouTube iframe API
- Heartbeat every 30s to `/api/roadmap/video/heartbeat`
- Auto-mark complete at 90%
- Keyboard shortcuts (space=play/pause, arrows=seek)
- Speed control, captions, quality

### 6. ROADMAP PAGES

#### A. `/roadmap/:examId` - Roadmap Overview
- Left: Exam selector + roadmap tree
- Right: Selected node videos
- Top: Overall progress bar + estimated hours remaining

#### B. `/roadmap/:examId/node/:nodeId` - Node Detail
- Full video queue for node
- Progress per video
- Locked videos show unlock requirements

#### C. `/watch/:videoId` - Video Player Page
- Full-screen player
- Sidebar: video queue, notes, transcript
- Progress auto-save

### 7. YOUTUBE FETCHING SCHEDULE

#### A. Initial Population (One-time)
```bash
npm run youtube:fetch -- --exam=all --clear
```

#### B. Weekly Refresh (Cron)
```bash
# Weekly: fetch new videos for each exam
0 3 * * 0 npm run youtube:fetch -- --exam=all
```

#### C. Manual Trigger
```bash
npm run youtube:fetch -- --exam=jee-main --subject=physics --topic=thermodynamics
```

### 8. API ENDPOINTS (`server/api/roadmap.mjs`)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/roadmap/exams` | GET | List exams with roadmaps |
| `/api/roadmap/:examId` | GET | Full roadmap tree with progress |
| `/api/roadmap/:examId/node/:nodeId` | GET | Node detail with videos |
| `/api/roadmap/:examId/next-video` | GET | Next unlocked video |
| `/api/roadmap/video/heartbeat` | POST | Watch time update |
| `/api/roadmap/video/complete` | POST | Mark video complete |
| `/api/roadmap/node/progress` | GET | Node progress summary |
| `/api/roadmap/search` | GET | Search videos across roadmaps |

### 9. INTEGRATION POINTS

#### A. Dashboard Integration
- "Continue Learning" card → next video
- Roadmap progress widget
- "Recommended Videos" based on weak areas

#### B. Course Hub Integration
- "Video Lectures" tab on `/courses/:slug`
- Pre-filtered by course

#### C. Mock Test Integration
- "Watch Video" button on wrong answers
- Links to relevant roadmap video

#### D. RAG Enhancement
- Video transcripts indexed in RAG
- "Explain this concept" → links to video timestamp

### 10. UI/UX SPECIFICATIONS

#### A. Color Scheme (Tailwind)
- Complete: `green-500` / `green-100` dark:`green-900`
- In Progress: `blue-500` / `blue-100` dark:`blue-900`
- Locked: `gray-400` / `gray-200` dark:`gray-700`
- Lock Icon: `lock` / `unlock` (lucide-react)

#### B. Animations (Framer Motion)
- Progress ring: animate stroke-dashoffset
- Card hover: lift + shadow
- Lock→unlock: scale + fade
- Progress bar: smooth width transition

#### C. Responsive
- Desktop: Sidebar (300px) + main content
- Tablet: Collapsible sidebar
- Mobile: Bottom sheet for video queue, full-screen player

#### C. Accessibility
- Keyboard navigation (Tab, Enter, Space, Arrows)
- ARIA labels on progress rings
- Screen reader announcements for progress changes
- Captions toggle in player
- High contrast mode support

### 11. VIDEO QUALITY CURATION

#### A. Channel Authority Scoring
| Tier | Channels | Weight |
|------|----------|--------|
| Tier 1 | NPTEL, MIT OCW, Khan Academy, IIT | 1.0 |
| Tier 2 | Physics Wallah, Unacademy, Vedantu | 0.8 |
| Tier 3 | Crash Course, Bozeman Science | 0.7 |
| Tier 4 | Other verified educational | 0.5 |

#### B. Quality Filters
- Duration: 15min - 3hrs (lecture length)
- Resolution: ≥ 720p
- Captions: Required
- Aspect: 16:9
- No live streams, shorts, music

### 12. TESTING REQUIREMENTS

#### A. Unit Tests
- Video locking logic
- Progress calculation
- Heartbeat processing
- Lock/unlock transitions

#### B. Integration Tests
- Full watch → complete → unlock flow
- Multi-node roadmap progression
- Cross-exam progress isolation

#### C. E2E Tests
- Watch video → complete → next unlocks
- Progress persists across sessions
- Mobile player works

### 13. DELIVERABLES

1. **Backend Services** (`server/services/`, `server/scripts/`)
2. **API Routes** (`server/api/roadmap.mjs`)
3. **Database Migrations** (video, progress tables)
4. **Frontend Components** (`src/components/roadmap/`)
5. **Pages** (`src/pages/RoadmapPage.tsx`, `WatchPage.tsx`)
6. **Store** (`src/store/roadmapStore.ts`)
6. **API Client** (`src/lib/roadmapApi.ts`)
7. **Types** (`src/types/roadmap.ts`)
8. **Tests** (`tests/roadmap/`)
8. **Documentation** (`docs/roadmap-videos.md`)

## VERIFICATION CRITERIA
1. `npm run build` passes
2. `npm run test` passes
3. Fetch videos for JEE Physics → 3-5 videos per topic
4. Watch video → progress saves → next unlocks
5. Progress persists across refresh
6. Mobile player works
7. Progress shows on Dashboard
8. Locked videos show unlock requirements

## TIMELINE
- Days 1-3: Backend services, DB, YouTube fetch
- Days 4-5: Progress tracking, locking logic
- Days 6-8: Frontend components, player
- Days 9-10: Pages, integration, polish
- Days 11-12: Tests, docs, polish

---

**EXECUTE NOW**: Implement complete YouTube lecture roadmap system.
EOF
cat /home/rishi/Desktop/TechnoEdu/technoedu/YOUTUBE_ROADMAP_PROMPT.md
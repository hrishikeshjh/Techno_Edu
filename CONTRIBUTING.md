# Contributing to TechnoEdu

Thanks for helping improve TechnoEdu! Every exam blueprint, open resource fix, bug fix, and documentation update helps students prepare for free.

---

## Development Workflow

1. **Fork & clone** the repository:
   ```bash
   git clone https://github.com/hrishikeshjh/technoedu.git
   cd technoedu
   npm install
   cp .env.example .env
   ```
2. **Create a branch** from `main`:
   ```bash
   git checkout -b feat/your-short-description
   ```
3. **Run the app locally** (Node.js `>= 22.13`):
   ```bash
   npm run dev
   ```
4. **Make focused, minimal changes** following existing conventions:
   - **Frontend:** React 18, TypeScript, Tailwind CSS, Framer Motion (`<MotionConfig reducedMotion="user">`).
   - **Backend:** Native Node ESM (`.mjs`), `node:sqlite` (`DatabaseSync`), no Express dependencies.
   - **Single source of truth:** Keep exam blueprints in `src/data/blueprints/*.ts` — `server/services/blueprints.mjs` loads them directly.
   - **Course isolation:** Use `src/lib/personalization/enrollmentScope.ts` on the client and enforce `403` checks server-side for unenrolled non-admin students.
   - **Video thumbnails:** Always use YouTube CDN URLs (`https://i.ytimg.com/vi/<id>/hqdefault.jpg`) via `src/utils/youtubeThumb.ts`.

---

## Adding or Updating Exam Blueprints

1. Edit the appropriate file under `src/data/blueprints/` (`core.ts`, `govt.ts`, `westBengal.ts`, `lawMgmtDesign.ts`, or `studyAbroad.ts`).
2. Verify every step has:
   - A clear kid-simple `plainMeaning` summary
   - Exactly **3** actionable checklist tasks (`whatToDo`)
   - At least **4** topic-specific CBT MCQs with 4 options, valid `correctIndex` (`0–3`), and an explanation
   - Accurate 2025–2026 official exam pattern labels
3. Confirm all outbound links point to official or openly licensed sources.
4. Run `node --test tests/roadmap/blueprints.test.mjs` to validate the full catalog.

---

## Verification Before Opening a PR

Run all relevant checks and confirm they pass:

```bash
npm run build
node --test tests/roadmap/blueprints.test.mjs
npm test
npm run test:auth
npm run test:admin
```

---

## Commit Message Convention

Use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat(scope): ...` — new features
- `fix(scope): ...` — bug fixes
- `docs(scope): ...` — documentation updates
- `chore(scope): ...` — UI polish, refactoring, tooling
- `test(scope): ...` — test additions/updates

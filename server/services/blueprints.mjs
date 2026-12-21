import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

let cachedBlueprints = null;

function transpileAndRun(relativePath, localModules = {}) {
  const fullPath = path.resolve(ROOT_DIR, relativePath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  const localRequire = (spec) => {
    if (spec in localModules) return localModules[spec];
    throw new Error(`Unsupported require inside blueprint loader: ${spec}`);
  };
  const script = new vm.Script(
    `(function(exports, require, module) {\n${transpiled.outputText}\n})`,
    { filename: fullPath }
  );
  script.runInThisContext()(mod.exports, localRequire, mod);
  return mod.exports;
}

export function loadBlueprintCatalog() {
  if (!cachedBlueprints) {
    const typesMod = transpileAndRun('src/data/blueprints/types.ts');
    const coreMod = transpileAndRun('src/data/blueprints/core.ts', { './types': typesMod });
    const govtMod = transpileAndRun('src/data/blueprints/govt.ts', { './types': typesMod });
    const wbMod = transpileAndRun('src/data/blueprints/westBengal.ts', { './types': typesMod });
    const lawMod = transpileAndRun('src/data/blueprints/lawMgmtDesign.ts', { './types': typesMod });
    const abroadMod = transpileAndRun('src/data/blueprints/studyAbroad.ts', { './types': typesMod });
    const indexMod = transpileAndRun('src/data/blueprints/index.ts', {
      './types': typesMod,
      './core': coreMod,
      './govt': govtMod,
      './westBengal': wbMod,
      './lawMgmtDesign': lawMod,
      './studyAbroad': abroadMod,
    });
    cachedBlueprints = {
      groups: indexMod.EXAM_GROUPS,
      all: indexMod.ALL_EXAM_BLUEPRINTS,
      get: indexMod.getExamBlueprint,
      resolveId: indexMod.resolveBlueprintExamId,
    };
  }
  return cachedBlueprints;
}

function getStepProgressRows(db, userId, examId = null) {
  if (!userId) return [];
  if (examId) {
    return db
      .prepare('SELECT * FROM user_roadmap_step_progress WHERE user_id = ? AND exam_id = ?')
      .all(userId, examId);
  }
  return db
    .prepare('SELECT * FROM user_roadmap_step_progress WHERE user_id = ?')
    .all(userId);
}

function parseChecklist(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed.filter((i) => Number.isInteger(i) && i >= 0) : [];
  } catch {
    return [];
  }
}

function getEnrolledSetForUser(user) {
  if (!user || user.role === 'admin') return null;
  if (!Array.isArray(user.enrollments) || user.enrollments.length === 0) return null;
  const catalog = loadBlueprintCatalog();
  const set = new Set();
  for (const e of user.enrollments) {
    const cid = e?.course_id || e?.courseId;
    if (cid) set.add(catalog.resolveId(cid));
  }
  return set.size > 0 ? set : null;
}

export function isBlueprintEnrolled(user, examId) {
  const enrolled = getEnrolledSetForUser(user);
  if (!enrolled) return true;
  const catalog = loadBlueprintCatalog();
  return enrolled.has(catalog.resolveId(examId));
}

export function listBlueprintSummaries(db, user = null) {
  const catalog = loadBlueprintCatalog();
  const enrolled = getEnrolledSetForUser(user);
  const rows = getStepProgressRows(db, user?.id || null);
  const byExam = new Map();
  for (const r of rows) {
    if (!byExam.has(r.exam_id)) byExam.set(r.exam_id, []);
    byExam.get(r.exam_id).push(r);
  }

  const visibleBlueprints = enrolled
    ? catalog.all.filter((bp) => enrolled.has(bp.examId))
    : catalog.all;

  return {
    groups: catalog.groups,
    exams: visibleBlueprints.map((bp) => {
      const examRows = byExam.get(bp.examId) || [];
      const passedSteps = examRows.filter((r) => Boolean(r.cbt_passed)).length;
      const totalSteps = bp.steps.length;
      return {
        examId: bp.examId,
        group: bp.group,
        name: bp.name,
        shortCode: bp.shortCode,
        emoji: bp.emoji,
        badgeColor: bp.badgeColor,
        kidSummary: bp.kidSummary,
        durationLabel: bp.durationLabel,
        questionsLabel: bp.questionsLabel,
        markingLabel: bp.markingLabel,
        totalSteps,
        passedSteps,
        progressPercent: totalSteps > 0 ? Math.round((passedSteps / totalSteps) * 100) : 0,
      };
    }),
  };
}

export function getBlueprintProgress(db, examId, user = null) {
  const catalog = loadBlueprintCatalog();
  const resolvedId = catalog.resolveId(examId);
  const bp = catalog.get(resolvedId);
  if (!bp) return null;

  const isAdmin = user?.role === 'admin';
  const rows = getStepProgressRows(db, user?.id || null, resolvedId);
  const rowMap = new Map(rows.map((r) => [r.step_id, r]));

  const steps = bp.steps.map((step, idx) => {
    const row = rowMap.get(step.id);
    const prevStep = idx > 0 ? bp.steps[idx - 1] : null;
    const prevRow = prevStep ? rowMap.get(prevStep.id) : null;
    const unlocked = idx === 0 || isAdmin || Boolean(prevRow?.cbt_passed);
    const checklist = parseChecklist(row?.checklist_json);
    const studyCompleted = Boolean(row?.study_completed) || (step.whatToDo.length > 0 && checklist.length >= step.whatToDo.length);
    const cbtPassed = Boolean(row?.cbt_passed);

    return {
      stepId: step.id,
      order: step.order,
      unlocked,
      lockReason: unlocked
        ? null
        : `Complete Step ${prevStep.order} (${prevStep.title}) and pass its CBT test (${bp.passPercent}%+) to unlock.`,
      checklist,
      studyCompleted,
      cbtUnlocked: unlocked && (studyCompleted || isAdmin),
      cbtPassed,
      bestScore: Number(row?.best_score || 0),
      totalQuestions: Number(row?.total_questions || step.cbtQuestions.length),
      bestAccuracy: Number(row?.best_accuracy || 0),
      attempts: Number(row?.attempts || 0),
      violationsLast: Number(row?.violations_last || 0),
    };
  });

  const passedCount = steps.filter((s) => s.cbtPassed).length;
  return {
    examId: resolvedId,
    totalSteps: steps.length,
    passedSteps: passedCount,
    progressPercent: steps.length > 0 ? Math.round((passedCount / steps.length) * 100) : 0,
    steps,
  };
}

export function updateStepChecklist(db, { user, examId, stepId, completedIndices }) {
  const catalog = loadBlueprintCatalog();
  const resolvedId = catalog.resolveId(examId);
  const bp = catalog.get(resolvedId);
  if (!bp) return { status: 404, error: `Blueprint not found: ${examId}` };
  if (!isBlueprintEnrolled(user, resolvedId)) {
    return { status: 403, error: 'You are not enrolled in this examination. Add it in Learning Settings first.' };
  }

  const stepIndex = bp.steps.findIndex((s) => s.id === stepId);
  if (stepIndex === -1) return { status: 404, error: `Step not found: ${stepId}` };
  const step = bp.steps[stepIndex];

  const state = getBlueprintProgress(db, resolvedId, user);
  const stepState = state.steps[stepIndex];
  if (!stepState.unlocked) {
    return { status: 403, error: stepState.lockReason || 'Complete the previous step and its CBT test first.' };
  }

  const maxIdx = step.whatToDo.length - 1;
  const cleanIndices = Array.from(
    new Set(
      (Array.isArray(completedIndices) ? completedIndices : [])
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= maxIdx)
    )
  ).sort((a, b) => a - b);

  const studyCompleted = cleanIndices.length >= step.whatToDo.length;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO user_roadmap_step_progress (
      user_id, exam_id, step_id, checklist_json, study_completed, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, exam_id, step_id) DO UPDATE SET
      checklist_json = excluded.checklist_json,
      study_completed = CASE WHEN user_roadmap_step_progress.cbt_passed = 1 THEN 1 ELSE excluded.study_completed END,
      updated_at = excluded.updated_at
  `).run(user.id, resolvedId, stepId, JSON.stringify(cleanIndices), studyCompleted ? 1 : 0, now);

  return { status: 200, progress: getBlueprintProgress(db, resolvedId, user) };
}

export function submitStepCbt(db, { user, examId, stepId, answers = {}, violations = 0 }) {
  const catalog = loadBlueprintCatalog();
  const resolvedId = catalog.resolveId(examId);
  const bp = catalog.get(resolvedId);
  if (!bp) return { status: 404, error: `Blueprint not found: ${examId}` };
  if (!isBlueprintEnrolled(user, resolvedId)) {
    return { status: 403, error: 'You are not enrolled in this examination. Add it in Learning Settings first.' };
  }

  const stepIndex = bp.steps.findIndex((s) => s.id === stepId);
  if (stepIndex === -1) return { status: 404, error: `Step not found: ${stepId}` };
  const step = bp.steps[stepIndex];

  const state = getBlueprintProgress(db, resolvedId, user);
  const stepState = state.steps[stepIndex];
  if (!stepState.unlocked) {
    return { status: 403, error: stepState.lockReason || 'Step is locked. Pass the previous step CBT test first.' };
  }
  if (!stepState.cbtUnlocked) {
    return { status: 403, error: 'Finish all checklist tasks for this topic before starting its CBT test.' };
  }

  // Server-side grading against the real answer key (never trust client score).
  let correctCount = 0;
  let wrongCount = 0;
  let rawMarks = 0;
  const review = step.cbtQuestions.map((question) => {
    const selectedRaw = answers?.[question.id];
    const selectedIndex =
      selectedRaw === null || selectedRaw === undefined || selectedRaw === ''
        ? null
        : Number(selectedRaw);
    const attempted = selectedIndex !== null && Number.isInteger(selectedIndex) && selectedIndex >= 0;
    const isCorrect = attempted && selectedIndex === question.correctIndex;
    if (isCorrect) {
      correctCount++;
      rawMarks += bp.marksCorrect;
    } else if (attempted) {
      wrongCount++;
      rawMarks -= bp.marksWrong;
    }
    return {
      questionId: question.id,
      question: question.question,
      options: question.options,
      selectedIndex: attempted ? selectedIndex : null,
      correctIndex: question.correctIndex,
      isCorrect,
      explanation: question.explanation,
    };
  });

  const totalQuestions = step.cbtQuestions.length;
  const maxMarks = totalQuestions * bp.marksCorrect;
  const accuracyPercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const passed = accuracyPercent >= bp.passPercent;
  const safeViolations = Math.max(0, Math.min(3, Number(violations) || 0));
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO user_roadmap_step_progress (
      user_id, exam_id, step_id, checklist_json, study_completed, cbt_passed,
      best_score, total_questions, best_accuracy, attempts, violations_last, updated_at
    ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, 1, ?, ?)
    ON CONFLICT(user_id, exam_id, step_id) DO UPDATE SET
      study_completed = 1,
      cbt_passed = CASE WHEN user_roadmap_step_progress.cbt_passed = 1 THEN 1 ELSE excluded.cbt_passed END,
      best_score = MAX(user_roadmap_step_progress.best_score, excluded.best_score),
      total_questions = excluded.total_questions,
      best_accuracy = MAX(user_roadmap_step_progress.best_accuracy, excluded.best_accuracy),
      attempts = user_roadmap_step_progress.attempts + 1,
      violations_last = excluded.violations_last,
      updated_at = excluded.updated_at
  `).run(
    user.id,
    resolvedId,
    stepId,
    JSON.stringify(step.whatToDo.map((_, i) => i)),
    passed ? 1 : 0,
    correctCount,
    totalQuestions,
    accuracyPercent,
    safeViolations,
    now
  );

  const nextStep = bp.steps[stepIndex + 1] || null;
  return {
    status: 200,
    result: {
      examId: resolvedId,
      stepId,
      correctCount,
      wrongCount,
      unansweredCount: totalQuestions - correctCount - wrongCount,
      totalQuestions,
      rawMarks: Number(rawMarks.toFixed(2)),
      maxMarks: Number(maxMarks.toFixed(2)),
      accuracyPercent,
      passPercent: bp.passPercent,
      passed,
      violations: safeViolations,
      unlockedNextStep: passed && nextStep ? { stepId: nextStep.id, order: nextStep.order, title: nextStep.title } : null,
      review,
    },
    progress: getBlueprintProgress(db, resolvedId, user),
  };
}

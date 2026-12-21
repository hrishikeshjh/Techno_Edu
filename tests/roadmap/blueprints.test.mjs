import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { initDatabase } from '../../server/db.mjs';
import {
  getBlueprintProgress,
  listBlueprintSummaries,
  loadBlueprintCatalog,
  submitStepCbt,
  updateStepChecklist,
} from '../../server/services/blueprints.mjs';

test('blueprint catalog contains all 36 exams across 5 groups with valid CBT checkpoints', () => {
  const catalog = loadBlueprintCatalog();
  assert.equal(catalog.groups.length, 5);
  assert.equal(catalog.all.length, 36);

  const ids = new Set();
  for (const bp of catalog.all) {
    assert.ok(!ids.has(bp.examId), `duplicate examId: ${bp.examId}`);
    ids.add(bp.examId);
    assert.ok(bp.kidSummary.length > 10, `missing kidSummary on ${bp.examId}`);
    assert.ok(bp.steps.length >= 2, `expected >= 2 steps on ${bp.examId}`);

    for (const step of bp.steps) {
      assert.equal(step.whatToDo.length, 3, `expected 3 clear tasks on ${step.id}`);
      assert.ok(step.cbtQuestions.length >= 4, `expected >= 4 CBT Qs on ${step.id}`);
      for (const question of step.cbtQuestions) {
        assert.equal(question.options.length, 4, `expected 4 options on ${question.id}`);
        assert.ok(question.correctIndex >= 0 && question.correctIndex <= 3);
        assert.ok(question.explanation.length > 5);
      }
    }
  }
});

test('strict sequential lock enforces checklist -> CBT pass -> unlock next step', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'technoedu-bp-'));
  const db = new DatabaseSync(path.join(tmpDir, 'bp.db'));
  initDatabase(db);

  try {
    const user = { id: 'student-1', role: 'student' };
    const summaries = listBlueprintSummaries(db, user);
    assert.equal(summaries.exams.length, 36);

    const catalog = loadBlueprintCatalog();
    const jee = catalog.get('jee-main');
    const step1 = jee.steps[0];
    const step2 = jee.steps[1];

    // Step 1 unlocked, Step 2 locked
    const initial = getBlueprintProgress(db, 'jee-main', user);
    assert.equal(initial.steps[0].unlocked, true);
    assert.equal(initial.steps[0].cbtUnlocked, false);
    assert.equal(initial.steps[1].unlocked, false);

    // Jumping straight to Step 2 checklist or CBT must be rejected (403)
    const skipChecklist = updateStepChecklist(db, {
      user,
      examId: 'jee-main',
      stepId: step2.id,
      completedIndices: [0, 1, 2],
    });
    assert.equal(skipChecklist.status, 403);

    const skipCbt = submitStepCbt(db, {
      user,
      examId: 'jee-main',
      stepId: step2.id,
      answers: {},
    });
    assert.equal(skipCbt.status, 403);

    // Trying Step 1 CBT before completing tasks must be rejected (403)
    const prematureCbt = submitStepCbt(db, {
      user,
      examId: 'jee-main',
      stepId: step1.id,
      answers: {},
    });
    assert.equal(prematureCbt.status, 403);

    // Complete only 2 of 3 tasks -> CBT still locked
    const partialStudy = updateStepChecklist(db, {
      user,
      examId: 'jee-main',
      stepId: step1.id,
      completedIndices: [0, 1],
    });
    assert.equal(partialStudy.status, 200);
    assert.equal(partialStudy.progress.steps[0].cbtUnlocked, false);

    // Complete all 3 tasks -> CBT unlocks (Step 2 still locked!)
    const fullStudy = updateStepChecklist(db, {
      user,
      examId: 'jee-main',
      stepId: step1.id,
      completedIndices: [0, 1, 2],
    });
    assert.equal(fullStudy.status, 200);
    assert.equal(fullStudy.progress.steps[0].cbtUnlocked, true);
    assert.equal(fullStudy.progress.steps[1].unlocked, false);

    // Fail Step 1 CBT (all wrong answers) -> Step 2 stays locked!
    const wrongAnswers = Object.fromEntries(
      step1.cbtQuestions.map((qq) => [qq.id, (qq.correctIndex + 1) % 4])
    );
    const failed = submitStepCbt(db, {
      user,
      examId: 'jee-main',
      stepId: step1.id,
      answers: wrongAnswers,
      violations: 1,
    });
    assert.equal(failed.status, 200);
    assert.equal(failed.result.passed, false);
    assert.equal(failed.progress.steps[1].unlocked, false);

    // Pass Step 1 CBT (all correct answers) -> Step 2 unlocks!
    const rightAnswers = Object.fromEntries(
      step1.cbtQuestions.map((qq) => [qq.id, qq.correctIndex])
    );
    const passed = submitStepCbt(db, {
      user,
      examId: 'jee-main',
      stepId: step1.id,
      answers: rightAnswers,
      violations: 0,
    });
    assert.equal(passed.status, 200);
    assert.equal(passed.result.passed, true);
    assert.equal(passed.result.accuracyPercent, 100);
    assert.equal(passed.result.unlockedNextStep.stepId, step2.id);
    assert.equal(passed.progress.steps[1].unlocked, true);

    // Verify aliases resolve cleanly (upsc -> upsc-cse)
    const upscProg = getBlueprintProgress(db, 'upsc', user);
    assert.equal(upscProg.examId, 'upsc-cse');
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('NEET DB seed reflects 2025/2026 180 compulsory questions pattern', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'technoedu-neet-'));
  const db = new DatabaseSync(path.join(tmpDir, 'neet.db'));
  initDatabase(db);
  try {
    const row = db
      .prepare("SELECT description FROM learning_resources WHERE id = 'res-neet-mock-cbt-1'")
      .get();
    assert.match(row.description, /180 compulsory MCQs/i);
    assert.doesNotMatch(row.description, /optional/i);
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

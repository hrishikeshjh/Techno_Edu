import { getAuthHeaders } from './personalization/userLearningProfile';

export interface BlueprintStepProgress {
  stepId: string;
  order: number;
  unlocked: boolean;
  lockReason: string | null;
  checklist: number[];
  studyCompleted: boolean;
  cbtUnlocked: boolean;
  cbtPassed: boolean;
  bestScore: number;
  totalQuestions: number;
  bestAccuracy: number;
  attempts: number;
  violationsLast: number;
}

export interface BlueprintExamProgress {
  examId: string;
  totalSteps: number;
  passedSteps: number;
  progressPercent: number;
  steps: BlueprintStepProgress[];
}

export interface BlueprintSummaryItem {
  examId: string;
  group: string;
  name: string;
  shortCode: string;
  emoji: string;
  badgeColor: string;
  kidSummary: string;
  durationLabel: string;
  questionsLabel: string;
  markingLabel: string;
  totalSteps: number;
  passedSteps: number;
  progressPercent: number;
}

export interface StepCbtReviewItem {
  questionId: string;
  question: string;
  options: string[];
  selectedIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
}

export interface StepCbtSubmitResult {
  examId: string;
  stepId: string;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  totalQuestions: number;
  rawMarks: number;
  maxMarks: number;
  accuracyPercent: number;
  passPercent: number;
  passed: boolean;
  violations: number;
  unlockedNextStep: { stepId: string; order: number; title: string } | null;
  review: StepCbtReviewItem[];
}

export async function fetchAllBlueprintSummaries(): Promise<BlueprintSummaryItem[]> {
  const res = await fetch('/api/roadmap/blueprints', {
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) throw new Error('Could not load roadmap summaries.');
  const data = await res.json();
  return data.exams || [];
}

export async function fetchBlueprintProgress(examId: string): Promise<BlueprintExamProgress> {
  const res = await fetch(`/api/roadmap/blueprints/${encodeURIComponent(examId)}/progress`, {
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) throw new Error('Could not load step progress.');
  const data = await res.json();
  return data.progress;
}

export async function saveStepChecklist(
  examId: string,
  stepId: string,
  completedIndices: number[]
): Promise<BlueprintExamProgress> {
  const res = await fetch(
    `/api/roadmap/blueprints/${encodeURIComponent(examId)}/step/${encodeURIComponent(stepId)}/study`,
    {
      method: 'POST',
      credentials: 'include',
      headers: getAuthHeaders(),
      body: JSON.stringify({ completedIndices }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not save task progress.');
  return data.progress;
}

export async function submitStepCbtAttempt(
  examId: string,
  stepId: string,
  answers: Record<string, number | null>,
  violations: number
): Promise<{ result: StepCbtSubmitResult; progress: BlueprintExamProgress }> {
  const res = await fetch(
    `/api/roadmap/blueprints/${encodeURIComponent(examId)}/step/${encodeURIComponent(stepId)}/cbt-submit`,
    {
      method: 'POST',
      credentials: 'include',
      headers: getAuthHeaders(),
      body: JSON.stringify({ answers, violations }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not submit CBT test.');
  return { result: data.result, progress: data.progress };
}

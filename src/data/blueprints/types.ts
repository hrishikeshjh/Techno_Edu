export type ExamGroupId =
  | 'flagship'
  | 'govt'
  | 'west-bengal'
  | 'law-mgmt-design'
  | 'study-abroad';

export interface BlueprintCheckpointQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface BlueprintStep {
  id: string;
  order: number;
  title: string;
  /** One-sentence plain-English explanation a 5-year-old can understand. */
  plainMeaning: string;
  difficulty: 'Start Here' | 'Build Up' | 'Level Up' | 'Exam Ready' | 'Boss Level';
  weightageLabel: string;
  estimatedMinutes: number;
  /** Exactly 3 clear mini-tasks the student must tick off before the CBT unlocks. */
  whatToDo: string[];
  studyTip: string;
  /** Instant proctored mini CBT checkpoint to unlock the next step. */
  cbtQuestions: BlueprintCheckpointQuestion[];
}

export interface ExamBlueprint {
  examId: string;
  group: ExamGroupId;
  name: string;
  shortCode: string;
  badgeColor: string;
  emoji: string;
  /** Plain-English 1-sentence summary of what this exam is for. */
  kidSummary: string;
  /** Official 2025/2026 exam pattern cards shown right at the top. */
  durationLabel: string;
  questionsLabel: string;
  markingLabel: string;
  sectionsSummary: string;
  /** Exam CBT scoring parameters used by the step checkpoint runner. */
  marksCorrect: number;
  marksWrong: number;
  cbtMinutesPerStep: number;
  hasSectionalLocks?: boolean;
  sectionalLockNote?: string;
  passPercent: number;
  /** True if TechnoEdu also has a curated YouTube video studio at /roadmap/:examId. */
  hasVideoStudio?: boolean;
  /** Optional key official/free resources shown neatly on the exam page. */
  bestFreeSources: { name: string; url: string }[];
  steps: BlueprintStep[];
}

export interface ExamGroupMeta {
  id: ExamGroupId;
  title: string;
  shortTitle: string;
  emoji: string;
  description: string;
  accentClass: string;
}

/** Compact helper for authoring clean checkpoint MCQs. */
export function q(
  id: string,
  question: string,
  options: [string, string, string, string],
  correctIndex: 0 | 1 | 2 | 3,
  explanation: string
): BlueprintCheckpointQuestion {
  return { id, question, options, correctIndex, explanation };
}

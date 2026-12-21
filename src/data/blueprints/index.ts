import { CORE_BLUEPRINTS } from './core';
import { GOVT_BLUEPRINTS } from './govt';
import { WEST_BENGAL_BLUEPRINTS } from './westBengal';
import { LAW_MGMT_DESIGN_BLUEPRINTS } from './lawMgmtDesign';
import { STUDY_ABROAD_BLUEPRINTS } from './studyAbroad';
import type { ExamBlueprint, ExamGroupId, ExamGroupMeta } from './types';

export * from './types';

export const EXAM_GROUPS: ExamGroupMeta[] = [
  {
    id: 'flagship',
    title: 'Core Flagship & Academic Tracks',
    shortTitle: 'Flagship',
    emoji: '🚀',
    description: 'Engineering, Medical, GATE, UPSC, UGC-NET, CUET, and Computer Science & AI.',
    accentClass: 'from-brand-red to-rose-600',
  },
  {
    id: 'govt',
    title: 'Central Govt, Banking, Railways, Defence & Teaching',
    shortTitle: 'Govt Jobs',
    emoji: '🏛️',
    description: 'SSC, IBPS/SBI/RBI Banking, RRB Railways, CDS/NDA/AFCAT, CTET, SSC JE, EPFO & LIC.',
    accentClass: 'from-sky-600 to-blue-700',
  },
  {
    id: 'west-bengal',
    title: 'West Bengal State Exams',
    shortTitle: 'West Bengal',
    emoji: '🐯',
    description: 'WBCS, WBPSC Clerkship & Misc, West Bengal Police (SI/Constable), and WBHRB.',
    accentClass: 'from-amber-600 to-orange-600',
  },
  {
    id: 'law-mgmt-design',
    title: 'Law, Management & Design Entrances',
    shortTitle: 'Law / MBA / Design',
    emoji: '⚖️',
    description: 'CLAT, AILET, SLAT, CAT, XAT, SNAP (2026), NMAT, and NIFT.',
    accentClass: 'from-purple-600 to-indigo-700',
  },
  {
    id: 'study-abroad',
    title: 'Study Abroad & English Proficiency',
    shortTitle: 'Study Abroad',
    emoji: '🌍',
    description: 'GRE, GMAT Focus, Digital SAT, Enhanced ACT, LSAT, TOEFL iBT (2026), IELTS, PTE & DET.',
    accentClass: 'from-emerald-600 to-teal-600',
  },
];

export const ALL_EXAM_BLUEPRINTS: ExamBlueprint[] = [
  ...CORE_BLUEPRINTS,
  ...GOVT_BLUEPRINTS,
  ...WEST_BENGAL_BLUEPRINTS,
  ...LAW_MGMT_DESIGN_BLUEPRINTS,
  ...STUDY_ABROAD_BLUEPRINTS,
];

const EXAM_ALIAS_MAP: Record<string, string> = {
  upsc: 'upsc-cse',
  jee: 'jee-main',
  neet: 'neet-ug',
  'ugc-net-jrf': 'ugc-net',
};

const BLUEPRINT_MAP: Record<string, ExamBlueprint> = Object.fromEntries(
  ALL_EXAM_BLUEPRINTS.map((bp) => [bp.examId, bp])
);

export function resolveBlueprintExamId(examId: string): string {
  const key = String(examId || '').trim().toLowerCase();
  return EXAM_ALIAS_MAP[key] || key;
}

export function getExamBlueprint(examId: string): ExamBlueprint | null {
  return BLUEPRINT_MAP[resolveBlueprintExamId(examId)] || null;
}

export function getBlueprintsByGroup(groupId: ExamGroupId): ExamBlueprint[] {
  return ALL_EXAM_BLUEPRINTS.filter((bp) => bp.group === groupId);
}

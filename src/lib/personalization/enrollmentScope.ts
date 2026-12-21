import type { CourseEnrollment } from './userLearningProfile';

/**
 * Canonical course/exam alias mapping so UI routes like /exams/upsc, /exams/jee,
 * /roadmaps/upsc-cse, and /courses/jee-main all resolve consistently.
 */
const ALIAS_TO_CANONICAL: Record<string, string> = {
  upsc: 'upsc-cse',
  'upsc-cse': 'upsc-cse',
  jee: 'jee-main',
  'jee-main': 'jee-main',
  'jee-adv': 'jee-main',
  neet: 'neet-ug',
  'neet-ug': 'neet-ug',
  'ugc-net': 'ugc-net',
  'ugc-net-jrf': 'ugc-net',
  gate: 'gate',
  cuet: 'cuet',
  'comp-sci': 'comp-sci',
  wbcs: 'wbcs',
  'wbpsc-clerkship': 'wbpsc-clerkship',
  'wb-police': 'wb-police',
  wbhrb: 'wbhrb',
  ssc: 'ssc',
  'ssc-cgl': 'ssc',
  'ssc-je': 'ssc-je',
  banking: 'banking',
  'ibps-po': 'banking',
  railways: 'railways',
  'rrb-ntpc': 'railways',
  defence: 'defence',
  'cds-nda': 'defence',
  teaching: 'teaching',
  ctet: 'teaching',
  'epfo-ssa': 'epfo-ssa',
  'lic-aao': 'lic-aao',
  cat: 'cat',
  xat: 'xat',
  snap: 'snap',
  nmat: 'nmat',
  clat: 'clat',
  ailet: 'ailet',
  slat: 'slat',
  nift: 'nift',
  gre: 'gre',
  gmat: 'gmat',
  ielts: 'ielts',
  toefl: 'toefl',
  sat: 'sat',
  act: 'act',
  pte: 'pte',
  duolingo: 'duolingo',
  det: 'duolingo',
  lsat: 'lsat',
};

export function canonicalCourseId(rawId?: string | null): string {
  const key = String(rawId || '').trim().toLowerCase();
  return ALIAS_TO_CANONICAL[key] || key;
}

export function isAdminRole(user?: { role?: string } | null): boolean {
  return user?.role === 'admin';
}

export function getEnrolledCourseIds(
  enrollments?: CourseEnrollment[] | null,
  activeCourseId?: string | null
): Set<string> {
  const set = new Set<string>();
  for (const e of enrollments || []) {
    if (e?.courseId) set.add(canonicalCourseId(e.courseId));
  }
  if (set.size === 0 && activeCourseId) {
    set.add(canonicalCourseId(activeCourseId));
  }
  return set;
}

/**
 * Returns true if the student is allowed to see info for `examOrCourseId`.
 * - Guests (unauthenticated) aren't restricted by this helper (routes handle auth).
 * - Admins can inspect all exams.
 * - Signed-in students ONLY see exams they have enrolled in via Personalization Settings.
 */
export function isExamAllowedForUser(
  examOrCourseId: string | null | undefined,
  options: {
    isAuthenticated: boolean;
    user?: { role?: string } | null;
    enrollments?: CourseEnrollment[] | null;
    activeCourseId?: string | null;
  }
): boolean {
  if (!options.isAuthenticated) return true;
  if (isAdminRole(options.user)) return true;

  const enrolled = getEnrolledCourseIds(options.enrollments, options.activeCourseId);
  if (enrolled.size === 0) return false;

  const target = canonicalCourseId(examOrCourseId);
  return enrolled.has(target);
}

/** Matches an arbitrary directory exam row (id/shortCode/name) against enrolled courses. */
export function matchesAnyEnrolledCourse(
  candidates: Array<string | undefined | null>,
  options: {
    isAuthenticated: boolean;
    user?: { role?: string } | null;
    enrollments?: CourseEnrollment[] | null;
    activeCourseId?: string | null;
  }
): boolean {
  if (!options.isAuthenticated) return true;
  if (isAdminRole(options.user)) return true;

  const enrolled = getEnrolledCourseIds(options.enrollments, options.activeCourseId);
  if (enrolled.size === 0) return false;

  const keywordMap: Record<string, string[]> = {
    'jee-main': ['jee'],
    'neet-ug': ['neet'],
    'upsc-cse': ['upsc', 'civil services', 'ias'],
    'ugc-net': ['ugc-net', 'ugc net', 'nta net', 'jrf'],
    gate: ['gate'],
    cuet: ['cuet'],
    'comp-sci': ['computer science', 'comp-sci'],
    ssc: ['ssc'],
    banking: ['ibps', 'sbi', 'banking'],
    railways: ['rrb', 'railway'],
    defence: ['nda', 'cds', 'afcat', 'defence'],
    teaching: ['ctet', 'tet', 'teaching'],
  };

  for (const raw of candidates) {
    if (!raw) continue;
    if (enrolled.has(canonicalCourseId(raw))) return true;
    const lower = raw.toLowerCase();
    for (const cid of enrolled) {
      const kws = keywordMap[cid] || [cid];
      if (kws.some((kw) => lower === kw || lower.includes(kw))) return true;
    }
  }
  return false;
}

import { COURSE_CONFIGS } from './courseConfig';

export interface NavLinkItem {
  name: string;
  path: string;
  isExternal?: boolean;
  badge?: string;
  isAction?: boolean;
}

export interface NavDropdownItem {
  name: string;
  path: string;
  description?: string;
}

export interface CourseNavMenus {
  primary: NavLinkItem[];
  practice: NavDropdownItem[];
  resources: NavDropdownItem[];
  subjects: NavDropdownItem[];
}

export function getCourseNavigation(activeCourseId?: string | null, isAuthenticated = false): NavLinkItem[] {
  if (!isAuthenticated) {
    // Minimal public navigation: no course categories, library, exams, or blogs
    return [
      { name: 'About', path: '/about' },
      { name: 'Contact', path: '/contact' },
    ];
  }

  return [
    { name: 'Dashboard', path: '/dashboard' },
    { name: 'Lectures', path: '/lectures' },
  ];
}

export function getCourseNavMenus(activeCourseId?: string | null): CourseNavMenus {
  const slug = activeCourseId || 'ugc-net';
  const courseConfig = activeCourseId ? COURSE_CONFIGS[activeCourseId] : null;
  const hubLink = courseConfig?.navLinks.find((l) => l.path.startsWith('/exams/'));

  const practice: NavDropdownItem[] = [
    { name: 'AI Mock Generator', path: '/mock-test-generator', description: 'Create custom practice tests' },
    { name: 'Course CBT Mocks', path: `/courses/${slug}/mock-tests`, description: 'Timed exam simulations' },
    { name: 'Previous Year Papers', path: `/courses/${slug}/pyq`, description: 'Solved PYQ archive' },
    { name: 'Mock Test History', path: '/mock-test-history', description: 'Review past attempts' },
  ];

  const resources: NavDropdownItem[] = [
    { name: 'Exam Roadmaps (36)', path: '/roadmaps', description: 'Step-by-step CBT unlock maps' },
    { name: 'Study Materials', path: `/courses/${slug}/resources`, description: 'Course notes & guides' },
    { name: 'Library', path: '/library', description: 'NCERT & OER PDFs' },
    { name: 'My Learning', path: '/my-learning', description: 'Saved progress & plans' },
    { name: 'Blogs', path: '/blogs', description: 'Guides & study strategies' },
  ];

  const subjects: NavDropdownItem[] = [];
  if (hubLink) {
    subjects.push({ name: hubLink.name, path: hubLink.path });
  }
  if (courseConfig) {
    for (const link of courseConfig.navLinks) {
      if (link.path.includes('/subjects/')) {
        subjects.push({ name: link.name, path: link.path });
      }
    }
  }

  return {
    primary: getCourseNavigation(activeCourseId, true),
    practice,
    resources,
    subjects,
  };
}

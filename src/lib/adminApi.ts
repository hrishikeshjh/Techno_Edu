import { getAuthHeaders } from './personalization/userLearningProfile';
import type { BlogPost } from '../types/blog';

async function adminRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/admin${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...getAuthHeaders(),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface AdminOverview {
  stats: {
    totalUsers: number;
    verifiedUsers: number;
    adminCount: number;
    activeSessions: number;
    totalCourses: number;
    activeCourses: number;
    totalSubjects: number;
    totalTopics: number;
    totalResources: number;
    totalEnrollments: number;
    completedResources: number;
    totalMockAttempts: number;
    avgMockAccuracy: number | null;
    videosTotal: number;
    videosCompleted: number;
    ragChunks: number;
  };
  blogs: {
    total: number;
    approved: number;
    inReview: number;
    queued: number;
    featured: number;
  };
  courseBreakdown: {
    id: string;
    name: string;
    slug: string;
    category: string;
    is_active: number;
    enrolled_count: number;
    subject_count: number;
    resource_count: number;
  }[];
  recentUsers: {
    id: string;
    fullName: string;
    email: string;
    role: string;
    avatarUrl: string | null;
    isVerified: boolean;
    onboardingCompleted: boolean;
    activeCourseId: string | null;
    activeCourseName: string | null;
    createdAt: string;
  }[];
  recentMocks: {
    id: string;
    user_id: string;
    user_name: string;
    course_id: string;
    course_name: string | null;
    mock_title: string;
    score: number;
    total_marks: number;
    accuracy_percent: number;
    attempted_at: string;
  }[];
}

export interface AdminUserSummary {
  id: string;
  fullName: string;
  email: string;
  role: 'student' | 'admin' | string;
  avatarUrl: string | null;
  educationLevel: string | null;
  currentClassOrSemester: string | null;
  institution: string | null;
  country: string;
  preferredLanguage: string;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
  primaryCourseId: string | null;
  activeCourseId: string | null;
  activeCourseName: string | null;
  preparationLevel: string | null;
  targetYear: string | null;
  onboardingCompleted: boolean;
  enrollmentsCount: number;
  resourcesCompleted: number;
  resourcesInProgress: number;
  mockAttempts: number;
  avgAccuracy: number | null;
  videosCompleted: number;
  tasksCompleted: number;
  tasksTotal: number;
  activeSessions: number;
}

export interface AdminUserDetail {
  user: {
    id: string;
    fullName: string;
    email: string;
    dateOfBirth: string | null;
    age: number | null;
    educationLevel: string | null;
    currentClassOrSemester: string | null;
    institution: string | null;
    country: string;
    preferredLanguage: string;
    role: 'student' | 'admin' | string;
    avatarUrl: string | null;
    isVerified: boolean;
    createdAt: string;
    updatedAt: string;
    activeSessions: number;
  };
  learningProfile: {
    primaryCourseId: string;
    activeCourseId: string;
    preparationLevel: string;
    targetYear: string | null;
    dailyStudyAvailability: string | null;
    selectedSubjects: string[];
    onboardingCompleted: boolean;
  } | null;
  enrollments: {
    id: string;
    courseId: string;
    courseName: string;
    courseSlug: string;
    courseCategory: string;
    enrollmentType: string;
    isPrimary: boolean;
    status: string;
    enrolledAt: string;
  }[];
  resourceProgress: {
    id: string;
    course_id: string;
    course_name: string | null;
    resource_id: string;
    resource_title: string | null;
    resource_type: string | null;
    status: string;
    progress: number;
    last_accessed_at: string | null;
    completed_at: string | null;
  }[];
  mockAttempts: {
    id: string;
    course_id: string;
    course_name: string | null;
    mock_title: string;
    score: number;
    total_marks: number;
    accuracy_percent: number;
    attempted_at: string;
  }[];
  aiMockResults: {
    id: string;
    test_id: string;
    course_id: string;
    course_name: string | null;
    test_title: string | null;
    score: number;
    total_questions: number;
    correct_count: number;
    time_spent: number;
    submitted_at: string;
  }[];
  plannerTasks: {
    id: string;
    course_name: string | null;
    title: string;
    scheduled_date: string;
    duration_minutes: number;
    is_completed: number;
  }[];
  videoProgress: {
    id: number;
    video_id: string;
    video_title: string | null;
    channel_title: string | null;
    watch_time_seconds: number;
    completed: number;
    last_watched_at: string | null;
  }[];
  roadmapProgress: {
    id: number;
    roadmap_id: string;
    node_id: string;
    completion_percent: number;
    completed: number;
    manual_unlocked: number;
    completed_at: string | null;
  }[];
}

export interface AdminCourse {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  icon: string;
  banner_image: string | null;
  difficulty_level: string;
  is_active: number;
  created_at: string;
  subject_count?: number;
  topic_count?: number;
  resource_count?: number;
  enrolled_count?: number;
}

export interface AdminSubject {
  id: string;
  course_id: string;
  name: string;
  slug: string;
  description: string;
  display_order: number;
}

export interface AdminTopic {
  id: string;
  subject_id: string;
  course_id: string;
  name: string;
  slug: string;
  description: string;
  display_order: number;
}

export interface AdminResource {
  id: string;
  course_id: string;
  course_name?: string | null;
  subject_id: string | null;
  subject_name?: string | null;
  topic_id: string | null;
  topic_name?: string | null;
  title: string;
  description: string;
  resource_type: 'pdf' | 'notes' | 'pyq' | 'mock' | 'roadmap' | 'video' | 'article';
  content: string;
  file_url: string | null;
  video_url: string | null;
  difficulty: string;
  visibility: 'course_only' | 'all_courses';
  created_at: string;
  updated_at: string;
}

export interface AdminProgressData {
  courseMetrics: {
    id: string;
    name: string;
    slug: string;
    enrolled_students: number;
    resources_completed: number;
    mock_attempts: number;
    avg_accuracy: number | null;
    ai_mock_attempts: number;
    tasks_completed: number;
    tasks_total: number;
  }[];
  leaderboard: {
    id: string;
    fullName: string;
    email: string;
    avatarUrl: string | null;
    activeCourseName: string | null;
    resourcesCompleted: number;
    videosCompleted: number;
    mockAttempts: number;
    avgAccuracy: number | null;
    tasksCompleted: number;
  }[];
  recentMocks: {
    id: string;
    user_id: string;
    user_name: string;
    course_name: string | null;
    mock_title: string;
    score: number;
    total_marks: number;
    accuracy_percent: number;
    attempted_at: string;
  }[];
  recentAiMocks: {
    id: string;
    test_id: string;
    user_id: string;
    user_name: string;
    course_name: string | null;
    test_title: string | null;
    score: number;
    total_questions: number;
    correct_count: number;
    time_spent: number;
    submitted_at: string;
  }[];
}

export interface AdminVideo {
  id: string;
  title: string;
  channel_title: string | null;
  thumbnail_url: string;
  duration_seconds: number;
  quality_score: number;
  is_lecture: number;
  exam_ids: string[];
  completions: number;
}

export const adminApi = {
  getOverview: () => adminRequest<AdminOverview>('/overview'),

  // Users
  listUsers: (params?: { q?: string; role?: string; courseId?: string; verified?: string }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.role) qs.set('role', params.role);
    if (params?.courseId) qs.set('courseId', params.courseId);
    if (params?.verified) qs.set('verified', params.verified);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return adminRequest<{ total: number; users: AdminUserSummary[] }>(`/users${suffix}`);
  },
  getUserDetail: (id: string) => adminRequest<AdminUserDetail>(`/users/${encodeURIComponent(id)}`),
  updateUser: (id: string, payload: Record<string, unknown>) =>
    adminRequest<{ success: boolean }>(`/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  enrollUser: (id: string, courseId: string, setAsPrimary = false) =>
    adminRequest<{ success: boolean }>(`/users/${encodeURIComponent(id)}/enroll`, {
      method: 'POST',
      body: JSON.stringify({ courseId, setAsPrimary }),
    }),
  unenrollUser: (id: string, courseId: string) =>
    adminRequest<{ success: boolean }>(`/users/${encodeURIComponent(id)}/enroll/${encodeURIComponent(courseId)}`, {
      method: 'DELETE',
    }),
  revokeUserSessions: (id: string) =>
    adminRequest<{ success: boolean }>(`/users/${encodeURIComponent(id)}/revoke-sessions`, { method: 'POST' }),
  deleteUser: (id: string) =>
    adminRequest<{ success: boolean }>(`/users/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Courses
  listCourses: () => adminRequest<{ courses: AdminCourse[] }>('/courses'),
  createCourse: (payload: Record<string, unknown>) =>
    adminRequest<{ success: boolean; id: string }>('/courses', { method: 'POST', body: JSON.stringify(payload) }),
  updateCourse: (id: string, payload: Record<string, unknown>) =>
    adminRequest<{ success: boolean }>(`/courses/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteCourse: (id: string) =>
    adminRequest<{ success: boolean }>(`/courses/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getCourseStructure: (id: string) =>
    adminRequest<{
      course: AdminCourse;
      subjects: AdminSubject[];
      topics: AdminTopic[];
      resources: AdminResource[];
    }>(`/courses/${encodeURIComponent(id)}/structure`),

  // Subjects & Topics
  createSubject: (payload: Record<string, unknown>) =>
    adminRequest<{ success: boolean; id: string }>('/subjects', { method: 'POST', body: JSON.stringify(payload) }),
  updateSubject: (id: string, payload: Record<string, unknown>) =>
    adminRequest<{ success: boolean }>(`/subjects/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSubject: (id: string) =>
    adminRequest<{ success: boolean }>(`/subjects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  createTopic: (payload: Record<string, unknown>) =>
    adminRequest<{ success: boolean; id: string }>('/topics', { method: 'POST', body: JSON.stringify(payload) }),
  updateTopic: (id: string, payload: Record<string, unknown>) =>
    adminRequest<{ success: boolean }>(`/topics/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteTopic: (id: string) =>
    adminRequest<{ success: boolean }>(`/topics/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Resources
  listResources: (params?: { courseId?: string; subjectId?: string; type?: string; q?: string }) => {
    const qs = new URLSearchParams();
    if (params?.courseId) qs.set('courseId', params.courseId);
    if (params?.subjectId) qs.set('subjectId', params.subjectId);
    if (params?.type) qs.set('type', params.type);
    if (params?.q) qs.set('q', params.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return adminRequest<{ resources: AdminResource[] }>(`/resources${suffix}`);
  },
  createResource: (payload: Record<string, unknown>) =>
    adminRequest<{ success: boolean; id: string }>('/resources', { method: 'POST', body: JSON.stringify(payload) }),
  updateResource: (id: string, payload: Record<string, unknown>) =>
    adminRequest<{ success: boolean }>(`/resources/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteResource: (id: string) =>
    adminRequest<{ success: boolean }>(`/resources/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Blogs
  listBlogs: (params?: { q?: string; status?: string; audience?: string }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.status) qs.set('status', params.status);
    if (params?.audience) qs.set('audience', params.audience);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return adminRequest<{ total: number; posts: BlogPost[] }>(`/blogs${suffix}`);
  },
  createBlog: (payload: Record<string, unknown>) =>
    adminRequest<{ success: boolean; post: BlogPost; total: number }>('/blogs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateBlog: (id: string, payload: Record<string, unknown>) =>
    adminRequest<{ success: boolean; post: BlogPost }>(`/blogs/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteBlog: (id: string) =>
    adminRequest<{ success: boolean; id: string; total: number }>(`/blogs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Progress & Videos
  getProgress: (courseId?: string) => {
    const suffix = courseId ? `?courseId=${encodeURIComponent(courseId)}` : '';
    return adminRequest<AdminProgressData>(`/progress${suffix}`);
  },
  listVideos: (params?: { q?: string; examId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.examId) qs.set('examId', params.examId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return adminRequest<{ videos: AdminVideo[] }>(`/videos${suffix}`);
  },
  updateVideo: (id: string, payload: { title?: string; qualityScore?: number; isLecture?: boolean }) =>
    adminRequest<{ success: boolean }>(`/videos/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteVideo: (id: string) =>
    adminRequest<{ success: boolean }>(`/videos/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

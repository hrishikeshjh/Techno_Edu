import React, { Suspense, lazy, useState, useCallback } from 'react';
import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { MobileNav } from './components/layout/MobileNav';
import { InitialLoadingScreen } from './components/common/InitialLoadingScreen';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import {
  DelayedRouteFallback,
  PageTransition,
  ScrollProgressBar,
  SmartScrollRestoration,
} from './components/common/RouteManager';
import { useFpsMonitor } from './hooks/useMotion';
import { LandingPage } from './pages/LandingPage';
import { SignInPage } from './pages/SignInPage';
import { ThemeProvider } from './context/ThemeContext';
import { MotionConfig } from 'framer-motion';
import { AuthProvider, useAuth } from './context/AuthContext';

// Lazy-loaded pages for minimal initial bundle & smooth route-level code splitting
const SignUpPage = lazy(() => import('./pages/SignUpPage').then((m) => ({ default: m.SignUpPage })));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })));
const OnboardingPage = lazy(() => import('./pages/OnboardingPage').then((m) => ({ default: m.OnboardingPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const LearningSettingsPage = lazy(() => import('./pages/LearningSettingsPage').then((m) => ({ default: m.LearningSettingsPage })));
const MyLearningPage = lazy(() => import('./pages/MyLearningPage').then((m) => ({ default: m.MyLearningPage })));
const CourseHubPage = lazy(() => import('./pages/CourseHubPage').then((m) => ({ default: m.CourseHubPage })));
const ExamExplorerPage = lazy(() => import('./pages/ExamExplorerPage').then((m) => ({ default: m.ExamExplorerPage })));
const ExamDetailPage = lazy(() => import('./pages/ExamDetailPage').then((m) => ({ default: m.ExamDetailPage })));
const UgcNetHubPage = lazy(() => import('./pages/UgcNetHubPage').then((m) => ({ default: m.UgcNetHubPage })));
const StudyMaterialPage = lazy(() => import('./pages/StudyMaterialPage').then((m) => ({ default: m.StudyMaterialPage })));
const LecturesRoadmapPage = lazy(() => import('./pages/LecturesRoadmapPage').then((m) => ({ default: m.LecturesRoadmapPage })));
const RoadmapPage = lazy(() => import('./pages/RoadmapPage').then((m) => ({ default: m.RoadmapPage })));
const RoadmapsDirectoryPage = lazy(() => import('./pages/RoadmapsDirectoryPage').then((m) => ({ default: m.RoadmapsDirectoryPage })));
const ExamBlueprintPage = lazy(() => import('./pages/ExamBlueprintPage').then((m) => ({ default: m.ExamBlueprintPage })));
const WatchPage = lazy(() => import('./pages/WatchPage').then((m) => ({ default: m.WatchPage })));
const MockTestGeneratorPage = lazy(() => import('./pages/MockTestGeneratorPage').then((m) => ({ default: m.MockTestGeneratorPage })));
const MockTestPage = lazy(() => import('./pages/MockTestPage').then((m) => ({ default: m.MockTestPage })));
const MockTestResultsPage = lazy(() => import('./pages/MockTestResultsPage').then((m) => ({ default: m.MockTestResultsPage })));
const MockTestHistoryPage = lazy(() => import('./pages/MockTestHistoryPage').then((m) => ({ default: m.MockTestHistoryPage })));
const PlatformsDirectoryPage = lazy(() => import('./pages/PlatformsDirectoryPage').then((m) => ({ default: m.PlatformsDirectoryPage })));
const CompleteDirectoryPage = lazy(() => import('./pages/CompleteDirectoryPage').then((m) => ({ default: m.CompleteDirectoryPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const BlogsPage = lazy(() => import('./pages/BlogsPage').then((m) => ({ default: m.BlogsPage })));
const BlogDetailPage = lazy(() => import('./pages/BlogDetailPage').then((m) => ({ default: m.BlogDetailPage })));
const BlogContributePage = lazy(() => import('./pages/BlogContributePage').then((m) => ({ default: m.BlogContributePage })));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage })));
const TermsPage = lazy(() => import('./pages/TermsPage').then((m) => ({ default: m.TermsPage })));
const CookiesPage = lazy(() => import('./pages/CookiesPage').then((m) => ({ default: m.CookiesPage })));
const ContactPage = lazy(() => import('./pages/ContactPage').then((m) => ({ default: m.ContactPage })));
const DisclaimerPage = lazy(() => import('./pages/DisclaimerPage').then((m) => ({ default: m.DisclaimerPage })));
const RefundPolicyPage = lazy(() => import('./pages/RefundPolicyPage').then((m) => ({ default: m.RefundPolicyPage })));
const AccessibilityPage = lazy(() => import('./pages/AccessibilityPage').then((m) => ({ default: m.AccessibilityPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

const STANDALONE_ROUTES = ['/login', '/signin', '/signup', '/verify-email', '/forgot-password', '/onboarding'];

const ActiveCourseRedirect: React.FC<{ section: 'resources' | 'pyq' | 'mock-tests' }> = ({ section }) => {
  const { activeCourseId } = useAuth();
  const slug = activeCourseId || 'ugc-net';
  return <Navigate to={`/courses/${slug}/${section}`} replace />;
};

const AppShell: React.FC = () => {
  const location = useLocation();
  const isProctoredMockTest =
    location.pathname.startsWith('/mock-test/') &&
    !location.pathname.startsWith('/mock-test/results/');
  const isStandalone = STANDALONE_ROUTES.includes(location.pathname) || isProctoredMockTest;
  const isLanding = location.pathname === '/';
  const hideChrome = isStandalone || isLanding;

  useFpsMonitor(import.meta.env.DEV);

  const [showInitialLoader, setShowInitialLoader] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.location.pathname !== '/') {
        return false;
      }
      return !sessionStorage.getItem('technoedu_initial_loaded');
    } catch {
      return false;
    }
  });

  const handleLoaderComplete = useCallback(() => {
    setShowInitialLoader(false);
    try {
      sessionStorage.setItem('technoedu_initial_loaded', '1');
    } catch {}
  }, []);

  return (
    <div className="min-h-dvh bg-white dark:bg-[#08090B] text-slate-900 dark:text-[#F8FAFC] flex flex-col selection:bg-brand-red selection:text-white transition-colors duration-200">
      {showInitialLoader && (
        <InitialLoadingScreen durationMs={900} onComplete={handleLoaderComplete} />
      )}
      <ScrollProgressBar hidden={isStandalone} />
      <SmartScrollRestoration />
      {!hideChrome && <Navbar />}
      <main className={`flex-1 ${!hideChrome ? 'pb-16 lg:pb-0' : ''}`}>
        <Suspense fallback={<DelayedRouteFallback delayMs={200} />}>
          <PageTransition>
            <Routes>
              {/* Public Routes ONLY */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<SignInPage />} />
              <Route path="/signin" element={<Navigate to="/login" replace />} />
              <Route path="/signup" element={<SignUpPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/privacy" element={<PrivacyPolicyPage />} />
              <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/cookies" element={<CookiesPage />} />
              <Route path="/disclaimer" element={<DisclaimerPage />} />
              <Route path="/refund-policy" element={<RefundPolicyPage />} />
              <Route path="/accessibility" element={<AccessibilityPage />} />

              {/* Onboarding (Authenticated, only when onboarding is incomplete) */}
              <Route
                path="/onboarding"
                element={
                  <ProtectedRoute requireOnboardingCompleted={false} onlyWhenOnboardingIncomplete={true}>
                    <OnboardingPage />
                  </ProtectedRoute>
                }
              />

              {/* Protected Personalized Learning Platform Routes */}
              <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
              <Route path="/planner" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
              <Route path="/my-learning" element={<ProtectedRoute><MyLearningPage /></ProtectedRoute>} />
              <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
              <Route path="/admin" element={<ProtectedRoute requireOnboardingCompleted={false}><AdminPage /></ProtectedRoute>} />
              <Route path="/settings/learning" element={<ProtectedRoute><LearningSettingsPage /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><Navigate to="/settings/learning" replace /></ProtectedRoute>} />
              <Route path="/user" element={<ProtectedRoute><Navigate to="/profile" replace /></ProtectedRoute>} />
              <Route path="/account" element={<ProtectedRoute><Navigate to="/profile" replace /></ProtectedRoute>} />

              {/* Protected Course-Specific Isolated Routes */}
              <Route path="/courses" element={<ProtectedRoute><CourseHubPage /></ProtectedRoute>} />
              <Route path="/courses/:slug" element={<ProtectedRoute><CourseHubPage /></ProtectedRoute>} />
              <Route path="/courses/:slug/subjects" element={<ProtectedRoute><CourseHubPage /></ProtectedRoute>} />
              <Route path="/courses/:slug/subjects/:subject" element={<ProtectedRoute><CourseHubPage /></ProtectedRoute>} />
              <Route path="/courses/:slug/resources" element={<ProtectedRoute><CourseHubPage /></ProtectedRoute>} />
              <Route path="/courses/:slug/pyq" element={<ProtectedRoute><CourseHubPage /></ProtectedRoute>} />
              <Route path="/courses/:slug/mock-tests" element={<ProtectedRoute><CourseHubPage /></ProtectedRoute>} />
              <Route path="/courses/:slug/video-lectures" element={<ProtectedRoute><CourseHubPage /></ProtectedRoute>} />
              <Route path="/courses/:slug/lectures" element={<ProtectedRoute><LecturesRoadmapPage /></ProtectedRoute>} />
              <Route path="/lectures" element={<ProtectedRoute><LecturesRoadmapPage /></ProtectedRoute>} />
              <Route path="/roadmap" element={<ProtectedRoute><RoadmapPage /></ProtectedRoute>} />
              <Route path="/roadmap/:examId" element={<ProtectedRoute><RoadmapPage /></ProtectedRoute>} />
              <Route path="/roadmap/:examId/node/:nodeId" element={<ProtectedRoute><RoadmapPage /></ProtectedRoute>} />
              <Route path="/roadmaps" element={<ProtectedRoute><RoadmapsDirectoryPage /></ProtectedRoute>} />
              <Route path="/roadmaps/:examId" element={<ProtectedRoute><ExamBlueprintPage /></ProtectedRoute>} />
              <Route path="/roadmaps/:examId/curriculum" element={<ProtectedRoute><ExamBlueprintPage /></ProtectedRoute>} />
              <Route path="/exams/:examId/roadmap" element={<ProtectedRoute><ExamBlueprintPage /></ProtectedRoute>} />
              <Route path="/watch/:videoId" element={<ProtectedRoute><WatchPage /></ProtectedRoute>} />

              {/* Protected Educational Directories & Resources */}
              <Route path="/exams" element={<ProtectedRoute><ExamExplorerPage /></ProtectedRoute>} />
              <Route path="/exams/ugc-net" element={<ProtectedRoute><UgcNetHubPage /></ProtectedRoute>} />
              <Route path="/exams/ugc-net-jrf" element={<ProtectedRoute><Navigate to="/exams/ugc-net" replace /></ProtectedRoute>} />
              <Route path="/exams/:id" element={<ProtectedRoute><ExamDetailPage /></ProtectedRoute>} />
              <Route path="/library" element={<ProtectedRoute><StudyMaterialPage /></ProtectedRoute>} />
              <Route path="/study-materials" element={<ProtectedRoute><StudyMaterialPage /></ProtectedRoute>} />
              <Route path="/study-material" element={<ProtectedRoute><Navigate to="/study-materials" replace /></ProtectedRoute>} />
              <Route path="/platforms" element={<ProtectedRoute><PlatformsDirectoryPage /></ProtectedRoute>} />
              <Route path="/directory" element={<ProtectedRoute><CompleteDirectoryPage /></ProtectedRoute>} />
              <Route path="/pyq" element={<ProtectedRoute><ActiveCourseRedirect section="pyq" /></ProtectedRoute>} />
              <Route path="/mock-tests" element={<ProtectedRoute><ActiveCourseRedirect section="mock-tests" /></ProtectedRoute>} />
              <Route path="/practice" element={<ProtectedRoute><ActiveCourseRedirect section="mock-tests" /></ProtectedRoute>} />
              <Route path="/test-series" element={<ProtectedRoute><ActiveCourseRedirect section="mock-tests" /></ProtectedRoute>} />

              {/* Protected RAG AI Mock Test Routes */}
              <Route path="/mock-test-generator" element={<ProtectedRoute><MockTestGeneratorPage /></ProtectedRoute>} />
              <Route path="/mock-test/results/:testId" element={<ProtectedRoute><MockTestResultsPage /></ProtectedRoute>} />
              <Route path="/mock-test/:testId" element={<ProtectedRoute><MockTestPage /></ProtectedRoute>} />
              <Route path="/mock-test-history" element={<ProtectedRoute><MockTestHistoryPage /></ProtectedRoute>} />

              {/* Blogs & Knowledge Hub Routes (Public reading; contributing requires login) */}
              <Route path="/blogs" element={<BlogsPage />} />
              <Route path="/blogs/contribute" element={<ProtectedRoute><BlogContributePage /></ProtectedRoute>} />
              <Route path="/blogs/:slug" element={<BlogDetailPage />} />

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </PageTransition>
        </Suspense>
      </main>
      {!hideChrome && <Footer />}
      {!hideChrome && <MobileNav />}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <MotionConfig reducedMotion="user">
          <AppShell />
        </MotionConfig>
      </AuthProvider>
    </ThemeProvider>
  );
};

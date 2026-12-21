import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { COURSE_CONFIGS } from '../lib/personalization/courseConfig';
import { fetchStreak } from '../lib/personalization/userLearningProfile';
import { Breadcrumb } from '../components/common/Breadcrumb';
import { DailyStreakCard, type DailyStreakData } from '../components/common/DailyStreakCard';
import { UserAvatar } from '../components/common/UserAvatar';
import {
  Camera,
  Loader2,
  Trash2,
  ShieldCheck,
  Settings,
  GraduationCap,
  Award,
} from 'lucide-react';

const AVATAR_SIZE = 256;

/** Center-crops an image file to a square JPEG data URL for the profile photo. */
function resizeImageToAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const sourceSize = Math.min(img.naturalWidth, img.naturalHeight);
        if (!sourceSize) throw new Error('Could not read that image.');
        const sx = Math.floor((img.naturalWidth - sourceSize) / 2);
        const sy = Math.floor((img.naturalHeight - sourceSize) / 2);
        const canvas = document.createElement('canvas');
        canvas.width = AVATAR_SIZE;
        canvas.height = AVATAR_SIZE;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Could not process that image.');
        ctx.drawImage(img, sx, sy, sourceSize, sourceSize, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
        URL.revokeObjectURL(objectUrl);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      } catch (error) {
        URL.revokeObjectURL(objectUrl);
        reject(error);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read that image. Please choose a PNG, JPEG or WebP photo.'));
    };
    img.src = objectUrl;
  });
}

export const ProfilePage: React.FC = () => {
  const { user, activeCourseId, enrollments, isAuthenticated, isLoading, updateAvatar } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUpdatingPhoto, setIsUpdatingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [streak, setStreak] = useState<DailyStreakData | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchStreak()
      .then((res) => setStreak(res?.streak || null))
      .catch(() => {});
  }, [isAuthenticated]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#08090B] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-brand-red border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  const primaryConfig = user.learningProfile?.primaryCourseId
    ? COURSE_CONFIGS[user.learningProfile.primaryCourseId]
    : null;

  const handlePhotoSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setPhotoError('Please choose a PNG, JPEG or WebP photo.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setPhotoError('That image is too large. Please choose one under 10 MB.');
      return;
    }

    setIsUpdatingPhoto(true);
    setPhotoError(null);
    try {
      const dataUrl = await resizeImageToAvatarDataUrl(file);
      await updateAvatar(dataUrl);
    } catch (error: any) {
      setPhotoError(error?.message || 'Could not update your profile photo.');
    } finally {
      setIsUpdatingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setIsUpdatingPhoto(true);
    setPhotoError(null);
    try {
      await updateAvatar(null);
    } catch (error: any) {
      setPhotoError(error?.message || 'Could not remove your profile photo.');
    } finally {
      setIsUpdatingPhoto(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#08090B] text-slate-900 dark:text-[#F8FAFC] pt-6 pb-20 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        
        {/* Breadcrumb */}
        <Breadcrumb
          items={[
            { label: 'Home', path: '/' },
            { label: 'Dashboard', path: '/dashboard' },
            { label: 'Student Profile' },
          ]}
        />

        {/* Profile Card Header */}
        <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="relative flex-shrink-0">
                <UserAvatar
                  fullName={user.fullName}
                  avatarUrl={user.avatarUrl}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl shadow-md"
                  textClassName="text-xl sm:text-2xl"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handlePhotoSelected}
                  aria-label="Upload profile photo"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUpdatingPhoto}
                  title="Change profile photo"
                  aria-label="Change profile photo"
                  className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-white dark:bg-[#15171C] border border-slate-200 dark:border-[#252932] text-slate-600 dark:text-slate-300 hover:text-brand-red dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-900/50 shadow-sm flex items-center justify-center transition-colors disabled:opacity-60"
                >
                  {isUpdatingPhoto ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {user.fullName}
                  </h1>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/50 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    <span>Verified Student</span>
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-[#A7AFBD] mt-0.5">{user.email}</p>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                  <span>Level: <strong>{user.educationLevel || 'Undergraduate'}</strong></span>
                  <span>•</span>
                  <span>Language: <strong>{user.preferredLanguage || 'English'}</strong></span>
                  {user.avatarUrl && (
                    <>
                      <span>•</span>
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        disabled={isUpdatingPhoto}
                        className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 transition-colors disabled:opacity-60"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove photo</span>
                      </button>
                    </>
                  )}
                </div>
                {photoError && (
                  <p className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">{photoError}</p>
                )}
              </div>
            </div>

            <Link
              to="/settings/learning"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#15171C] hover:bg-slate-50 dark:hover:bg-[#1E222B] text-xs font-bold text-slate-800 dark:text-[#F8FAFC] transition-colors shadow-xs"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Manage Learning Settings</span>
            </Link>
          </div>
        </div>

        {/* Daily Star Streak */}
        <DailyStreakCard streak={streak} />

        {/* 2-Column Info Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* Card 1: Academic & Demographic Details */}
          <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-6 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] mb-4 flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-brand-red" />
              <span>Academic Profile</span>
            </h2>

            <dl className="space-y-3.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-[#1E222B]">
                <dt className="text-slate-400">Education Level</dt>
                <dd className="font-semibold text-slate-800 dark:text-[#F8FAFC]">{user.educationLevel || 'Undergraduate'}</dd>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-[#1E222B]">
                <dt className="text-slate-400">Current Semester/Class</dt>
                <dd className="font-semibold text-slate-800 dark:text-[#F8FAFC]">{user.currentClassOrSemester || 'Not specified'}</dd>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-[#1E222B]">
                <dt className="text-slate-400">Institution</dt>
                <dd className="font-semibold text-slate-800 dark:text-[#F8FAFC]">{user.institution || 'Self-study'}</dd>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-[#1E222B]">
                <dt className="text-slate-400">Country</dt>
                <dd className="font-semibold text-slate-800 dark:text-[#F8FAFC]">{user.country || 'India'}</dd>
              </div>
              <div className="flex justify-between py-1.5">
                <dt className="text-slate-400">Preferred Language</dt>
                <dd className="font-semibold text-slate-800 dark:text-[#F8FAFC]">{user.preferredLanguage || 'English'}</dd>
              </div>
            </dl>
          </div>

          {/* Card 2: Current Examination Goals */}
          <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl p-6 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] mb-4 flex items-center gap-2">
              <Award className="w-4 h-4 text-brand-red" />
              <span>Examination Goals &amp; Enrollments</span>
            </h2>

            {user.learningProfile ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-red-50/60 dark:bg-red-950/20 border border-red-100 dark:border-red-900/30">
                  <div className="text-[10px] font-bold text-brand-red uppercase tracking-wider mb-1">
                    Primary Examination Goal
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {primaryConfig?.name || user.learningProfile.primaryCourseId}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-[#A7AFBD] mt-0.5">
                    Target Year: {user.learningProfile.targetYear} • Pace: {user.learningProfile.preparationLevel}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                    Enrolled Courses ({enrollments.length})
                  </div>
                  <div className="space-y-2">
                    {enrollments.map((e) => (
                      <div
                        key={e.courseId}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-[#252932] flex items-center justify-between text-xs"
                      >
                        <span className="font-bold text-slate-800 dark:text-[#F8FAFC]">{e.courseName}</span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-[#1E222B] text-slate-600 dark:text-[#A7AFBD]">
                          {e.isPrimary ? 'Primary' : 'Secondary'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">No examination goals selected yet.</p>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};

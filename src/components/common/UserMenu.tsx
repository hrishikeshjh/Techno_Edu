import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { COURSE_CONFIGS } from '../../lib/personalization/courseConfig';
import {
  User,
  LogOut,
  Settings,
  BookOpen,
  LayoutDashboard,
  GraduationCap,
  ChevronDown,
  Library,
  Shield,
} from 'lucide-react';
import { UserAvatar } from './UserAvatar';

export const UserMenu: React.FC = () => {
  const { user, activeCourseId, logout } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  if (!user) return null;

  const currentCourse = activeCourseId ? COURSE_CONFIGS[activeCourseId] : null;

  const handleLogout = async () => {
    setIsOpen(false);
    await logout();
    navigate('/');
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        className="btn-press flex items-center gap-2 p-1 pl-1.5 pr-2.5 rounded-xl border border-slate-200 dark:border-[#252932] bg-white dark:bg-[#111318] hover:bg-slate-50 dark:hover:bg-[#15171C] transition-colors shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/35"
        aria-label="User navigation menu"
      >
        <UserAvatar
          fullName={user.fullName}
          avatarUrl={user.avatarUrl}
          className="w-7 h-7 rounded-lg shadow-xs"
          textClassName="text-xs font-bold"
        />
        <div className="hidden sm:block text-left">
          <div className="text-xs font-bold text-slate-800 dark:text-[#F8FAFC] leading-none truncate max-w-[100px]">
            {user.fullName.split(' ')[0]}
          </div>
          {currentCourse && (
            <div className="text-[10px] font-medium text-brand-red dark:text-red-400 leading-tight">
              {currentCourse.shortCode}
            </div>
          )}
        </div>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div role="menu" className="dropdown-panel absolute top-full right-0 mt-2 w-64 bg-white dark:bg-[#111318] rounded-2xl shadow-xl border border-slate-200/90 dark:border-[#252932] overflow-hidden z-50 overscroll-contain">
          {/* Header */}
          <div className="p-3.5 bg-slate-50 dark:bg-[#15171C] border-b border-slate-100 dark:border-[#252932]">
            <div className="flex items-center gap-2.5">
              <UserAvatar
                fullName={user.fullName}
                avatarUrl={user.avatarUrl}
                className="w-9 h-9 rounded-xl shadow-xs"
                textClassName="text-xs font-bold"
              />
              <div className="min-w-0">
                <div className="font-bold text-xs text-slate-900 dark:text-[#F8FAFC] truncate">
                  {user.fullName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#737B89] truncate">
                  {user.email}
                </div>
              </div>
            </div>
            {currentCourse && (
              <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-red-50 dark:bg-red-950/40 text-[10px] font-bold text-brand-red dark:text-red-400">
                <GraduationCap className="w-3 h-3" />
                <span>{currentCourse.name}</span>
              </div>
            )}
          </div>

          {/* Links */}
          <div className="p-1.5">
            <Link
              to="/dashboard"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-[#A7AFBD] hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#1A1D23] rounded-xl transition-colors"
            >
              <LayoutDashboard className="w-4 h-4 text-slate-400" />
              <span>Personalized Dashboard</span>
            </Link>

            <Link
              to="/my-learning"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-[#A7AFBD] hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#1A1D23] rounded-xl transition-colors"
            >
              <BookOpen className="w-4 h-4 text-slate-400" />
              <span>My Learning Space</span>
            </Link>

            <Link
              to={`/courses/${activeCourseId || 'ugc-net'}/resources`}
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-[#A7AFBD] hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#1A1D23] rounded-xl transition-colors"
            >
              <Library className="w-4 h-4 text-slate-400" />
              <span>Study Materials</span>
            </Link>

            <Link
              to="/profile"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-[#A7AFBD] hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#1A1D23] rounded-xl transition-colors"
            >
              <User className="w-4 h-4 text-slate-400" />
              <span>Student Profile</span>
            </Link>

            <Link
              to="/settings/learning"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-[#A7AFBD] hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#1A1D23] rounded-xl transition-colors"
            >
              <Settings className="w-4 h-4 text-slate-400" />
              <span>Course &amp; Learning Settings</span>
            </Link>

            {user.role === 'admin' && (
              <Link
                to="/admin"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-brand-red dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl transition-colors"
              >
                <Shield className="w-4 h-4" />
                <span>Admin Panel</span>
              </Link>
            )}
          </div>

          {/* Logout */}
          <div className="p-1.5 border-t border-slate-100 dark:border-[#252932] bg-slate-50/50 dark:bg-[#15171C]/50">
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

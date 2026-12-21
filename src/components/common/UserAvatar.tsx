import React, { useEffect, useState } from 'react';

export function getInitials(fullName?: string | null): string {
  if (!fullName || !fullName.trim()) return 'ST';
  return fullName
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

interface UserAvatarProps {
  fullName?: string | null;
  avatarUrl?: string | null;
  /** Sizing + rounding classes, e.g. "w-16 h-16 rounded-2xl". */
  className?: string;
  /** Text sizing for the initials fallback. */
  textClassName?: string;
}

/**
 * Renders the user's profile photo when available, falling back to their
 * initials if there is no photo or the image fails to load.
 */
export const UserAvatar: React.FC<UserAvatarProps> = ({
  fullName,
  avatarUrl,
  className = 'w-16 h-16 rounded-2xl',
  textClassName = 'text-xl',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);

  if (avatarUrl && !failed) {
    return (
      <img
        src={avatarUrl}
        alt={fullName ? `${fullName}'s profile photo` : 'Profile photo'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} object-cover bg-slate-100 dark:bg-[#1E222B]`}
      />
    );
  }

  return (
    <div
      aria-label={fullName ? `${fullName} avatar` : 'User avatar'}
      className={`${className} bg-gradient-to-tr from-brand-red to-rose-500 text-white font-extrabold flex items-center justify-center shadow-md ${textClassName}`}
    >
      {getInitials(fullName)}
    </div>
  );
};

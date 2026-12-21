import React from 'react';
import { Link } from 'react-router-dom';

export interface BreadcrumbItem {
  label: string;
  path?: string;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  className?: string;
}

export const Breadcrumb: React.FC<BreadcrumbProps> = ({ items, className = '' }) => {
  const normalizedItems =
    items[0]?.label?.trim().toLowerCase() === 'home' && items[0]?.path === '/'
      ? items.slice(1)
      : items;

  return (
    <nav
      aria-label="Breadcrumb"
      className={`breadcrumb mb-4 sm:mb-6 flex items-center flex-wrap gap-2 text-xs sm:text-sm text-slate-400 dark:text-[#7F8795] no-min-touch ${className}`}
    >
      <Link
        to="/"
        className="inline-flex items-center text-slate-500 dark:text-[#A7AFBD] hover:text-brand-red dark:hover:text-red-400 font-medium transition-colors no-min-touch"
      >
        Home
      </Link>

      {normalizedItems.map((item, index) => {
        const isLast = index === normalizedItems.length - 1;
        return (
          <React.Fragment key={index}>
            <span
              className="text-slate-300 dark:text-[#252932] font-normal select-none inline-flex items-center leading-none"
              aria-hidden="true"
            >
              /
            </span>
            {item.path && !isLast ? (
              <Link
                to={item.path}
                className="inline-flex items-center text-slate-500 dark:text-[#A7AFBD] hover:text-brand-red dark:hover:text-red-400 font-medium transition-colors no-min-touch"
              >
                {item.label}
              </Link>
            ) : (
              <span
                className="inline-flex items-center text-slate-700 dark:text-[#F8FAFC] font-medium truncate no-min-touch"
                aria-current={isLast ? 'page' : undefined}
              >
                {item.label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};

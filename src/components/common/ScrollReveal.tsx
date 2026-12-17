import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../../hooks/useMotion';

export type ScrollAnimationType =
  | 'fade-up'
  | 'fade-down'
  | 'fade-left'
  | 'fade-right'
  | 'zoom-in'
  | 'scale-up';

export interface ScrollRevealProps {
  children: React.ReactNode;
  animation?: ScrollAnimationType;
  delay?: number;
  duration?: number;
  threshold?: number;
  rootMargin?: string;
  className?: string;
  triggerOnce?: boolean;
  /** Automatically stagger direct React element children */
  staggerChildren?: boolean;
  /** Delay step in ms between staggered children (default 60ms) */
  staggerInterval?: number;
}

const ENTRANCE_EASING = 'cubic-bezier(0.16, 1, 0.3, 1)';

const getInitialTransform = (animation: ScrollAnimationType): string => {
  switch (animation) {
    case 'fade-up':
      return 'translate3d(0, 20px, 0)';
    case 'fade-down':
      return 'translate3d(0, -20px, 0)';
    case 'fade-left':
      return 'translate3d(20px, 0, 0)';
    case 'fade-right':
      return 'translate3d(-20px, 0, 0)';
    case 'zoom-in':
    case 'scale-up':
      return 'scale3d(0.96, 0.96, 1)';
    default:
      return 'none';
  }
};

export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  animation = 'fade-up',
  delay = 0,
  duration = 520,
  threshold = 0.1,
  rootMargin = '0px 0px -36px 0px',
  className = '',
  triggerOnce = true,
  staggerChildren = false,
  staggerInterval = 60,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [isVisible, setIsVisible] = useState(prefersReducedMotion);
  const [hasSettled, setHasSettled] = useState(prefersReducedMotion);
  const domRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (prefersReducedMotion) {
      setIsVisible(true);
      setHasSettled(true);
      return;
    }

    const el = domRef.current;
    if (!el) return;

    // Fallback for browsers without IntersectionObserver
    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      setHasSettled(true);
      return;
    }

    let settleTimer: number | null = null;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
            settleTimer = window.setTimeout(() => {
              setHasSettled(true);
            }, duration + delay + 80);

            if (triggerOnce) {
              observer.unobserve(entry.target);
            }
          } else if (!triggerOnce) {
            if (settleTimer !== null) {
              window.clearTimeout(settleTimer);
              settleTimer = null;
            }
            setIsVisible(false);
            setHasSettled(false);
          }
        }
      },
      { threshold, rootMargin }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      if (settleTimer !== null) window.clearTimeout(settleTimer);
    };
  }, [threshold, rootMargin, triggerOnce, prefersReducedMotion, duration, delay]);

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  // Staggered children mode: each direct element child transitions cleanly on GPU
  if (staggerChildren) {
    const childArray = React.Children.toArray(children);
    return (
      <div ref={domRef} className={className}>
        {childArray.map((child, idx) => {
          const itemDelay = delay + idx * staggerInterval;
          const itemStyle: React.CSSProperties = {
            transitionProperty: 'opacity, transform',
            transitionDuration: `${duration}ms`,
            transitionDelay: `${itemDelay}ms`,
            transitionTimingFunction: ENTRANCE_EASING,
            opacity: isVisible ? 1 : 0,
            transform: hasSettled ? 'none' : isVisible ? 'translate3d(0, 0, 0) scale3d(1, 1, 1)' : getInitialTransform(animation),
            willChange: hasSettled ? 'auto' : 'opacity, transform',
          };
          return (
            <div key={React.isValidElement(child) && child.key != null ? child.key : idx} style={itemStyle}>
              {child}
            </div>
          );
        })}
      </div>
    );
  }

  const style: React.CSSProperties = {
    transitionProperty: 'opacity, transform',
    transitionDuration: `${duration}ms`,
    transitionDelay: `${delay}ms`,
    transitionTimingFunction: ENTRANCE_EASING,
    opacity: isVisible ? 1 : 0,
    transform: hasSettled ? 'none' : isVisible ? 'translate3d(0, 0, 0) scale3d(1, 1, 1)' : getInitialTransform(animation),
    willChange: hasSettled ? 'auto' : 'opacity, transform',
  };

  return (
    <div
      ref={domRef}
      style={style}
      className={className}
      onTransitionEnd={(e) => {
        if (e.target === domRef.current && isVisible && !hasSettled) {
          setHasSettled(true);
        }
      }}
    >
      {children}
    </div>
  );
};

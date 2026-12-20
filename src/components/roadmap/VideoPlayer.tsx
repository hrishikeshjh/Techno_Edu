import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  CheckCircle2,
  Captions,
  FastForward,
  Gauge,
  Pause,
  Play,
  Rewind,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { VideoProgress } from '../../types/roadmap';
import { formatDurationSeconds } from '../../lib/roadmapApi';
import { LockOverlay } from './LockOverlay';

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface VideoPlayerProps {
  video: VideoProgress;
  onHeartbeat: (payload: {
    videoId: string;
    watchTimeSeconds: number;
    lastPositionSeconds: number;
    durationSeconds: number;
  }) => void | Promise<void>;
  onComplete: (payload: {
    videoId: string;
    watchTimeSeconds: number;
    durationSeconds: number;
  }) => void | Promise<void>;
  isSaving?: boolean;
  autoPlay?: boolean;
}

const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2];

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  video,
  onHeartbeat,
  onComplete,
  isSaving = false,
  autoPlay = false,
}) => {
  const playerContainerRef = useRef<HTMLDivElement>(null);
  const ytPlayerRef = useRef<any>(null);
  const containerId = `yt-player-${video.videoId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(video.lastPositionSeconds || video.watchTime || 0);
  const [watchTime, setWatchTime] = useState(video.watchTime || 0);
  const [duration, setDuration] = useState(video.duration || 0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [captionsEnabled, setCaptionsEnabled] = useState(true);
  const [qualityLabel, setQualityLabel] = useState<'hd720' | 'hd1080' | 'auto'>('hd720');
  const [announcement, setAnnouncement] = useState('');
  const [apiReady, setApiReady] = useState(false);
  const autoCompletedRef = useRef(video.completed);

  // Sync local state when switching videos
  useEffect(() => {
    setCurrentTime(video.lastPositionSeconds || video.watchTime || 0);
    setWatchTime(video.watchTime || 0);
    setDuration(video.duration || 0);
    autoCompletedRef.current = video.completed;
    setIsPlaying(false);
  }, [video.videoId, video.completed]);

  const effectiveDuration = Math.max(duration, video.duration || 0);
  const pct =
    video.completed
      ? 100
      : effectiveDuration > 0
      ? Math.min(100, Math.round((watchTime / effectiveDuration) * 100))
      : 0;

  // Load YouTube IFrame API once
  useEffect(() => {
    if (video.locked) return;
    if (window.YT && window.YT.Player) {
      setApiReady(true);
      return;
    }

    const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existingScript) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }

    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      setApiReady(true);
    };
  }, [video.locked]);

  // Instantiate YT.Player when API is ready
  useEffect(() => {
    if (!apiReady || video.locked || !window.YT?.Player) return;

    let destroyed = false;
    try {
      ytPlayerRef.current = new window.YT.Player(containerId, {
        videoId: video.videoId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          cc_load_policy: captionsEnabled ? 1 : 0,
          start: Math.floor(video.lastPositionSeconds || 0),
          autoplay: autoPlay ? 1 : 0,
        },
        events: {
          onReady: (event: any) => {
            if (destroyed) return;
            const d = Number(event.target?.getDuration?.() || 0);
            if (d > 0) setDuration(d);
            event.target?.setPlaybackRate?.(playbackRate);
          },
          onStateChange: (event: any) => {
            if (destroyed) return;
            const state = event.data;
            // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
            setIsPlaying(state === 1);
            if (state === 0 && !autoCompletedRef.current) {
              autoCompletedRef.current = true;
              const d = Number(event.target?.getDuration?.() || effectiveDuration);
              onComplete({
                videoId: video.videoId,
                watchTimeSeconds: d,
                durationSeconds: d,
              });
              setAnnouncement(`Completed ${video.title}. Next lecture unlocked!`);
            }
          },
        },
      });
    } catch {
      // Fallback iframe remains visible
    }

    return () => {
      destroyed = true;
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
      ytPlayerRef.current = null;
    };
  }, [apiReady, video.videoId, video.locked]);

  // Poll playback position & emit 30s heartbeat + 90% auto-complete
  useEffect(() => {
    if (video.locked) return;

    let secondsSinceHeartbeat = 0;
    const interval = setInterval(() => {
      const player = ytPlayerRef.current;
      let pos = currentTime;
      let dur = effectiveDuration;

      if (player && typeof player.getCurrentTime === 'function') {
        try {
          pos = Number(player.getCurrentTime() || 0);
          const pDur = Number(player.getDuration?.() || 0);
          if (pDur > 0) {
            dur = pDur;
            setDuration(pDur);
          }
        } catch {
          // Ignore
        }
      } else if (isPlaying) {
        pos = currentTime + 1;
      }

      if (isPlaying) {
        setCurrentTime(pos);
        setWatchTime((prev) => {
          const nextWatch = Math.max(prev + 1, Math.round(pos));
          if (dur > 0 && nextWatch >= dur * 0.9 && !autoCompletedRef.current) {
            autoCompletedRef.current = true;
            onComplete({
              videoId: video.videoId,
              watchTimeSeconds: nextWatch,
              durationSeconds: dur,
            });
            setAnnouncement(`90% reached on ${video.title}. Marked complete!`);
          }
          return nextWatch;
        });

        secondsSinceHeartbeat++;
        if (secondsSinceHeartbeat >= 30) {
          secondsSinceHeartbeat = 0;
          onHeartbeat({
            videoId: video.videoId,
            watchTimeSeconds: Math.max(watchTime, Math.round(pos)),
            lastPositionSeconds: Math.round(pos),
            durationSeconds: dur,
          });
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [video.videoId, video.locked, isPlaying, currentTime, watchTime, effectiveDuration, onHeartbeat, onComplete]);

  const togglePlay = useCallback(() => {
    const player = ytPlayerRef.current;
    if (player && typeof player.playVideo === 'function') {
      if (isPlaying) player.pauseVideo();
      else player.playVideo();
    }
    setIsPlaying((p) => !p);
  }, [isPlaying]);

  const seekBy = useCallback(
    (delta: number) => {
      const player = ytPlayerRef.current;
      const target = Math.max(0, Math.min(effectiveDuration || 3600, currentTime + delta));
      if (player && typeof player.seekTo === 'function') {
        player.seekTo(target, true);
      }
      setCurrentTime(target);
      setAnnouncement(`Seeked to ${formatDurationSeconds(target)}`);
    },
    [currentTime, effectiveDuration]
  );

  const cycleSpeed = useCallback(() => {
    const idx = PLAYBACK_RATES.indexOf(playbackRate);
    const nextRate = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    setPlaybackRate(nextRate);
    try {
      ytPlayerRef.current?.setPlaybackRate?.(nextRate);
    } catch {
      // Ignore
    }
    setAnnouncement(`Playback speed set to ${nextRate}x`);
  }, [playbackRate]);

  // Keyboard shortcuts when player container is focused
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (video.locked) return;
    if (e.key === ' ' || e.key === 'k') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      seekBy(10);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      seekBy(-10);
    } else if (e.key.toLowerCase() === 'c') {
      e.preventDefault();
      setCaptionsEnabled((c) => !c);
    }
  };

  return (
    <div
      ref={playerContainerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      aria-label={`Video player for ${video.title}`}
      className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#252932] rounded-3xl overflow-hidden shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
    >
      {/* Screen reader live region */}
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {/* Responsive 16:9 YouTube Video Frame */}
      <div className="relative aspect-video w-full bg-slate-950">
        {video.locked ? (
          <LockOverlay
            title="Video Locked"
            requirement={video.unlockRequirement || 'Complete the previous lecture (≥90% watched) to unlock.'}
            className="absolute inset-0"
          />
        ) : (
          <>
            <div id={containerId} className="absolute inset-0 w-full h-full" />
            {!apiReady && (
              <iframe
                key={video.videoId}
                src={`https://www.youtube-nocookie.com/embed/${video.videoId}?rel=0&modestbranding=1&cc_load_policy=${
                  captionsEnabled ? 1 : 0
                }`}
                title={video.title}
                className="absolute inset-0 w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            )}
          </>
        )}
      </div>

      {/* Coursera-style Player Control Bar & Progress Tracker */}
      <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-[#252932] space-y-4">
        {/* Progress bar */}
        <div className="space-y-1.5">
          <div className="w-full h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                video.completed ? 'bg-green-500' : 'bg-blue-500'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 dark:text-[#A7AFBD]">
            <span className="tabular-nums">
              Watched: {formatDurationSeconds(watchTime)} / {formatDurationSeconds(effectiveDuration)} ({pct}%)
            </span>
            <span>Auto-completes at 90% · Space: Play/Pause · ←/→: ±10s</span>
          </div>
        </div>

        {/* Controls & Complete Action */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={video.locked}
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause video' : 'Play video'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-slate-800 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-[#252932] disabled:opacity-50"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              disabled={video.locked}
              onClick={() => seekBy(-10)}
              aria-label="Rewind 10 seconds"
              className="p-2 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#252932] disabled:opacity-50"
              title="Rewind 10s (Left Arrow)"
            >
              <Rewind className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={video.locked}
              onClick={() => seekBy(10)}
              aria-label="Forward 10 seconds"
              className="p-2 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#252932] disabled:opacity-50"
              title="Forward 10s (Right Arrow)"
            >
              <FastForward className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={video.locked}
              onClick={cycleSpeed}
              aria-label={`Playback speed ${playbackRate}x`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-[#252932] disabled:opacity-50"
            >
              <Gauge className="w-3.5 h-3.5" />
              <span>{playbackRate}x</span>
            </button>

            <button
              type="button"
              disabled={video.locked}
              onClick={() => setCaptionsEnabled((c) => !c)}
              aria-pressed={captionsEnabled}
              aria-label="Toggle captions"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                captionsEnabled
                  ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300'
                  : 'bg-slate-100 dark:bg-[#1E222B] text-slate-600 dark:text-slate-400'
              }`}
            >
              <Captions className="w-3.5 h-3.5" />
              <span>CC</span>
            </button>

            <button
              type="button"
              disabled={video.locked}
              onClick={() =>
                setQualityLabel((q) => (q === 'hd720' ? 'hd1080' : q === 'hd1080' ? 'auto' : 'hd720'))
              }
              aria-label="Cycle preferred quality"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-slate-600 dark:text-slate-300 text-xs font-bold"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{qualityLabel === 'hd1080' ? '1080p' : qualityLabel === 'hd720' ? '720p HD' : 'Auto'}</span>
            </button>
          </div>

          <div className="shrink-0">
            {video.completed ? (
              <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Lecture Completed</span>
              </span>
            ) : (
              <button
                type="button"
                disabled={video.locked || isSaving}
                onClick={() =>
                  onComplete({
                    videoId: video.videoId,
                    watchTimeSeconds: Math.max(watchTime, Math.ceil(effectiveDuration * 0.9)),
                    durationSeconds: effectiveDuration,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-red hover:bg-brand-darkred disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-all"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Saving...' : 'Mark Complete & Unlock Next'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

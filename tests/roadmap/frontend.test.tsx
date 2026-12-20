import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressRing } from '../../src/components/roadmap/ProgressRing';
import { LockOverlay } from '../../src/components/roadmap/LockOverlay';
import { VideoCard } from '../../src/components/roadmap/VideoCard';
import { VideoPlayer } from '../../src/components/roadmap/VideoPlayer';
import { RoadmapOverview } from '../../src/components/roadmap/RoadmapOverview';
import type { ExamRoadmapTree, VideoProgress } from '../../src/types/roadmap';

vi.mock('../../src/context/AuthContext', () => ({
  getStoredToken: () => 'test-token',
  useAuth: () => ({
    user: { id: 'u1', fullName: 'Test Student', email: 'test@example.com', role: 'student' },
    token: 'test-token',
    isAuthenticated: true,
    activeCourseId: 'jee-main',
    enrollments: [{ courseId: 'jee-main' }],
  }),
}));

const sampleVideos: VideoProgress[] = [
  {
    videoId: 'vid-1',
    title: 'Thermodynamics First Law Lecture',
    thumbnail: 'https://i.ytimg.com/vi/vid-1/hqdefault.jpg',
    duration: 3600,
    durationFormatted: '1:00:00',
    channel: 'NPTEL',
    viewCount: 1200000,
    qualityScore: 0.92,
    order: 1,
    watchTime: 1800,
    percent: 50,
    completed: false,
    lastPositionSeconds: 1800,
    lastWatchedAt: '2026-01-01T00:00:00Z',
    locked: false,
    unlockRequirement: null,
  },
  {
    videoId: 'vid-2',
    title: 'Second Law & Carnot Engine',
    thumbnail: 'https://i.ytimg.com/vi/vid-2/hqdefault.jpg',
    duration: 2700,
    durationFormatted: '45:00',
    channel: 'MIT OpenCourseWare',
    viewCount: 800000,
    qualityScore: 0.9,
    order: 2,
    watchTime: 0,
    percent: 0,
    completed: false,
    lastPositionSeconds: 0,
    lastWatchedAt: null,
    locked: true,
    unlockRequirement: 'Complete "Thermodynamics First Law Lecture" (≥90% watched) to unlock.',
  },
];

const sampleRoadmap: ExamRoadmapTree = {
  examId: 'jee-main',
  courseName: 'JEE Main & Advanced',
  shortCode: 'JEE Main',
  tagline: 'Step-by-step physics, chemistry, and math video roadmap',
  topics: ['Thermodynamics'],
  examLocked: false,
  isEnrolled: true,
  overallCompletionPercent: 25,
  totalNodes: 1,
  completedNodes: 0,
  totalVideos: 2,
  completedVideos: 0,
  remainingHours: 1.3,
  nodes: [
    {
      id: 'jee-phy-thermo',
      title: 'Thermodynamics & Kinetic Theory',
      description: 'Master first and second laws of thermodynamics.',
      order: 1,
      estimatedHours: 1.8,
      prerequisites: [],
      resources: [],
      completionPercent: 25,
      completed: false,
      isLocked: false,
      videos: sampleVideos,
    },
  ],
};

describe('Roadmap UI Components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders ProgressRing with accessible ARIA progressbar and watched tooltip', () => {
    render(
      <ProgressRing
        percent={72}
        watchTimeSeconds={2723}
        durationSeconds={4365}
        label="Thermodynamics progress"
      />
    );
    const bar = screen.getByRole('progressbar', { name: 'Thermodynamics progress' });
    expect(bar).toHaveAttribute('aria-valuenow', '72');
    expect(bar).toHaveAttribute('title', '45:23 / 1:12:45 watched');
    expect(screen.getByText('72%')).toBeInTheDocument();
  });

  it('renders LockOverlay with unlock requirements and optional CTA', () => {
    const onEnroll = vi.fn();
    render(
      <LockOverlay
        title="Module Locked"
        requirement="Complete previous video (≥90%) to unlock"
        actionLabel="Enroll Now"
        onAction={onEnroll}
      />
    );
    expect(screen.getByText('Module Locked')).toBeInTheDocument();
    expect(screen.getByText('Complete previous video (≥90%) to unlock')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Enroll Now' }));
    expect(onEnroll).toHaveBeenCalledTimes(1);
  });

  it('renders VideoCard in unlocked in-progress state and locked state', () => {
    const onSelect = vi.fn();
    render(
      <MemoryRouter>
        <VideoCard video={sampleVideos[0]} examId="jee-main" nodeId="jee-phy-thermo" onSelect={onSelect} />
        <VideoCard video={sampleVideos[1]} examId="jee-main" nodeId="jee-phy-thermo" onSelect={onSelect} />
      </MemoryRouter>
    );

    expect(screen.getByText('Thermodynamics First Law Lecture')).toBeInTheDocument();
    expect(screen.getByText(/Continue/)).toBeInTheDocument();
    expect(screen.getByText('Second Law & Carnot Engine')).toBeInTheDocument();
    expect(screen.getByText('Locked: Complete Previous')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Continue/ }));
    expect(onSelect).toHaveBeenCalledWith(sampleVideos[0]);
  });

  it('renders VideoPlayer and triggers Mark Complete & Unlock Next callback', () => {
    const onHeartbeat = vi.fn();
    const onComplete = vi.fn();
    render(
      <VideoPlayer
        video={sampleVideos[0]}
        onHeartbeat={onHeartbeat}
        onComplete={onComplete}
      />
    );

    expect(screen.getByLabelText(/Video player for Thermodynamics First Law Lecture/)).toBeInTheDocument();
    const completeBtn = screen.getByRole('button', { name: /Mark Complete & Unlock Next/ });
    fireEvent.click(completeBtn);
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        videoId: 'vid-1',
        durationSeconds: 3600,
      })
    );
  });

  it('renders RoadmapOverview with progress stats, module videos, and lock requirements', () => {
    const onSelectNode = vi.fn();
    const onSelectVideo = vi.fn();
    render(
      <MemoryRouter>
        <RoadmapOverview
          roadmap={sampleRoadmap}
          activeNodeId="jee-phy-thermo"
          activeVideoId="vid-1"
          onSelectNode={onSelectNode}
          onSelectVideo={onSelectVideo}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('JEE Main & Advanced Video Roadmap')).toBeInTheDocument();
    expect(screen.getByText(/0 of 1 modules complete/)).toBeInTheDocument();
    expect(screen.getByText('Thermodynamics First Law Lecture')).toBeInTheDocument();
    expect(screen.getByText('Second Law & Carnot Engine')).toBeInTheDocument();
  });
});

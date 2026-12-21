import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QualityBadges } from '../../src/components/rag/QualityBadges';
import { CitationViewer } from '../../src/components/rag/CitationViewer';
import { TopicSelector } from '../../src/components/rag/TopicSelector';
import { GenerationProgress } from '../../src/components/rag/GenerationProgress';
import { QuestionPreview } from '../../src/components/rag/QuestionPreview';
import { MockTestGenerator } from '../../src/components/rag/MockTestGenerator';
import { MockTestRunner } from '../../src/components/rag/MockTestRunner';
import { MockTestResults } from '../../src/components/rag/MockTestResults';
import { MockTestHistory } from '../../src/components/rag/MockTestHistory';
import { useRagStore } from '../../src/store/ragStore';
import { generateQuestionsStream } from '../../src/lib/ragApi';
import type { GeneratedQuestion, MockTest, TestResults } from '../../src/types/rag';

// Mock AuthContext for components that call useAuth()
vi.mock('../../src/context/AuthContext', () => ({
  getStoredToken: () => 'test-token',
  useAuth: () => ({
    user: { id: 'u1', fullName: 'Test Student', email: 'test@example.com', role: 'student' },
    token: 'test-token',
    isAuthenticated: true,
    isLoading: false,
    activeCourseId: 'ugc-net',
    primaryCourseId: 'ugc-net',
    enrollments: [
      {
        id: 'e1',
        userId: 'u1',
        courseId: 'ugc-net',
        courseName: 'UGC-NET & JRF',
        courseSlug: 'ugc-net',
        courseCategory: 'Competitive examinations',
        enrollmentType: 'primary',
        isPrimary: true,
        selectedSubjects: ['ugc-p1'],
        status: 'active',
        enrolledAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'e2',
        userId: 'u1',
        courseId: 'neet-ug',
        courseName: 'NEET UG',
        courseSlug: 'neet-ug',
        courseCategory: 'Competitive examinations',
        enrollmentType: 'secondary',
        isPrimary: false,
        selectedSubjects: [],
        status: 'active',
        enrolledAt: '2026-01-02T00:00:00Z',
      },
    ],
  }),
}));

const sampleQuestion: GeneratedQuestion = {
  id: 'q-1',
  type: 'mcq',
  question: 'Which level of teaching emphasizes independent critical reflection?',
  options: ['Memory Level', 'Understanding Level', 'Reflective Level', 'Autonomous Level'],
  correctAnswer: 'Reflective Level',
  explanation: 'Reflective level focuses on problem solving and critical thinking.',
  difficulty: 'medium',
  bloomLevel: 'analyze',
  sourceChunks: ['chunk-abc-1'],
  metadata: {
    courseId: 'ugc-net',
    subjectId: 'ugc-p1',
    topicId: 'top-ugc-ta',
    subjectName: 'Paper 1: Teaching & Research Aptitude',
  },
  hallucinationRisk: 'low',
  difficultyMatch: true,
  quality: {
    citationScore: 0.92,
    hallucinationRisk: 'low',
    difficultyMatch: true,
  },
};

const sampleTest: MockTest = {
  id: 'test-101',
  courseId: 'ugc-net',
  title: 'UGC-NET Paper 1 AI Drill',
  questions: [
    sampleQuestion,
    {
      ...sampleQuestion,
      id: 'q-2',
      question: 'In Nyaya philosophy, what does Anumana represent?',
      options: ['Perception', 'Inference', 'Comparison', 'Testimony'],
      correctAnswer: 'Inference',
      explanation: 'Anumana is inference based on Vyapti.',
      difficulty: 'easy',
      bloomLevel: 'understand',
    },
  ],
  createdAt: '2026-11-28T10:00:00Z',
  durationMinutes: 30,
  metadata: {
    totalQuestions: 2,
    difficulty: 'mixed',
    bloomLevels: ['analyze', 'understand'],
  },
};

const sampleResults: TestResults = {
  testId: 'test-101',
  courseId: 'ugc-net',
  title: 'UGC-NET Paper 1 AI Drill',
  score: 1,
  totalQuestions: 2,
  correctCount: 1,
  incorrectCount: 1,
  unansweredCount: 0,
  accuracyPercent: 50,
  timeSpent: 125,
  bySubject: { 'Paper 1: Teaching & Research Aptitude': { correct: 1, total: 2 } },
  byType: { mcq: { correct: 1, total: 2 } },
  byDifficulty: { medium: { correct: 1, total: 1 }, easy: { correct: 0, total: 1 } },
  questionResults: [
    {
      questionId: 'q-1',
      question: sampleQuestion,
      userAnswer: 'Reflective Level',
      correctAnswer: 'Reflective Level',
      isCorrect: true,
      isAttempted: true,
      timeSpentSeconds: 45,
    },
    {
      questionId: 'q-2',
      question: sampleTest.questions[1],
      userAnswer: 'Perception',
      correctAnswer: 'Inference',
      isCorrect: false,
      isAttempted: true,
      timeSpentSeconds: 80,
      flagged: true,
    },
  ],
};

function resetStore() {
  useRagStore.setState({
    isGenerating: false,
    generationProgress: 0,
    generationTotalRequested: 0,
    generationStatus: '',
    generationError: null,
    generationWarning: null,
    lastGenerationParams: null,
    generatedQuestions: [],
    currentTestId: null,
    activeTest: null,
    isLoadingTest: false,
    testError: null,
    currentQuestionIndex: 0,
    userAnswers: {},
    flaggedQuestions: {},
    questionTimeSpent: {},
    timeRemaining: 1800,
    initialDurationSeconds: 1800,
    isSubmittingTest: false,
    lastResults: null,
    testHistory: [],
    isLoadingHistory: false,
    _abortController: null,
  });
}

describe('RAG Frontend Phase 4 Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    resetStore();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('1. QualityBadges renders difficulty, bloom level, hallucination risk, and grounding', () => {
    render(
      <QualityBadges
        difficulty="hard"
        bloomLevel="evaluate"
        hallucinationRisk="low"
        difficultyMatch={true}
        citationScore={0.88}
      />
    );

    expect(screen.getByText('hard')).toBeInTheDocument();
    expect(screen.getByText('Evaluate')).toBeInTheDocument();
    expect(screen.getByText('Low Risk')).toBeInTheDocument();
    expect(screen.getByText('Calibrated')).toBeInTheDocument();
    expect(screen.getByText('Grounding 88%')).toBeInTheDocument();
  });

  it('2. CitationViewer expands on click and fetches chunk details', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          chunks: [
            {
              id: 'chunk-abc-1',
              content: 'Hunt proposed the Reflective Level of Teaching for critical inquiry.',
              source: 'study_material',
              courseId: 'ugc-net',
              chapter: 'Unit 1: Teaching Aptitude',
              difficulty: 'medium',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(<CitationViewer sourceChunks={['chunk-abc-1']} />);
    const toggleBtn = screen.getByRole('button', { name: /Source Citations \(1 chunk\)/i });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');

    await waitFor(() => {
      expect(
        screen.getByText(/Hunt proposed the Reflective Level of Teaching/i)
      ).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('3. TopicSelector filters subjects/topics and emits multi-select changes', () => {
    const onChangeSubjects = vi.fn();
    const onChangeTopics = vi.fn();

    render(
      <TopicSelector
        courseId="ugc-net"
        selectedSubjectIds={[]}
        selectedTopicIds={[]}
        onChangeSubjects={onChangeSubjects}
        onChangeTopics={onChangeTopics}
        initialSubjects={[
          {
            id: 'ugc-p1',
            name: 'Paper 1: Teaching & Research Aptitude',
            documentCount: 12,
            topics: [
              { id: 'top-ugc-ta', name: 'Teaching Aptitude', documentCount: 7 },
              { id: 'top-ugc-ra', name: 'Research Aptitude', documentCount: 5 },
            ],
          },
        ]}
      />
    );

    expect(screen.getByText('12 docs')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText('Search subjects or topics...');
    fireEvent.change(searchInput, { target: { value: 'Research' } });

    expect(screen.getByText('Research Aptitude')).toBeInTheDocument();
    expect(screen.queryByText('Teaching Aptitude')).not.toBeInTheDocument();

    const topicCheckbox = screen.getByLabelText(/^Research Aptitude/i);
    fireEvent.click(topicCheckbox);
    expect(onChangeTopics).toHaveBeenCalledWith(['top-ugc-ra']);
  });

  it('4. GenerationProgress shows streaming progress, cancel, and error retry', () => {
    const onCancel = vi.fn();
    const onRetry = vi.fn();

    const { rerender } = render(
      <GenerationProgress
        isGenerating={true}
        progress={40}
        generatedCount={2}
        totalRequested={5}
        statusMessage="Generated 2 of 5 questions..."
        error={null}
        onCancel={onCancel}
        onRetry={onRetry}
      />
    );

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByText('2 / 5 Qs')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    rerender(
      <GenerationProgress
        isGenerating={false}
        progress={40}
        generatedCount={2}
        totalRequested={5}
        statusMessage="Error"
        error="Ollama connection refused"
        onCancel={onCancel}
        onRetry={onRetry}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('5. QuestionPreview supports inline editing via QuestionEditor and deletion', () => {
    const onUpdate = vi.fn();
    const onDelete = vi.fn();

    render(
      <QuestionPreview
        question={sampleQuestion}
        index={0}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />
    );

    expect(screen.getByText(sampleQuestion.question)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Edit question 1/i }));

    const promptTextarea = screen.getByDisplayValue(sampleQuestion.question);
    fireEvent.change(promptTextarea, { target: { value: 'Updated question prompt?' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    expect(onUpdate).toHaveBeenCalledWith(
      'q-1',
      expect.objectContaining({ question: 'Updated question prompt?' })
    );

    fireEvent.click(screen.getByRole('button', { name: /Delete question 1/i }));
    expect(onDelete).toHaveBeenCalledWith('q-1');
  });

  it('6. generateQuestionsStream parses SSE events incrementally', async () => {
    const ssePayload = [
      `event: start\ndata: ${JSON.stringify({ testId: 'sse-1', totalRequested: 1 })}\n\n`,
      `event: question\ndata: ${JSON.stringify({ testId: 'sse-1', question: sampleQuestion })}\n\n`,
      `event: progress\ndata: ${JSON.stringify({ testId: 'sse-1', generated: 1, total: 1, percent: 100 })}\n\n`,
      `event: complete\ndata: ${JSON.stringify({ testId: 'sse-1', questions: [sampleQuestion] })}\n\n`,
    ].join('');

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(ssePayload));
        controller.close();
      },
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
      })
    );

    const events = [];
    for await (const evt of generateQuestionsStream({
      courseId: 'ugc-net',
      questionTypes: ['mcq'],
      count: 1,
      difficulty: 'medium',
    })) {
      events.push(evt);
    }

    expect(events.map((e) => e.type)).toEqual(['start', 'question', 'progress', 'complete']);
    expect(events[1].question?.id).toBe('q-1');
  });

  it('7. MockTestGenerator configures parameters and streams generated questions', async () => {
    const ssePayload = [
      `event: start\ndata: ${JSON.stringify({ testId: 'gen-1', totalRequested: 10 })}\n\n`,
      `event: question\ndata: ${JSON.stringify({ testId: 'gen-1', question: sampleQuestion })}\n\n`,
      `event: complete\ndata: ${JSON.stringify({ testId: 'gen-1', questions: [sampleQuestion] })}\n\n`,
    ].join('');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/rag/search')) {
        return new Response(
          JSON.stringify({
            success: true,
            courseId: 'ugc-net',
            query: '',
            total: 0,
            results: [],
            facets: { subjects: [], totalDocuments: 0 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/rag/generate-questions')) {
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode(ssePayload));
            controller.close();
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        });
      }
      return new Response('{}', { status: 200 });
    });

    render(
      <MemoryRouter>
        <MockTestGenerator />
      </MemoryRouter>
    );

    expect(screen.getByLabelText(/Enrolled Course/i)).toHaveValue('ugc-net');
    fireEvent.click(screen.getByRole('button', { name: /Generate Mock Questions/i }));

    await waitFor(() => {
      expect(screen.getByText(/Proctored CBT Test Ready/i)).toBeInTheDocument();
    });
    // Prompt and answer key must stay hidden until test submission.
    expect(screen.queryByText(sampleQuestion.question)).not.toBeInTheDocument();
    expect(screen.queryByText(sampleQuestion.correctAnswer)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start Proctored Test/i })).toBeInTheDocument();
  });

  it('8. MockTestRunner navigates questions, auto-saves answers, flags, and submits', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/rag/tests/test-101/submit')) {
        return new Response(JSON.stringify({ success: true, results: sampleResults }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/rag/tests/test-101')) {
        return new Response(JSON.stringify({ success: true, test: sampleTest }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('{}', { status: 404 });
    });

    render(
      <MemoryRouter>
        <MockTestRunner testId="test-101" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(sampleQuestion.question)).toBeInTheDocument();
    });

    // Answer Q1
    fireEvent.click(screen.getByRole('radio', { name: /Reflective Level/i }));
    expect(useRagStore.getState().userAnswers['q-1']).toBe('Reflective Level');

    // Auto-save persisted in localStorage
    const saved = localStorage.getItem('technoedu_rag_draft_test-101');
    expect(saved).toContain('Reflective Level');

    // Flag and move to Q2
    fireEvent.click(screen.getByRole('button', { name: /Flag for Review/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));

    expect(screen.getByText(/Anumana represent/i)).toBeInTheDocument();

    // Open Submit Confirmation Modal and confirm
    fireEvent.click(screen.getByRole('button', { name: /Submit Test/i }));
    await waitFor(() => {
      expect(screen.getByText(/Submit Mock Test\?/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Confirm Submit/i }));
    await waitFor(() => {
      expect(useRagStore.getState().lastResults?.score).toBe(1);
    });
  });

  it('9. MockTestResults displays score breakdown and filters question review', () => {
    render(
      <MemoryRouter>
        <MockTestResults results={sampleResults} />
      </MemoryRouter>
    );

    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText(/Retry Wrong Questions \(1\)/i)).toBeInTheDocument();

    // Filter to Incorrect only
    fireEvent.click(screen.getByRole('button', { name: /Incorrect \(1\)/i }));
    expect(screen.getByText(/Anumana represent/i)).toBeInTheDocument();
    expect(screen.queryByText(sampleQuestion.question)).not.toBeInTheDocument();
  });

  it('10. MockTestHistory loads tests, displays stats, and filters by search', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          tests: [
            {
              id: 't1',
              courseId: 'ugc-net',
              courseName: 'UGC-NET & JRF',
              title: 'Teaching Aptitude Full Test',
              totalQuestions: 10,
              difficulty: 'medium',
              bloomLevels: ['understand'],
              durationMinutes: 20,
              createdAt: new Date().toISOString(),
              attemptCount: 1,
              latestScore: 8,
              latestAccuracy: 80,
              lastAttemptedAt: new Date().toISOString(),
              status: 'completed',
            },
            {
              id: 't2',
              courseId: 'ugc-net',
              courseName: 'UGC-NET & JRF',
              title: 'Indian Logic Practice Set',
              totalQuestions: 5,
              difficulty: 'hard',
              bloomLevels: ['analyze'],
              durationMinutes: 15,
              createdAt: new Date().toISOString(),
              attemptCount: 0,
              latestScore: null,
              latestAccuracy: null,
              lastAttemptedAt: null,
              status: 'not_started',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(
      <MemoryRouter>
        <MockTestHistory />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Teaching Aptitude Full Test')).toBeInTheDocument();
    });
    expect(screen.getByText('80%')).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Search mock test history');
    fireEvent.change(searchInput, { target: { value: 'Indian Logic' } });

    expect(screen.getByText('Indian Logic Practice Set')).toBeInTheDocument();
    expect(screen.queryByText('Teaching Aptitude Full Test')).not.toBeInTheDocument();
  });

  it('11. MockTestRunner enforces 3-strike proctoring and auto-submits on the 3rd violation', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(10000);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/rag/tests/test-101/submit')) {
        return new Response(JSON.stringify({ success: true, results: sampleResults }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/rag/tests/test-101')) {
        return new Response(JSON.stringify({ success: true, test: sampleTest }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('{}', { status: 404 });
    });

    render(
      <MemoryRouter>
        <MockTestRunner testId="test-101" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(sampleQuestion.question)).toBeInTheDocument();
    });

    // Strike 1: copy attempt
    vi.spyOn(Date, 'now').mockReturnValue(20000);
    fireEvent.copy(document);
    await waitFor(() => {
      expect(screen.getByText(/Proctoring Warning \(1 of 3\)/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Resume/i }));

    // Strike 2: context menu (right-click)
    vi.spyOn(Date, 'now').mockReturnValue(30000);
    fireEvent.contextMenu(document);
    await waitFor(() => {
      expect(screen.getByText(/Final Warning \(2 of 3\)/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Resume/i }));

    // Strike 3: window blur -> auto-submit immediately
    vi.spyOn(Date, 'now').mockReturnValue(40000);
    fireEvent.blur(window);
    await waitFor(() => {
      expect(useRagStore.getState().lastResults?.testId).toBe('test-101');
    });

    const report = JSON.parse(sessionStorage.getItem('technoedu_proctor_report_test-101') || '{}');
    expect(report.violations).toBe(3);
    expect(report.autoSubmitted).toBe(true);
  });
});

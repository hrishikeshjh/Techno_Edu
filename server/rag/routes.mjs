import crypto from 'node:crypto';
import path from 'node:path';
import { getAllCacheStats } from './cache.mjs';
import { getRagConfig } from './config.mjs';
import { checkOllamaHealth } from './embeddings.mjs';
import {
  generateQuestionsAdvanced,
  generateQuestionsBatch,
  generateQuestionVariations,
  refineQuestion,
  validateQuestionPayload,
} from './generator-advanced.mjs';
import { ingestDocuments, ingestPdfFile } from './ingest.mjs';
import { getRagMetricsSummary, recordRagFeedback, recordRagMetric } from './monitor.mjs';
import { retrieveContext } from './retriever.mjs';
import { streamBatchGenerationHttp, streamQuestionGenerationHttp } from './streaming.mjs';
import {
  BatchGenerateRequestSchema,
  FeedbackRequestSchema,
  IngestRequestSchema,
} from './types.mjs';
import { getVectorStore } from './vectorstore.mjs';

function resolveCourseAccess(user, requestedCourseId, res, sendJson) {
  const activeCourseId =
    user?.learningProfile?.active_course_id || user?.learningProfile?.primary_course_id || null;
  const enrolledIds = (user?.enrollments || []).map((e) => e.course_id);

  if (user?.role === 'admin') {
    return requestedCourseId || activeCourseId || null;
  }

  if (requestedCourseId) {
    if (enrolledIds.length > 0 && !enrolledIds.includes(requestedCourseId)) {
      sendJson(res, 403, {
        error: 'Unauthorized access. You are not enrolled in this examination course.',
        permittedCourses: enrolledIds,
      });
      return false;
    }
    return requestedCourseId;
  }

  if (activeCourseId) {
    return activeCourseId;
  }

  if (enrolledIds.length > 0) {
    return enrolledIds[0];
  }

  sendJson(res, 400, { error: 'courseId is required when no active course is set.' });
  return false;
}

function parseOptionalBool(val) {
  if (val === null || val === undefined || val === '') return undefined;
  if (val === 'true' || val === '1') return true;
  if (val === 'false' || val === '0') return false;
  return undefined;
}

function wantsSse(req, body) {
  if (body?.stream === true) return true;
  const accept = String(req?.headers?.accept || '').toLowerCase();
  return accept.includes('text/event-stream');
}

function handleValidationOrThrow(err, res, sendJson, fallbackMessage) {
  if (err?.name === 'ZodError') {
    sendJson(res, 400, { error: fallbackMessage, details: err.flatten() });
    return true;
  }
  return false;
}

function getCourseTopicFacets(db, courseId) {
  const subjects = courseId
    ? db
        .prepare('SELECT id, name, slug, description, display_order FROM course_subjects WHERE course_id = ? ORDER BY display_order ASC')
        .all(courseId)
    : [];
  const topics = courseId
    ? db
        .prepare('SELECT id, subject_id, name, slug, description, display_order FROM course_topics WHERE course_id = ? ORDER BY display_order ASC')
        .all(courseId)
    : [];

  const chunkCountRows = courseId
    ? db
        .prepare('SELECT subject_id, topic_id, COUNT(*) as cnt FROM rag_chunks WHERE course_id = ? GROUP BY subject_id, topic_id')
        .all(courseId)
    : db
        .prepare('SELECT subject_id, topic_id, COUNT(*) as cnt FROM rag_chunks GROUP BY subject_id, topic_id')
        .all();

  const subjectCounts = new Map();
  const topicCounts = new Map();
  let totalDocuments = 0;

  for (const row of chunkCountRows) {
    const cnt = Number(row.cnt || 0);
    totalDocuments += cnt;
    if (row.subject_id) {
      subjectCounts.set(row.subject_id, (subjectCounts.get(row.subject_id) || 0) + cnt);
    }
    if (row.topic_id) {
      topicCounts.set(row.topic_id, (topicCounts.get(row.topic_id) || 0) + cnt);
    }
  }

  const subjectTree = subjects.map((s) => {
    const subTopics = topics
      .filter((t) => t.subject_id === s.id)
      .map((t) => ({
        id: t.id,
        name: t.name,
        slug: t.slug,
        description: t.description,
        documentCount: topicCounts.get(t.id) || 0,
      }));
    const topicSum = subTopics.reduce((acc, t) => acc + t.documentCount, 0);
    return {
      id: s.id,
      name: s.name,
      slug: s.slug,
      description: s.description,
      documentCount: Math.max(subjectCounts.get(s.id) || 0, topicSum),
      topics: subTopics,
    };
  });

  // Include any ingested chunk subjects not in course_subjects
  const knownSubjectIds = new Set(subjects.map((s) => s.id));
  for (const [subId, cnt] of subjectCounts.entries()) {
    if (!knownSubjectIds.has(subId)) {
      subjectTree.push({
        id: subId,
        name: subId,
        slug: subId,
        description: '',
        documentCount: cnt,
        topics: [],
      });
    }
  }

  return { subjects: subjectTree, totalDocuments };
}

function normalizeAnswerText(val) {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function isAnswerCorrect(question, userAnswer) {
  if (userAnswer === undefined || userAnswer === null) return false;
  if (Array.isArray(userAnswer) && userAnswer.length === 0) return false;
  if (typeof userAnswer === 'string' && !userAnswer.trim()) return false;

  const expected = question?.correctAnswer;
  if (Array.isArray(expected)) {
    const userArr = Array.isArray(userAnswer)
      ? userAnswer.map(normalizeAnswerText)
      : [normalizeAnswerText(userAnswer)];
    const expArr = expected.map(normalizeAnswerText);
    if (userArr.length !== expArr.length) return false;
    const sortedUser = [...userArr].sort();
    const sortedExp = [...expArr].sort();
    return sortedUser.every((v, idx) => v === sortedExp[idx]);
  }

  const normUser = normalizeAnswerText(Array.isArray(userAnswer) ? userAnswer.join(', ') : userAnswer);
  const normExp = normalizeAnswerText(expected);
  if (!normExp) return false;
  if (normUser === normExp) return true;

  // Match option prefix like "A" / "A)" / "A." when options start with "A) ..." or "A. ..."
  if (Array.isArray(question?.options) && question.options.length > 0) {
    const matchOpt = (text) => {
      const idx = question.options.findIndex((opt) => normalizeAnswerText(opt) === text);
      if (idx !== -1) return idx;
      const letterMatch = text.match(/^([a-d])(?:[).:\s]|$)/i);
      if (letterMatch) {
        return letterMatch[1].toLowerCase().charCodeAt(0) - 97;
      }
      return -1;
    };
    const uIdx = matchOpt(normUser);
    const eIdx = matchOpt(normExp);
    if (uIdx !== -1 && eIdx !== -1 && uIdx === eIdx) return true;
  }

  // Numerical tolerance
  if (question?.type === 'numerical') {
    const uNum = Number.parseFloat(normUser);
    const eNum = Number.parseFloat(normExp);
    if (Number.isFinite(uNum) && Number.isFinite(eNum)) {
      return Math.abs(uNum - eNum) <= Math.max(0.01, Math.abs(eNum) * 0.01);
    }
  }

  // Short/long keyword overlap fallback
  if (question?.type === 'short' || question?.type === 'long') {
    const expWords = normExp.split(' ').filter((w) => w.length > 3);
    if (expWords.length > 0) {
      const hits = expWords.filter((w) => normUser.includes(w)).length;
      return hits / expWords.length >= 0.5;
    }
  }

  return false;
}

/**
 * Handles /api/rag/* endpoints within the existing apiMiddleware request lifecycle.
 * Returns true if the request was handled, false otherwise.
 */
export async function handleRagRoutes({
  req,
  res,
  pathname,
  urlObj,
  db,
  sendJson,
  parseJsonBody,
  requireAuth,
  vectorStore = getVectorStore(),
}) {
  if (!pathname.startsWith('/api/rag')) {
    return false;
  }

  // GET /api/rag/status
  if (pathname === '/api/rag/status' && req.method === 'GET') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const [ollama, stats] = await Promise.all([checkOllamaHealth(), vectorStore.getStats()]);
    const recentLogs = db
      .prepare('SELECT * FROM rag_ingestion_log ORDER BY id DESC LIMIT 10')
      .all();

    sendJson(res, 200, {
      success: true,
      config: getRagConfig(),
      ollama,
      vectorStore: stats,
      cache: getAllCacheStats(),
      recentIngestions: recentLogs,
    });
    return true;
  }

  // GET /api/rag/metrics
  if (pathname === '/api/rag/metrics' && req.method === 'GET') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const sinceParam = Number.parseInt(urlObj.searchParams.get('sinceHours') || '24', 10);
    const sinceHours = Number.isFinite(sinceParam) && sinceParam > 0 ? Math.min(720, sinceParam) : 24;
    const summary = getRagMetricsSummary({ db, sinceHours });

    sendJson(res, 200, {
      success: true,
      metrics: summary,
    });
    return true;
  }

  // GET /api/rag/search
  if (pathname === '/api/rag/search' && req.method === 'GET') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const q = (urlObj.searchParams.get('q') || '').trim();
    const includeFacets =
      parseOptionalBool(urlObj.searchParams.get('facets')) === true ||
      parseOptionalBool(urlObj.searchParams.get('includeFacets')) === true;

    const requestedCourseId = urlObj.searchParams.get('courseId');
    const courseId = resolveCourseAccess(user, requestedCourseId, res, sendJson);
    if (courseId === false) return true;

    if (!q && !includeFacets) {
      sendJson(res, 400, { error: 'Query parameter "q" is required.' });
      return true;
    }

    const facets = includeFacets ? getCourseTopicFacets(db, courseId) : undefined;
    if (!q && includeFacets) {
      sendJson(res, 200, {
        success: true,
        courseId,
        query: '',
        total: 0,
        results: [],
        facets,
      });
      return true;
    }

    const subjectId = urlObj.searchParams.get('subjectId');
    const topicId = urlObj.searchParams.get('topicId');
    const difficulty = urlObj.searchParams.get('difficulty') || undefined;
    const topKParam = Number.parseInt(urlObj.searchParams.get('topK') || '', 10);
    const hybridParam = Number.parseFloat(urlObj.searchParams.get('hybridWeight') || '');
    const expandQuery = parseOptionalBool(urlObj.searchParams.get('expandQuery'));
    const rerank = parseOptionalBool(urlObj.searchParams.get('rerank'));
    const compress = parseOptionalBool(urlObj.searchParams.get('compress'));

    const startedAt = Date.now();
    try {
      const result = await retrieveContext({
        query: q,
        courseId: courseId || undefined,
        subjectIds: subjectId ? [subjectId] : undefined,
        topicIds: topicId ? [topicId] : undefined,
        difficulty,
        topK: Number.isFinite(topKParam) && topKParam > 0 ? Math.min(25, topKParam) : undefined,
        hybridWeight: Number.isFinite(hybridParam) ? hybridParam : undefined,
        expandQuery,
        rerank,
        compress,
        vectorStore,
        db,
      });

      recordRagMetric(
        {
          endpoint: '/api/rag/search',
          latencyMs: Date.now() - startedAt,
          cacheHit: result.stats?.cacheHit,
          filters: { courseId, subjectId, topicId, difficulty },
          metadata: {
            chunksRetrieved: result.chunks.length,
            hybridEnabled: result.stats?.hybridEnabled,
            reranked: result.stats?.reranked,
            compressed: result.stats?.compressed,
          },
        },
        db
      );

      sendJson(res, 200, {
        success: true,
        courseId,
        query: q,
        total: result.chunks.length,
        stats: result.stats,
        results: result.chunks,
        ...(facets ? { facets } : {}),
      });
    } catch (err) {
      recordRagMetric(
        {
          endpoint: '/api/rag/search',
          latencyMs: Date.now() - startedAt,
          error: err?.message || 'Search failed',
          errorType: err?.name || 'SearchError',
          filters: { courseId, subjectId, topicId, difficulty },
        },
        db
      );
      throw err;
    }
    return true;
  }

  // GET /api/rag/chunks?ids=id1,id2,...
  if (pathname === '/api/rag/chunks' && req.method === 'GET') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const rawIds = (urlObj.searchParams.get('ids') || '').trim();
    const ids = rawIds
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 25);

    if (ids.length === 0) {
      sendJson(res, 200, { success: true, chunks: [] });
      return true;
    }

    const placeholders = ids.map(() => '?').join(', ');
    const rows = db
      .prepare(
        `SELECT id, content, source, course_id as courseId, subject_id as subjectId, topic_id as topicId, chapter, difficulty, tags, url, created_at as createdAt
         FROM rag_chunks
         WHERE id IN (${placeholders})`
      )
      .all(...ids);

    const enrolledIds = (user?.enrollments || []).map((e) => e.course_id);
    const filtered = rows
      .filter((row) => user?.role === 'admin' || enrolledIds.length === 0 || enrolledIds.includes(row.courseId))
      .map((row) => {
        let parsedTags = [];
        try {
          parsedTags = JSON.parse(row.tags || '[]');
        } catch {
          parsedTags = [];
        }
        return { ...row, tags: parsedTags };
      });

    sendJson(res, 200, { success: true, chunks: filtered });
    return true;
  }

  // POST /api/rag/ingest (Admin only)
  if (pathname === '/api/rag/ingest' && req.method === 'POST') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    if (user.role !== 'admin') {
      sendJson(res, 403, { error: 'Admin privileges required for RAG ingestion.' });
      return true;
    }

    const body = await parseJsonBody(req);
    const parsed = IngestRequestSchema.safeParse(body);
    if (!parsed.success) {
      sendJson(res, 400, {
        error: 'Invalid ingestion payload.',
        details: parsed.error.flatten(),
      });
      return true;
    }

    const payload = parsed.data;

    if (payload.pdfPath) {
      if (!payload.courseId) {
        sendJson(res, 400, { error: 'courseId is required when ingesting a PDF file.' });
        return true;
      }
      const resolvedPdf = path.resolve(process.cwd(), payload.pdfPath);
      const workspaceRoot = path.resolve(process.cwd());
      if (!resolvedPdf.startsWith(workspaceRoot + path.sep) && resolvedPdf !== workspaceRoot) {
        sendJson(res, 400, { error: 'pdfPath must stay within the workspace directory.' });
        return true;
      }

      const result = await ingestPdfFile(resolvedPdf, {
        courseId: payload.courseId,
        subjectId: payload.subjectId ?? null,
        topicId: payload.topicId ?? null,
        chapter: payload.chapter ?? null,
        difficulty: payload.difficulty ?? null,
        tags: payload.tags ?? [],
        url: payload.url ?? null,
        vectorStore,
        db,
      });

      sendJson(res, 200, { success: true, ...result });
      return true;
    }

    if (!payload.documents || payload.documents.length === 0) {
      sendJson(res, 400, { error: 'Either "documents" array or "pdfPath" is required.' });
      return true;
    }

    const result = await ingestDocuments(payload.documents, {
      source: payload.source,
      resetCourse: payload.resetCourse,
      vectorStore,
      db,
    });

    sendJson(res, 200, { success: true, ...result });
    return true;
  }

  // POST /api/rag/generate-questions/batch
  if (pathname === '/api/rag/generate-questions/batch' && req.method === 'POST') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const body = await parseJsonBody(req);
    const parsed = BatchGenerateRequestSchema.safeParse(body);
    if (!parsed.success) {
      sendJson(res, 400, {
        error: 'Invalid batch generation parameters.',
        details: parsed.error.flatten(),
      });
      return true;
    }

    const normalizedRequests = [];
    for (const item of parsed.data.requests) {
      const resolvedCourse = resolveCourseAccess(user, item.courseId, res, sendJson);
      if (resolvedCourse === false) return true;
      normalizedRequests.push({ ...item, courseId: resolvedCourse });
    }

    const batchPayload = { ...parsed.data, requests: normalizedRequests };
    const startedAt = Date.now();

    if (wantsSse(req, body)) {
      const summary = await streamBatchGenerationHttp({
        batchParams: batchPayload,
        req,
        res,
        db,
        vectorStore,
      });
      recordRagMetric(
        {
          endpoint: '/api/rag/generate-questions/batch',
          latencyMs: Date.now() - startedAt,
          metadata: { total: normalizedRequests.length, stream: true, succeeded: summary?.succeeded },
        },
        db
      );
      return true;
    }

    try {
      const summary = await generateQuestionsBatch(batchPayload, { db, vectorStore });
      recordRagMetric(
        {
          endpoint: '/api/rag/generate-questions/batch',
          latencyMs: Date.now() - startedAt,
          metadata: { total: summary.total, succeeded: summary.succeeded, failed: summary.failed },
        },
        db
      );
      sendJson(res, 200, { success: true, ...summary });
    } catch (err) {
      recordRagMetric(
        {
          endpoint: '/api/rag/generate-questions/batch',
          latencyMs: Date.now() - startedAt,
          error: err?.message || 'Batch generation failed',
          errorType: err?.name || 'BatchError',
        },
        db
      );
      if (!handleValidationOrThrow(err, res, sendJson, 'Invalid batch generation parameters.')) {
        throw err;
      }
    }
    return true;
  }

  // POST /api/rag/generate-questions
  if (pathname === '/api/rag/generate-questions' && req.method === 'POST') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const body = await parseJsonBody(req);
    const requestedCourseId = body?.courseId;
    const courseId = resolveCourseAccess(user, requestedCourseId, res, sendJson);
    if (courseId === false) return true;

    const startedAt = Date.now();
    if (wantsSse(req, body)) {
      try {
        const finalMeta = await streamQuestionGenerationHttp({
          params: { ...body, courseId },
          req,
          res,
          db,
          vectorStore,
        });
        recordRagMetric(
          {
            endpoint: '/api/rag/generate-questions',
            latencyMs: Date.now() - startedAt,
            tokensInput: finalMeta?.metadata?.tokensInput || 0,
            tokensOutput: finalMeta?.metadata?.tokensOutput || 0,
            cacheHit: finalMeta?.metadata?.retrievalStats?.cacheHit || false,
            filters: { courseId, questionTypes: body?.questionTypes, difficulty: body?.difficulty },
            metadata: { stream: true, count: finalMeta?.questions?.length || 0 },
          },
          db
        );
      } catch (err) {
        if (!handleValidationOrThrow(err, res, sendJson, 'Invalid question generation parameters.')) {
          throw err;
        }
      }
      return true;
    }

    try {
      const result = await generateQuestionsAdvanced({ ...body, courseId }, { db, vectorStore });
      recordRagMetric(
        {
          endpoint: '/api/rag/generate-questions',
          latencyMs: Date.now() - startedAt,
          tokensInput: result.metadata?.tokensInput || 0,
          tokensOutput: result.metadata?.tokensOutput || 0,
          cacheHit: result.metadata?.retrievalStats?.cacheHit || false,
          filters: { courseId, questionTypes: body?.questionTypes, difficulty: body?.difficulty },
          metadata: {
            count: result.questions.length,
            selfConsistencyVariants: result.metadata?.selfConsistencyVariants,
          },
        },
        db
      );
      sendJson(res, 200, { success: true, ...result });
    } catch (err) {
      recordRagMetric(
        {
          endpoint: '/api/rag/generate-questions',
          latencyMs: Date.now() - startedAt,
          error: err?.message || 'Generation failed',
          errorType: err?.name || 'GenerationError',
          filters: { courseId },
        },
        db
      );
      if (!handleValidationOrThrow(err, res, sendJson, 'Invalid question generation parameters.')) {
        throw err;
      }
    }
    return true;
  }

  // POST /api/rag/refine-question
  if (pathname === '/api/rag/refine-question' && req.method === 'POST') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const body = await parseJsonBody(req);
    const courseId = resolveCourseAccess(user, body?.courseId, res, sendJson);
    if (courseId === false) return true;

    const startedAt = Date.now();
    try {
      const result = await refineQuestion({ ...body, courseId }, { db, vectorStore });
      recordRagMetric(
        {
          endpoint: '/api/rag/refine-question',
          latencyMs: Date.now() - startedAt,
          filters: { courseId },
        },
        db
      );
      sendJson(res, 200, { success: true, ...result });
    } catch (err) {
      recordRagMetric(
        {
          endpoint: '/api/rag/refine-question',
          latencyMs: Date.now() - startedAt,
          error: err?.message || 'Refine failed',
          errorType: err?.name || 'RefineError',
        },
        db
      );
      if (!handleValidationOrThrow(err, res, sendJson, 'Invalid refine-question payload.')) {
        throw err;
      }
    }
    return true;
  }

  // POST /api/rag/variations
  if (pathname === '/api/rag/variations' && req.method === 'POST') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const body = await parseJsonBody(req);
    const courseId = resolveCourseAccess(user, body?.courseId, res, sendJson);
    if (courseId === false) return true;

    const startedAt = Date.now();
    try {
      const result = await generateQuestionVariations({ ...body, courseId }, { db, vectorStore });
      recordRagMetric(
        {
          endpoint: '/api/rag/variations',
          latencyMs: Date.now() - startedAt,
          filters: { courseId, count: body?.count },
        },
        db
      );
      sendJson(res, 200, { success: true, ...result });
    } catch (err) {
      recordRagMetric(
        {
          endpoint: '/api/rag/variations',
          latencyMs: Date.now() - startedAt,
          error: err?.message || 'Variations failed',
          errorType: err?.name || 'VariationsError',
        },
        db
      );
      if (!handleValidationOrThrow(err, res, sendJson, 'Invalid variations payload.')) {
        throw err;
      }
    }
    return true;
  }

  // POST /api/rag/validate-question
  if (pathname === '/api/rag/validate-question' && req.method === 'POST') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const body = await parseJsonBody(req);
    let courseId = body?.courseId;
    if (courseId) {
      courseId = resolveCourseAccess(user, courseId, res, sendJson);
      if (courseId === false) return true;
    }

    const startedAt = Date.now();
    try {
      const report = await validateQuestionPayload({ ...body, courseId }, { db, vectorStore });
      recordRagMetric(
        {
          endpoint: '/api/rag/validate-question',
          latencyMs: Date.now() - startedAt,
          filters: { courseId },
          metadata: { valid: report.valid, overallScore: report.overallScore },
        },
        db
      );
      sendJson(res, 200, { success: true, validation: report });
    } catch (err) {
      recordRagMetric(
        {
          endpoint: '/api/rag/validate-question',
          latencyMs: Date.now() - startedAt,
          error: err?.message || 'Validation failed',
          errorType: err?.name || 'ValidationError',
        },
        db
      );
      if (!handleValidationOrThrow(err, res, sendJson, 'Invalid validate-question payload.')) {
        throw err;
      }
    }
    return true;
  }

  // POST /api/rag/feedback
  if (pathname === '/api/rag/feedback' && req.method === 'POST') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const body = await parseJsonBody(req);
    const parsed = FeedbackRequestSchema.safeParse(body);
    if (!parsed.success) {
      sendJson(res, 400, { error: 'Invalid feedback payload.', details: parsed.error.flatten() });
      return true;
    }

    const feedbackId = recordRagFeedback(
      {
        ...parsed.data,
        userId: user.id,
      },
      db
    );

    sendJson(res, 200, {
      success: true,
      id: feedbackId,
      message: 'Feedback recorded.',
      feedback: {
        ...parsed.data,
        userId: user.id,
        receivedAt: new Date().toISOString(),
      },
    });
    return true;
  }

  // GET /api/rag/tests (List user's generated mock tests)
  if (pathname === '/api/rag/tests' && req.method === 'GET') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const courseIdFilter = urlObj.searchParams.get('courseId');
    let query = `
      SELECT t.id, t.course_id, t.title, t.metadata_json, t.duration_minutes, t.created_at,
             c.name as course_name
      FROM rag_mock_tests t
      LEFT JOIN courses c ON t.course_id = c.id
      WHERE t.user_id = ?
    `;
    const params = [user.id];
    if (courseIdFilter) {
      query += ' AND t.course_id = ?';
      params.push(courseIdFilter);
    }
    query += ' ORDER BY t.created_at DESC';

    const rows = db.prepare(query).all(...params);
    const resultStmt = db.prepare(
      'SELECT score, total_questions, correct_count, submitted_at FROM rag_mock_results WHERE test_id = ? AND user_id = ? ORDER BY submitted_at DESC'
    );

    const tests = rows.map((row) => {
      let meta = {};
      try {
        meta = JSON.parse(row.metadata_json || '{}');
      } catch {
        meta = {};
      }
      const attempts = resultStmt.all(row.id, user.id);
      const latest = attempts[0] || null;
      const latestAccuracy =
        latest && latest.total_questions > 0
          ? Number(((latest.correct_count / latest.total_questions) * 100).toFixed(1))
          : null;

      return {
        id: row.id,
        courseId: row.course_id,
        courseName: row.course_name || row.course_id,
        title: row.title,
        totalQuestions: Number(meta.totalQuestions || 0),
        difficulty: meta.difficulty || 'mixed',
        bloomLevels: Array.isArray(meta.bloomLevels) ? meta.bloomLevels : [],
        durationMinutes: Number(row.duration_minutes || 90),
        createdAt: row.created_at,
        attemptCount: attempts.length,
        latestScore: latest ? latest.score : null,
        latestAccuracy,
        lastAttemptedAt: latest ? latest.submitted_at : null,
        status: attempts.length > 0 ? 'completed' : 'not_started',
      };
    });

    sendJson(res, 200, { success: true, tests });
    return true;
  }

  // POST /api/rag/tests (Save/create generated mock test)
  if (pathname === '/api/rag/tests' && req.method === 'POST') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const body = await parseJsonBody(req);
    const courseId = resolveCourseAccess(user, body?.courseId, res, sendJson);
    if (courseId === false) return true;

    const questions = Array.isArray(body?.questions) ? body.questions : [];
    if (questions.length === 0) {
      sendJson(res, 400, { error: 'At least one question is required to create a mock test.' });
      return true;
    }

    const id = body?.id && typeof body.id === 'string' ? body.id : `test_${crypto.randomUUID()}`;
    const courseRow = db.prepare('SELECT name FROM courses WHERE id = ?').get(courseId);
    const title =
      (body?.title && String(body.title).trim()) ||
      `${courseRow?.name || courseId.toUpperCase()} AI Mock Test (${questions.length} Qs)`;

    const bloomLevels = Array.from(new Set(questions.map((q) => q.bloomLevel).filter(Boolean)));
    const difficultySet = new Set(questions.map((q) => q.difficulty).filter(Boolean));
    const difficulty =
      body?.metadata?.difficulty ||
      (difficultySet.size === 1 ? Array.from(difficultySet)[0] : 'mixed');

    const metadata = {
      ...(body?.metadata || {}),
      totalQuestions: questions.length,
      difficulty,
      bloomLevels,
    };
    const durationMinutes = Number.isFinite(Number(body?.durationMinutes))
      ? Math.max(5, Math.min(240, Number(body.durationMinutes)))
      : Math.max(15, Math.min(180, questions.length * 2));
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO rag_mock_tests (id, user_id, course_id, title, questions_json, metadata_json, duration_minutes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        questions_json = excluded.questions_json,
        metadata_json = excluded.metadata_json,
        duration_minutes = excluded.duration_minutes,
        updated_at = excluded.updated_at
    `).run(id, user.id, courseId, title, JSON.stringify(questions), JSON.stringify(metadata), durationMinutes, now, now);

    sendJson(res, 201, {
      success: true,
      test: {
        id,
        courseId,
        title,
        questions,
        createdAt: now,
        durationMinutes,
        metadata,
      },
    });
    return true;
  }

  // GET /api/rag/tests/:testId
  const testDetailMatch = pathname.match(/^\/api\/rag\/tests\/([a-zA-Z0-9_-]+)$/);
  if (testDetailMatch && req.method === 'GET') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const testId = testDetailMatch[1];
    const row = db
      .prepare('SELECT * FROM rag_mock_tests WHERE id = ? AND user_id = ?')
      .get(testId, user.id);

    if (!row) {
      sendJson(res, 404, { error: 'Mock test not found.' });
      return true;
    }

    let questions = [];
    let metadata = {};
    try {
      questions = JSON.parse(row.questions_json || '[]');
      metadata = JSON.parse(row.metadata_json || '{}');
    } catch {
      // ignore
    }

    sendJson(res, 200, {
      success: true,
      test: {
        id: row.id,
        courseId: row.course_id,
        title: row.title,
        questions,
        createdAt: row.created_at,
        durationMinutes: row.duration_minutes,
        metadata,
      },
    });
    return true;
  }

  // DELETE /api/rag/tests/:testId
  if (testDetailMatch && req.method === 'DELETE') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const testId = testDetailMatch[1];
    const info = db
      .prepare('DELETE FROM rag_mock_tests WHERE id = ? AND user_id = ?')
      .run(testId, user.id);

    if (info.changes === 0) {
      sendJson(res, 404, { error: 'Mock test not found.' });
      return true;
    }

    sendJson(res, 200, { success: true, deletedId: testId });
    return true;
  }

  // POST /api/rag/tests/:testId/submit
  const testSubmitMatch = pathname.match(/^\/api\/rag\/tests\/([a-zA-Z0-9_-]+)\/submit$/);
  if (testSubmitMatch && req.method === 'POST') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const testId = testSubmitMatch[1];
    const row = db
      .prepare('SELECT * FROM rag_mock_tests WHERE id = ? AND user_id = ?')
      .get(testId, user.id);

    if (!row) {
      sendJson(res, 404, { error: 'Mock test not found.' });
      return true;
    }

    const body = await parseJsonBody(req);
    const answers = body?.answers && typeof body.answers === 'object' ? body.answers : {};
    const timeSpent = Number(body?.timeSpent || 0);
    const perQuestionTime =
      body?.perQuestionTime && typeof body.perQuestionTime === 'object' ? body.perQuestionTime : {};
    const flaggedIds = new Set(Array.isArray(body?.flaggedIds) ? body.flaggedIds : []);

    const questions = JSON.parse(row.questions_json || '[]');
    const bySubject = {};
    const byType = {};
    const byDifficulty = {};
    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;

    const questionResults = questions.map((q) => {
      const userAnswer = answers[q.id] ?? null;
      const isAttempted =
        userAnswer !== null &&
        userAnswer !== undefined &&
        (Array.isArray(userAnswer) ? userAnswer.length > 0 : String(userAnswer).trim() !== '');
      const correct = isAttempted && isAnswerCorrect(q, userAnswer);

      if (!isAttempted) unansweredCount++;
      else if (correct) correctCount++;
      else incorrectCount++;

      const subjectKey = q?.metadata?.subjectName || q?.metadata?.subjectId || 'General';
      const typeKey = q?.type || 'mcq';
      const diffKey = q?.difficulty || 'medium';

      if (!bySubject[subjectKey]) bySubject[subjectKey] = { correct: 0, total: 0 };
      bySubject[subjectKey].total++;
      if (correct) bySubject[subjectKey].correct++;

      if (!byType[typeKey]) byType[typeKey] = { correct: 0, total: 0 };
      byType[typeKey].total++;
      if (correct) byType[typeKey].correct++;

      if (!byDifficulty[diffKey]) byDifficulty[diffKey] = { correct: 0, total: 0 };
      byDifficulty[diffKey].total++;
      if (correct) byDifficulty[diffKey].correct++;

      return {
        questionId: q.id,
        question: q,
        userAnswer,
        correctAnswer: q.correctAnswer,
        isCorrect: correct,
        isAttempted,
        timeSpentSeconds: Number(perQuestionTime[q.id] || 0),
        flagged: flaggedIds.has(q.id),
      };
    });

    const totalQuestions = questions.length;
    const accuracyPercent =
      totalQuestions > 0 ? Number(((correctCount / totalQuestions) * 100).toFixed(1)) : 0;
    const now = new Date().toISOString();

    const resultsPayload = {
      testId,
      courseId: row.course_id,
      title: row.title,
      score: correctCount,
      totalQuestions,
      correctCount,
      incorrectCount,
      unansweredCount,
      accuracyPercent,
      timeSpent,
      submittedAt: now,
      bySubject,
      byType,
      byDifficulty,
      questionResults,
    };

    const resultId = `res_${crypto.randomUUID()}`;
    db.prepare(`
      INSERT INTO rag_mock_results (
        id, test_id, user_id, course_id, score, total_questions, correct_count,
        time_spent, answers_json, results_json, submitted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      resultId,
      testId,
      user.id,
      row.course_id,
      correctCount,
      totalQuestions,
      correctCount,
      timeSpent,
      JSON.stringify(answers),
      JSON.stringify(resultsPayload),
      now
    );

    // Also log into user_mock_attempts so Dashboard analytics stay synchronized
    try {
      db.prepare(`
        INSERT INTO user_mock_attempts (id, user_id, course_id, mock_title, score, total_marks, accuracy_percent, attempted_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(`mock_${crypto.randomUUID()}`, user.id, row.course_id, row.title, correctCount, totalQuestions, accuracyPercent, now);
    } catch {
      // Ignore if course_id is custom and violates FK
    }

    sendJson(res, 200, { success: true, results: resultsPayload });
    return true;
  }

  // GET /api/rag/tests/:testId/results
  const testResultsMatch = pathname.match(/^\/api\/rag\/tests\/([a-zA-Z0-9_-]+)\/results$/);
  if (testResultsMatch && req.method === 'GET') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const testId = testResultsMatch[1];
    const row = db
      .prepare('SELECT results_json FROM rag_mock_results WHERE test_id = ? AND user_id = ? ORDER BY submitted_at DESC LIMIT 1')
      .get(testId, user.id);

    if (!row) {
      sendJson(res, 404, { error: 'No results found for this mock test yet.' });
      return true;
    }

    sendJson(res, 200, { success: true, results: JSON.parse(row.results_json) });
    return true;
  }

  sendJson(res, 404, { error: `RAG endpoint not found: ${pathname}` });
  return true;
}

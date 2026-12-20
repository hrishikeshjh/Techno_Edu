import crypto from 'node:crypto';
import { getDb } from '../db.mjs';
import { getOllamaPool } from './cache.mjs';
import { getRagConfig } from './config.mjs';
import { streamChat } from './embeddings.mjs';
import {
  checkDiversity,
  generateQuestionsBatch,
  parseJsonFromLlm,
  resolveCourseScopeNames,
  validateQuestion,
} from './generator-advanced.mjs';
import { buildQuestionGenerationPrompt } from './prompts.mjs';
import { retrieveContext } from './retriever.mjs';
import { GeneratedQuestionSchema, GenerateQuestionsRequestSchema } from './types.mjs';

/**
 * Incrementally extracts completed JSON objects from a streaming `"questions": [ {...}, {...} ]` buffer.
 */
export class IncrementalQuestionExtractor {
  constructor() {
    this.buffer = '';
    this.scanPos = 0;
    this.inArray = false;
    this.inString = false;
    this.escape = false;
    this.depth = 0;
    this.objStart = -1;
  }

  push(chunkText) {
    if (!chunkText) return [];
    this.buffer += chunkText;
    const extracted = [];

    if (!this.inArray) {
      const qKeyIdx = this.buffer.indexOf('"questions"');
      const searchFrom = qKeyIdx !== -1 ? qKeyIdx : 0;
      const arrIdx = this.buffer.indexOf('[', searchFrom);
      if (arrIdx === -1) return [];
      this.inArray = true;
      this.scanPos = arrIdx + 1;
    }

    for (; this.scanPos < this.buffer.length; this.scanPos++) {
      const ch = this.buffer[this.scanPos];

      if (this.inString) {
        if (this.escape) {
          this.escape = false;
        } else if (ch === '\\') {
          this.escape = true;
        } else if (ch === '"') {
          this.inString = false;
        }
        continue;
      }

      if (ch === '"') {
        this.inString = true;
        continue;
      }

      if (ch === '{') {
        if (this.depth === 0) {
          this.objStart = this.scanPos;
        }
        this.depth++;
      } else if (ch === '}') {
        if (this.depth > 0) {
          this.depth--;
          if (this.depth === 0 && this.objStart !== -1) {
            const rawObj = this.buffer.slice(this.objStart, this.scanPos + 1);
            this.objStart = -1;
            try {
              extracted.push(JSON.parse(rawObj));
            } catch {
              // Ignore malformed partial; full parse fallback will handle at end
            }
          }
        }
      } else if (ch === ']' && this.depth === 0) {
        break;
      }
    }

    return extracted;
  }
}

export function writeSseEvent(res, event, data) {
  if (res.writableEnded || res.destroyed) return false;
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    return true;
  } catch {
    return false;
  }
}

export function initSseHeaders(res) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }
}

/**
 * Async generator yielding SSE events as questions are retrieved, streamed from Ollama, and validated.
 * Supports mid-stream cancellation via AbortSignal.
 * @param {import('zod').infer<typeof GenerateQuestionsRequestSchema>} rawParams
 * @param {{
 *   db?: import('node:sqlite').DatabaseSync,
 *   vectorStore?: import('./vectorstore.mjs').VectorStore,
 *   signal?: AbortSignal,
 *   streamChatFn?: Function,
 * }} [deps]
 */
export async function* streamGenerateQuestionsEvents(rawParams, deps = {}) {
  const startedAt = Date.now();
  const params = GenerateQuestionsRequestSchema.parse(rawParams);
  const db = deps.db || getDb();
  const config = getRagConfig();
  const testId = crypto.randomUUID();
  const signal = deps.signal;

  yield {
    event: 'start',
    data: {
      testId,
      courseId: params.courseId,
      totalRequested: params.count,
      questionTypes: params.questionTypes,
    },
  };

  if (signal?.aborted) {
    yield { event: 'cancelled', data: { testId, generatedCount: 0, questions: [] } };
    return;
  }

  const { courseName, subjectName, topicName } = resolveCourseScopeNames(db, params);
  const retrievalQuery = params.query
    ? [params.query, topicName, subjectName].filter(Boolean).join(' ')
    : [topicName, subjectName, courseName, 'key concepts definitions principles']
        .filter(Boolean)
        .join(' ');

  const retrievalTopK = Math.min(
    Math.max(config.finalTopK, params.count * 2),
    Math.max(3, params.count * 2)
  );
  const maxContextChars = Math.min(8000, Math.max(2400, params.count * 1400));

  const retrieval = await retrieveContext({
    query: retrievalQuery,
    courseId: params.courseId,
    subjectIds: params.subjectIds,
    topicIds: params.topicIds,
    difficulty: params.difficulty === 'mixed' ? undefined : params.difficulty,
    topK: retrievalTopK,
    maxContextChars,
    hybridWeight: params.hybridWeight,
    expandQuery: params.expandQuery,
    rerank: params.rerank,
    compress: params.compress,
    signal,
    vectorStore: deps.vectorStore,
    db,
  });

  yield {
    event: 'retrieval',
    data: {
      testId,
      ...retrieval.stats,
    },
  };

  if (retrieval.chunks.length === 0) {
    yield {
      event: 'complete',
      data: {
        testId,
        questions: [],
        metadata: {
          generatedAt: new Date().toISOString(),
          modelUsed: config.llmModel,
          retrievalStats: retrieval.stats,
          latencyMs: Date.now() - startedAt,
          warning: 'No indexed study material chunks found for the requested course/filters.',
        },
      },
    };
    return;
  }

  const { system, user } = buildQuestionGenerationPrompt({
    courseName,
    subjectName,
    topicName,
    context: retrieval.contextText,
    questionTypes: params.questionTypes,
    count: params.count,
    difficulty: params.difficulty,
    bloomLevel: params.bloomLevel || 'understand',
    previousQuestions: params.previousQuestionIds || [],
  });

  const validChunkIds = new Set(retrieval.chunks.map((c) => c.id));
  const fallbackIds = retrieval.chunks.slice(0, 2).map((c) => c.id);
  const extractor = new IncrementalQuestionExtractor();
  const emittedQuestions = [];
  let fullText = '';
  let tokensInput = 0;
  let tokensOutput = 0;

  const normalizeOne = async (rawObj) => {
    const parsed = GeneratedQuestionSchema.safeParse(rawObj);
    if (!parsed.success) return null;
    const q = parsed.data;
    const cited = (q.sourceChunks || []).filter((id) => validChunkIds.has(id));
    const item = {
      id: q.id || `q_${crypto.randomUUID().slice(0, 8)}`,
      type: params.questionTypes.includes(q.type) ? q.type : params.questionTypes[0],
      question: q.question,
      ...(q.options && q.options.length > 0 ? { options: q.options } : {}),
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      ...(q.reasoning ? { reasoning: q.reasoning } : {}),
      ...(q.subQuestions && q.subQuestions.length > 0 ? { subQuestions: q.subQuestions } : {}),
      ...(q.steps && q.steps.length > 0 ? { steps: q.steps } : {}),
      ...(q.diagramRef ? { diagramRef: q.diagramRef } : {}),
      ...(q.matrix ? { matrix: q.matrix } : {}),
      difficulty: q.difficulty || (params.difficulty === 'mixed' ? 'medium' : params.difficulty),
      bloomLevel: q.bloomLevel || params.bloomLevel || 'understand',
      sourceChunks: cited.length > 0 ? cited : fallbackIds,
      metadata: {
        courseId: params.courseId,
        subjectId: q.metadata?.subjectId ?? params.subjectIds?.[0] ?? null,
        topicId: q.metadata?.topicId ?? params.topicIds?.[0] ?? null,
      },
    };

    const validation = await validateQuestion(item, retrieval.chunks, {
      targetDifficulty: params.difficulty,
      targetBloomLevel: params.bloomLevel,
    });
    item.quality = {
      citationScore: validation.citations.overlapScore,
      hallucinationRisk: validation.hallucination.hallucinationRisk,
      difficultyMatch: validation.difficulty.calibrated,
      issues: validation.issues,
    };
    return item;
  };

  const pool = getOllamaPool();
  const streamIterator = await pool.run(async () => {
    if (deps.streamChatFn) {
      return deps.streamChatFn({
        model: config.llmModel,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        format: 'json',
        stream: true,
        options: { temperature: 0.1 },
      });
    }
    return streamChat(
      {
        model: config.llmModel,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        format: 'json',
        stream: true,
        options: { temperature: 0.1 },
      },
      { baseUrl: config.ollamaBaseUrl, signal }
    );
  }, { signal });

  for await (const part of streamIterator) {
    if (signal?.aborted) {
      if (typeof streamIterator?.abort === 'function') {
        try {
          streamIterator.abort();
        } catch {
          // ignore
        }
      }
      yield {
        event: 'cancelled',
        data: { testId, generatedCount: emittedQuestions.length, questions: emittedQuestions },
      };
      return;
    }

    const tokenChunk = part?.message?.content || '';
    fullText += tokenChunk;
    if (part?.prompt_eval_count) tokensInput = Number(part.prompt_eval_count);
    if (part?.eval_count) tokensOutput = Number(part.eval_count);

    const newRaw = extractor.push(tokenChunk);
    for (const rawObj of newRaw) {
      if (emittedQuestions.length >= params.count) break;
      const item = await normalizeOne(rawObj);
      if (item) {
        emittedQuestions.push(item);
        yield {
          event: 'question',
          data: {
            testId,
            index: emittedQuestions.length - 1,
            question: item,
          },
        };
        yield {
          event: 'progress',
          data: {
            testId,
            generated: emittedQuestions.length,
            total: params.count,
            percent: Math.min(100, Math.round((emittedQuestions.length / params.count) * 100)),
          },
        };
      }
    }
  }

  // Fallback parse if incremental extractor missed any items
  if (emittedQuestions.length === 0 && fullText.trim()) {
    try {
      const parsedAll = parseJsonFromLlm(fullText);
      for (const rawObj of parsedAll) {
        if (emittedQuestions.length >= params.count) break;
        const item = await normalizeOne(rawObj);
        if (item) {
          emittedQuestions.push(item);
          yield {
            event: 'question',
            data: { testId, index: emittedQuestions.length - 1, question: item },
          };
          yield {
            event: 'progress',
            data: {
              testId,
              generated: emittedQuestions.length,
              total: params.count,
              percent: Math.min(100, Math.round((emittedQuestions.length / params.count) * 100)),
            },
          };
        }
      }
    } catch {
      // handled below if still empty
    }
  }

  yield {
    event: 'complete',
    data: {
      testId,
      questions: emittedQuestions,
      metadata: {
        generatedAt: new Date().toISOString(),
        modelUsed: config.llmModel,
        retrievalStats: retrieval.stats,
        diversity: checkDiversity(emittedQuestions),
        tokensInput,
        tokensOutput,
        latencyMs: Date.now() - startedAt,
      },
    },
  };
}

/**
 * Streams question generation over an HTTP response via Server-Sent Events (SSE),
 * cancelling mid-stream if the client disconnects.
 */
export async function streamQuestionGenerationHttp({
  params,
  req,
  res,
  db,
  vectorStore,
  streamChatFn,
}) {
  initSseHeaders(res);
  const controller = new AbortController();

  const onDisconnect = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  res.on('close', onDisconnect);
  req?.on?.('aborted', onDisconnect);

  let finalMeta = null;
  try {
    for await (const { event, data } of streamGenerateQuestionsEvents(params, {
      db,
      vectorStore,
      signal: controller.signal,
      streamChatFn,
    })) {
      if (event === 'complete') {
        finalMeta = data;
      }
      writeSseEvent(res, event, data);
      if (event === 'cancelled') break;
    }
  } catch (err) {
    if (err?.name === 'AbortError' || controller.signal.aborted) {
      writeSseEvent(res, 'cancelled', { message: 'Generation cancelled by client' });
    } else {
      writeSseEvent(res, 'error', { error: err?.message || 'Streaming generation failed' });
    }
  } finally {
    res.off?.('close', onDisconnect);
    req?.off?.('aborted', onDisconnect);
    if (!res.writableEnded) {
      res.end();
    }
  }
  return finalMeta;
}

/**
 * Streams batch question generation progress and per-set results over SSE.
 */
export async function streamBatchGenerationHttp({
  batchParams,
  req,
  res,
  db,
  vectorStore,
  chatFn,
}) {
  initSseHeaders(res);
  const controller = new AbortController();

  const onDisconnect = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  res.on('close', onDisconnect);
  req?.on?.('aborted', onDisconnect);

  try {
    writeSseEvent(res, 'start', {
      total: batchParams?.requests?.length || 0,
    });

    const summary = await generateQuestionsBatch(batchParams, {
      db,
      vectorStore,
      signal: controller.signal,
      chatFn,
      onProgress: (progress) => {
        writeSseEvent(res, 'progress', progress);
      },
    });

    writeSseEvent(res, 'complete', summary);
    return summary;
  } catch (err) {
    if (err?.name === 'AbortError' || controller.signal.aborted) {
      writeSseEvent(res, 'cancelled', { message: 'Batch generation cancelled' });
    } else {
      writeSseEvent(res, 'error', { error: err?.message || 'Batch generation failed' });
    }
    return null;
  } finally {
    res.off?.('close', onDisconnect);
    req?.off?.('aborted', onDisconnect);
    if (!res.writableEnded) {
      res.end();
    }
  }
}

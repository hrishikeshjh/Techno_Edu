import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvFiles } from '../env.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

function parsePositiveInt(value, fallback) {
  const num = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

function parseNonNegativeInt(value, fallback) {
  const num = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function parseFloatClamped(value, fallback, min = 0, max = 1) {
  const num = Number.parseFloat(String(value ?? ''));
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function parseBoolean(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  return fallback;
}

/**
 * Returns the resolved RAG configuration from environment variables and defaults.
 */
export function getRagConfig() {
  loadEnvFiles();

  const chunkSize = parsePositiveInt(process.env.RAG_CHUNK_SIZE, 1000);
  const rawOverlap = parseNonNegativeInt(process.env.RAG_CHUNK_OVERLAP, 200);
  const chunkOverlap = Math.min(rawOverlap, Math.max(0, chunkSize - 1));

  const rawVectorPath = (process.env.RAG_VECTOR_STORE_PATH || './data/vectorstore').trim();
  const vectorStorePath = process.env.VERCEL
    ? '/tmp/vectorstore'
    : path.isAbsolute(rawVectorPath)
      ? rawVectorPath
      : path.resolve(ROOT_DIR, rawVectorPath);

  const rawLogsDir = (process.env.RAG_LOGS_DIR || './logs/rag').trim();
  const logsDir = process.env.VERCEL
    ? '/tmp/logs/rag'
    : path.isAbsolute(rawLogsDir)
      ? rawLogsDir
      : path.resolve(ROOT_DIR, rawLogsDir);

  const llmModelRaw = (process.env.RAG_LLM_MODEL || 'llama3.2:3b').trim();
  const embeddingModelRaw = (process.env.RAG_EMBEDDING_MODEL || 'nomic-embed-text').trim();

  // Optional OpenAI-compatible provider (Gemini, Groq, OpenRouter, vLLM, ...).
  // When configured, chat and/or embeddings are sent to that API instead of
  // the local Ollama instance. This keeps the app usable on small hosts where
  // a local LLM does not fit (e.g. a 1 GB container).
  const sharedApiBaseUrl = (process.env.RAG_OPENAI_BASE_URL || '').trim().replace(/\/+$/, '');
  const sharedApiKey = (process.env.RAG_OPENAI_API_KEY || '').trim();
  const llmApiBaseUrl = (process.env.RAG_LLM_API_BASE_URL || sharedApiBaseUrl).trim().replace(/\/+$/, '');
  const llmApiKey = (process.env.RAG_LLM_API_KEY || sharedApiKey).trim();
  const embeddingApiBaseUrl = (process.env.RAG_EMBEDDING_API_BASE_URL || sharedApiBaseUrl)
    .trim()
    .replace(/\/+$/, '');
  const embeddingApiKey = (process.env.RAG_EMBEDDING_API_KEY || sharedApiKey).trim();
  const useExternalLlm = Boolean(llmApiBaseUrl && llmApiKey);
  const useExternalEmbeddings = Boolean(embeddingApiBaseUrl && embeddingApiKey);
  const llmApiModel = (process.env.RAG_LLM_API_MODEL || '').trim() || llmModelRaw;
  const embeddingApiModel = (process.env.RAG_EMBEDDING_API_MODEL || '').trim() || null;
  const activeLlmModel = useExternalLlm ? llmApiModel : llmModelRaw;

  return {
    // Active models (reflect the external provider when configured) so logs
    // and API metadata report the model that actually served the request.
    embeddingModel: useExternalEmbeddings ? embeddingApiModel || embeddingModelRaw : embeddingModelRaw,
    llmModel: activeLlmModel,
    rerankModel: (process.env.RAG_RERANK_MODEL || activeLlmModel).trim(),
    llmApiBaseUrl,
    llmApiKey,
    llmApiModel,
    embeddingApiBaseUrl,
    embeddingApiKey,
    embeddingApiModel,
    embeddingApiBatchSize: parsePositiveInt(process.env.RAG_EMBEDDING_API_BATCH_SIZE, 32),
    embeddingApiMaxInputsPerMinute: parsePositiveInt(
      process.env.RAG_EMBEDDING_API_MAX_INPUTS_PER_MINUTE,
      90
    ),
    useExternalLlm,
    useExternalEmbeddings,
    chunkSize,
    chunkOverlap,
    topK: parsePositiveInt(process.env.RAG_TOP_K, 5),
    vectorStorePath,
    logsDir,
    ollamaBaseUrl: (process.env.RAG_OLLAMA_BASE_URL || 'http://localhost:11434').trim(),
    forceSqliteFallback: process.env.RAG_VECTOR_BACKEND === 'sqlite',
    hybridWeight: parseFloatClamped(process.env.RAG_HYBRID_WEIGHT, 0.7, 0, 1),
    rerankTopK: parsePositiveInt(process.env.RAG_RERANK_TOP_K, 20),
    finalTopK: parsePositiveInt(process.env.RAG_FINAL_TOP_K, 5),
    queryExpansion: parseBoolean(process.env.RAG_QUERY_EXPANSION, true),
    compression: parseBoolean(process.env.RAG_COMPRESSION, true),
    embeddingCacheSize: parsePositiveInt(process.env.RAG_EMBEDDING_CACHE_SIZE, 10000),
    queryCacheTtl: parseNonNegativeInt(process.env.RAG_QUERY_CACHE_TTL, 3600),
    maxConcurrent: parsePositiveInt(process.env.RAG_MAX_CONCURRENT, 3),
    streamGeneration: parseBoolean(process.env.RAG_STREAM_GENERATION, true),
    selfConsistency: parseBoolean(process.env.RAG_SELF_CONSISTENCY, false),
  };
}

/**
 * Returns the RAG configuration without provider secrets, safe to send to clients.
 */
export function getPublicRagConfig() {
  const { llmApiKey, embeddingApiKey, ...safeConfig } = getRagConfig();
  return {
    ...safeConfig,
    llmApiKey: llmApiKey ? '[configured]' : null,
    embeddingApiKey: embeddingApiKey ? '[configured]' : null,
  };
}

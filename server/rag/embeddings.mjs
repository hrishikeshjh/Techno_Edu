import { Ollama } from 'ollama';
import { getEmbeddingCache, getOllamaPool } from './cache.mjs';
import { getRagConfig } from './config.mjs';

let cachedClient = null;
let cachedBaseUrl = null;

/**
 * Returns a shared Ollama SDK client configured from RAG_OLLAMA_BASE_URL.
 * Reuses HTTP keep-alive connections across requests.
 * @param {string} [baseUrl]
 * @returns {Ollama}
 */
export function getOllamaClient(baseUrl) {
  const targetUrl = baseUrl || getRagConfig().ollamaBaseUrl;
  if (!cachedClient || cachedBaseUrl !== targetUrl) {
    cachedClient = new Ollama({ host: targetUrl });
    cachedBaseUrl = targetUrl;
  }
  return cachedClient;
}

function joinApiUrl(baseUrl, pathname) {
  return `${String(baseUrl || '').replace(/\/+$/, '')}/${String(pathname || '').replace(/^\/+/, '')}`;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Rolling one-minute window of embedding inputs sent to the provider. Free
// tiers (Gemini: 100 inputs/min) reject large ingestions otherwise.
const embeddingRateWindow = [];

async function throttleEmbeddingInputs(inputCount, maxInputsPerMinute) {
  if (!maxInputsPerMinute || inputCount <= 1) return;

  const windowMs = 60_000;
  while (true) {
    const now = Date.now();
    while (embeddingRateWindow.length > 0 && embeddingRateWindow[0] <= now - windowMs) {
      embeddingRateWindow.shift();
    }

    if (embeddingRateWindow.length + inputCount <= maxInputsPerMinute) {
      for (let i = 0; i < inputCount; i++) {
        embeddingRateWindow.push(now);
      }
      return;
    }

    const waitMs = embeddingRateWindow[0] + windowMs - now + 100;
    await sleep(Math.max(250, Math.min(waitMs, 5_000)));
  }
}

async function readErrorBody(response) {
  try {
    const text = await response.text();
    return text.slice(0, 500);
  } catch {
    return '';
  }
}

function authHeaders(apiKey) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
}

/**
 * Sends one OpenAI-compatible embeddings request.
 * @param {string[]} inputs
 * @param {string} model
 * @param {{ embeddingApiBaseUrl: string, embeddingApiKey: string }} config
 * @param {AbortSignal} [signal]
 * @returns {Promise<number[][]>}
 */
async function requestEmbeddings(inputs, model, config, signal) {
  const maxAttempts = 5;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await throttleEmbeddingInputs(inputs.length, config.embeddingApiMaxInputsPerMinute);

    const response = await fetch(joinApiUrl(config.embeddingApiBaseUrl, 'embeddings'), {
      method: 'POST',
      headers: authHeaders(config.embeddingApiKey),
      body: JSON.stringify({
        model,
        input: inputs.length === 1 ? inputs[0] : inputs,
      }),
      signal,
    });

    if (!response.ok) {
      const body = await readErrorBody(response);
      if ((response.status === 429 || response.status === 503) && attempt < maxAttempts) {
        const retryAfter = Number(response.headers.get('retry-after'));
        const delayMs =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? retryAfter * 1000
            : Math.min(60_000, 5_000 * 2 ** (attempt - 1));
        await sleep(delayMs + Math.floor(Math.random() * 500));
        continue;
      }

      const error = new Error(`Embedding API error ${response.status}: ${body || response.statusText}`);
      error.status = response.status;
      throw error;
    }

    const data = await response.json();
    const rows = Array.isArray(data?.data) ? data.data : [];
    const vectors = rows
      .slice()
      .sort((a, b) => (a?.index ?? 0) - (b?.index ?? 0))
      .map((row) => row?.embedding)
      .filter((embedding) => Array.isArray(embedding) && embedding.length > 0);

    if (vectors.length !== inputs.length) {
      throw new Error(
        `Embedding API returned ${vectors.length} vectors for ${inputs.length} inputs (model "${model}")`
      );
    }

    return vectors;
  }

  throw new Error('Embedding API request failed after retries');
}

/**
 * Requests embeddings for a batch, falling back to one-by-one requests when a
 * provider does not accept array input.
 * @param {string[]} inputs
 * @param {string} model
 * @param {{ embeddingApiBaseUrl: string, embeddingApiKey: string }} config
 * @param {AbortSignal} [signal]
 * @returns {Promise<number[][]>}
 */
async function requestEmbeddingsWithFallback(inputs, model, config, signal) {
  try {
    return await requestEmbeddings(inputs, model, config, signal);
  } catch (error) {
    if (inputs.length === 1 || error?.status !== 400) throw error;
    const vectors = [];
    for (const input of inputs) {
      const [vector] = await requestEmbeddings([input], model, config, signal);
      vectors.push(vector);
    }
    return vectors;
  }
}

function mapChatRequest(payload, config, stream) {
  const body = {
    model: config.llmApiModel || payload.model,
    messages: payload.messages || [],
    stream,
  };

  if (payload.options?.temperature !== undefined) {
    body.temperature = payload.options.temperature;
  }
  if (payload.options?.num_predict) {
    body.max_tokens = payload.options.num_predict;
  }
  if (payload.options?.top_p !== undefined) {
    body.top_p = payload.options.top_p;
  }
  if (!stream && payload.format === 'json') {
    body.response_format = { type: 'json_object' };
  }

  return body;
}

function mapChatResponse(data) {
  return {
    message: {
      role: data?.choices?.[0]?.message?.role || 'assistant',
      content: data?.choices?.[0]?.message?.content || '',
    },
    prompt_eval_count: data?.usage?.prompt_tokens,
    eval_count: data?.usage?.completion_tokens,
    done: true,
  };
}

/**
 * Executes a chat request against an OpenAI-compatible API.
 * @param {object} payload
 * @param {object} config
 * @param {AbortSignal} [signal]
 */
async function openAiChat(payload, config, signal) {
  const request = async (body) => {
    const response = await fetch(joinApiUrl(config.llmApiBaseUrl, 'chat/completions'), {
      method: 'POST',
      headers: authHeaders(config.llmApiKey),
      body: JSON.stringify(body),
      signal,
    });

    if (!response.ok) {
      const text = await readErrorBody(response);
      const error = new Error(`LLM API error ${response.status}: ${text || response.statusText}`);
      error.status = response.status;
      error.body = text;
      throw error;
    }

    return response.json();
  };

  try {
    return mapChatResponse(await request(mapChatRequest(payload, config, false)));
  } catch (error) {
    // Some OpenAI-compatible providers reject response_format. The prompts
    // already ask for JSON, so retry once without the structured-output hint.
    if (error?.status === 400 && error?.body && /response_format|json/i.test(error.body)) {
      const body = mapChatRequest(payload, config, false);
      delete body.response_format;
      return mapChatResponse(await request(body));
    }
    throw error;
  }
}

/**
 * Streams chat tokens from an OpenAI-compatible API as an async iterable that
 * mirrors the Ollama chunk shape (`{ message: { content } }`).
 * @param {object} payload
 * @param {object} config
 * @param {AbortSignal} [signal]
 */
async function* openAiChatStream(payload, config, signal) {
  const response = await fetch(joinApiUrl(config.llmApiBaseUrl, 'chat/completions'), {
    method: 'POST',
    headers: authHeaders(config.llmApiKey),
    body: JSON.stringify(mapChatRequest(payload, config, true)),
    signal,
  });

  if (!response.ok) {
    const text = await readErrorBody(response);
    throw new Error(`LLM API error ${response.status}: ${text || response.statusText}`);
  }
  if (!response.body) {
    throw new Error('LLM API returned an empty streaming response');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      let newlineIndex = buffer.indexOf('\n');
      while (newlineIndex !== -1) {
        const line = buffer.slice(0, newlineIndex).trim();
        buffer = buffer.slice(newlineIndex + 1);
        newlineIndex = buffer.indexOf('\n');

        if (!line.startsWith('data:')) continue;
        const raw = line.slice(5).trim();
        if (!raw || raw === '[DONE]') continue;

        let event;
        try {
          event = JSON.parse(raw);
        } catch {
          continue;
        }

        const delta = event?.choices?.[0]?.delta?.content;
        if (delta) {
          yield { message: { role: 'assistant', content: delta }, done: false };
        }
        if (event?.usage) {
          yield {
            message: { role: 'assistant', content: '' },
            prompt_eval_count: event.usage.prompt_tokens,
            eval_count: event.usage.completion_tokens,
            done: false,
          };
        }
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
  }
}

/**
 * Executes a chat request through the configured provider. Uses an
 * OpenAI-compatible API when configured, otherwise the local Ollama instance.
 * @param {import('ollama').ChatRequest & { stream?: false }} payload
 * @param {{ baseUrl?: string, signal?: AbortSignal, pool?: import('./cache.mjs').OllamaRequestPool }} [options]
 */
export async function ollamaChat(payload, options = {}) {
  const config = getRagConfig();
  const pool = options.pool || getOllamaPool();

  if (config.useExternalLlm) {
    return pool.run(() => openAiChat(payload, config, options.signal), { signal: options.signal });
  }

  const client = getOllamaClient(options.baseUrl || config.ollamaBaseUrl);
  return pool.run(() => client.chat(payload), { signal: options.signal });
}

/**
 * Returns a streaming chat iterator for the configured provider.
 * @param {import('ollama').ChatRequest & { stream: true }} payload
 * @param {{ baseUrl?: string, signal?: AbortSignal }} [options]
 */
export async function streamChat(payload, options = {}) {
  const config = getRagConfig();

  if (config.useExternalLlm) {
    return openAiChatStream(payload, config, options.signal);
  }

  const client = getOllamaClient(options.baseUrl || config.ollamaBaseUrl);
  return client.chat(payload);
}

/**
 * L2-normalizes a vector so inner product equals cosine similarity.
 * @param {number[] | Float32Array} vector
 * @returns {number[]}
 */
export function normalizeVector(vector) {
  if (!vector || vector.length === 0) {
    throw new Error('Cannot normalize an empty embedding vector');
  }

  let normSq = 0;
  for (let i = 0; i < vector.length; i++) {
    const v = vector[i];
    normSq += v * v;
  }

  const norm = Math.sqrt(normSq);
  if (norm === 0 || !Number.isFinite(norm)) {
    return Array.from(vector, () => 0);
  }

  const normalized = new Array(vector.length);
  for (let i = 0; i < vector.length; i++) {
    normalized[i] = vector[i] / norm;
  }
  return normalized;
}

function resolveEmbeddingModel(options, config) {
  return options.model || config.embeddingApiModel || config.embeddingModel;
}

/**
 * Generates a normalized embedding vector for a single text input, backed by
 * the two-tier EmbeddingCache. Uses the configured OpenAI-compatible provider
 * when available, otherwise local Ollama.
 * @param {string} text
 * @param {{
 *   model?: string,
 *   baseUrl?: string,
 *   normalize?: boolean,
 *   useCache?: boolean,
 *   cache?: import('./cache.mjs').EmbeddingCache,
 *   db?: import('node:sqlite').DatabaseSync,
 *   signal?: AbortSignal,
 *   pool?: import('./cache.mjs').OllamaRequestPool,
 * }} [options]
 * @returns {Promise<number[]>}
 */
export async function embedText(text, options = {}) {
  const clean = typeof text === 'string' ? text.trim() : '';
  if (!clean) {
    throw new Error('embedText requires a non-empty text string');
  }

  const config = getRagConfig();
  const model = resolveEmbeddingModel(options, config);
  const shouldNormalize = options.normalize !== false;
  const useCache = options.useCache !== false && shouldNormalize;
  const cache = options.cache || getEmbeddingCache();

  if (useCache) {
    const cached = cache.get(clean, model, options.db);
    if (cached) {
      return cached;
    }
  }

  let embedding;
  if (config.useExternalEmbeddings) {
    const [vector] = await requestEmbeddingsWithFallback([clean], model, config, options.signal);
    embedding = vector;
  } else {
    const client = getOllamaClient(options.baseUrl || config.ollamaBaseUrl);
    const pool = options.pool || getOllamaPool();
    const response = await pool.run(
      () =>
        client.embeddings({
          model,
          prompt: clean,
        }),
      { signal: options.signal }
    );
    embedding = response?.embedding;
  }

  if (!embedding || !Array.isArray(embedding) || embedding.length === 0) {
    throw new Error(`Embedding provider returned an empty embedding for model "${model}"`);
  }

  const vector = shouldNormalize ? normalizeVector(embedding) : embedding;

  if (useCache) {
    cache.set(clean, model, vector, options.db);
  }

  return vector;
}

/**
 * Generates normalized embedding vectors for multiple texts with bounded
 * concurrency. OpenAI-compatible providers receive batched requests; Ollama
 * receives one request per text.
 * @param {string[]} texts
 * @param {{ model?: string, baseUrl?: string, normalize?: boolean, concurrency?: number, useCache?: boolean, cache?: import('./cache.mjs').EmbeddingCache, db?: import('node:sqlite').DatabaseSync, signal?: AbortSignal }} [options]
 * @returns {Promise<number[][]>}
 */
export async function embedBatch(texts, options = {}) {
  if (!Array.isArray(texts) || texts.length === 0) return [];

  const config = getRagConfig();

  if (config.useExternalEmbeddings) {
    return embedBatchExternal(texts, options, config);
  }

  const concurrency = Math.max(1, Math.min(config.maxConcurrent, options.concurrency ?? config.maxConcurrent));
  const results = new Array(texts.length);
  let cursor = 0;

  async function worker() {
    while (cursor < texts.length) {
      const idx = cursor++;
      results[idx] = await embedText(texts[idx], options);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, texts.length) }, () => worker());
  await Promise.all(workers);

  return results;
}

async function embedBatchExternal(texts, options, config) {
  const model = resolveEmbeddingModel(options, config);
  const shouldNormalize = options.normalize !== false;
  const useCache = options.useCache !== false && shouldNormalize;
  const cache = options.cache || getEmbeddingCache();
  const results = new Array(texts.length);
  const misses = [];

  for (let i = 0; i < texts.length; i++) {
    const clean = typeof texts[i] === 'string' ? texts[i].trim() : '';
    if (!clean) {
      throw new Error('embedBatch received an empty text entry');
    }
    if (useCache) {
      const cached = cache.get(clean, model, options.db);
      if (cached) {
        results[i] = cached;
        continue;
      }
    }
    misses.push({ index: i, clean });
  }

  const batchSize = Math.max(1, Math.min(128, options.batchSize || config.embeddingApiBatchSize));
  for (let start = 0; start < misses.length; start += batchSize) {
    const chunk = misses.slice(start, start + batchSize);
    const vectors = await requestEmbeddingsWithFallback(
      chunk.map((entry) => entry.clean),
      model,
      config,
      options.signal
    );

    for (let i = 0; i < chunk.length; i++) {
      const vector = shouldNormalize ? normalizeVector(vectors[i]) : vectors[i];
      results[chunk[i].index] = vector;
      if (useCache) {
        cache.set(chunk[i].clean, model, vector, options.db);
      }
    }
  }

  return results;
}

async function listExternalModels(config) {
  const response = await fetch(joinApiUrl(config.llmApiBaseUrl, 'models'), {
    headers: { Authorization: `Bearer ${config.llmApiKey}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new Error(`Model list error ${response.status}: ${(await readErrorBody(response)) || response.statusText}`);
  }
  const data = await response.json();
  return (data?.data || []).map((model) => model?.id).filter(Boolean);
}

function modelMatches(installedModels, target) {
  if (!target) return false;
  return installedModels.some(
    (name) => name === target || name === `${target}:latest` || name.startsWith(`${target}:`) || name.endsWith(`/${target}`)
  );
}

/**
 * Checks reachability of the configured embedding/LLM providers and verifies
 * that the configured models are available.
 * @returns {Promise<{
 *   provider: 'ollama' | 'openai-compatible' | 'hybrid',
 *   reachable: boolean,
 *   baseUrl: string,
 *   embeddingModel: string,
 *   llmModel: string,
 *   embeddingModelAvailable: boolean,
 *   llmModelAvailable: boolean,
 *   installedModels: string[],
 *   error: string | null,
 * }>}
 */
export async function checkOllamaHealth() {
  const config = getRagConfig();

  if (config.useExternalLlm || config.useExternalEmbeddings) {
    const provider =
      config.useExternalLlm && config.useExternalEmbeddings ? 'openai-compatible' : 'hybrid';
    const embeddingModel = config.embeddingApiModel || config.embeddingModel;
    const llmModel = config.llmApiModel || config.llmModel;
    const result = {
      provider,
      reachable: false,
      baseUrl: config.llmApiBaseUrl || config.embeddingApiBaseUrl,
      embeddingModel,
      llmModel,
      embeddingModelAvailable: !config.useExternalEmbeddings,
      llmModelAvailable: !config.useExternalLlm,
      installedModels: [],
      error: null,
    };

    const errors = [];
    let reachable = true;

    if (config.useExternalLlm || config.useExternalEmbeddings) {
      try {
        const models = await listExternalModels(config);
        result.installedModels = models;
        if (config.useExternalEmbeddings) {
          result.embeddingModelAvailable = modelMatches(models, embeddingModel);
          if (!result.embeddingModelAvailable) {
            errors.push(`Embedding model "${embeddingModel}" not listed by provider`);
          }
        }
        if (config.useExternalLlm) {
          result.llmModelAvailable = modelMatches(models, llmModel);
          if (!result.llmModelAvailable) {
            errors.push(`LLM model "${llmModel}" not listed by provider`);
          }
        }
      } catch (error) {
        reachable = false;
        errors.push(error?.message || 'Unable to reach the LLM API');
      }
    }

    // Mixed mode: embeddings may still come from a local Ollama instance.
    if (!config.useExternalEmbeddings) {
      try {
        const listed = await getOllamaClient(config.ollamaBaseUrl).list();
        const models = (listed.models || []).map((m) => m.name || m.model).filter(Boolean);
        result.installedModels = [...result.installedModels, ...models];
        result.embeddingModelAvailable = modelMatches(models, config.embeddingModel);
        if (!result.embeddingModelAvailable) {
          errors.push(`Ollama embedding model "${config.embeddingModel}" is not installed`);
        }
      } catch (error) {
        reachable = false;
        errors.push(error?.message || 'Unable to reach Ollama for embeddings');
      }
    }

    result.reachable = reachable;
    result.error = errors.length > 0 ? errors.join('; ') : null;
    return result;
  }

  const client = getOllamaClient(config.ollamaBaseUrl);

  try {
    const listed = await client.list();
    const installedModels = (listed.models || []).map((m) => m.name || m.model).filter(Boolean);

    return {
      provider: 'ollama',
      reachable: true,
      baseUrl: config.ollamaBaseUrl,
      embeddingModel: config.embeddingModel,
      llmModel: config.llmModel,
      embeddingModelAvailable: modelMatches(installedModels, config.embeddingModel),
      llmModelAvailable: modelMatches(installedModels, config.llmModel),
      installedModels,
      error: null,
    };
  } catch (err) {
    return {
      provider: 'ollama',
      reachable: false,
      baseUrl: config.ollamaBaseUrl,
      embeddingModel: config.embeddingModel,
      llmModel: config.llmModel,
      embeddingModelAvailable: false,
      llmModelAvailable: false,
      installedModels: [],
      error: err?.message || 'Unable to connect to Ollama',
    };
  }
}

import test from 'node:test';
import assert from 'node:assert/strict';

process.env.TECHNOEDU_SKIP_ENV_FILES = '1';
process.env.RAG_OPENAI_BASE_URL = 'https://llm.example.test/v1';
process.env.RAG_OPENAI_API_KEY = 'test-api-key';
process.env.RAG_LLM_API_MODEL = 'test-chat-model';
process.env.RAG_EMBEDDING_API_MODEL = 'test-embed-model';

const {
  checkOllamaHealth,
  embedBatch,
  embedText,
  ollamaChat,
  streamChat,
} = await import('../../server/rag/embeddings.mjs');
const { getPublicRagConfig } = await import('../../server/rag/config.mjs');

const originalFetch = globalThis.fetch;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('embedText uses OpenAI-compatible embeddings endpoint and normalizes vectors', async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body), headers: init.headers });
    return jsonResponse({ data: [{ index: 0, embedding: [3, 4] }] });
  };

  try {
    const vector = await embedText('hello world', { useCache: false });
    assert.deepEqual(vector, [0.6, 0.8]);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://llm.example.test/v1/embeddings');
    assert.equal(calls[0].body.model, 'test-embed-model');
    assert.equal(calls[0].body.input, 'hello world');
    assert.equal(calls[0].headers.Authorization, 'Bearer test-api-key');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('embedBatch sends one batched request and preserves input order', async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url: String(url), body });
    const inputs = Array.isArray(body.input) ? body.input : [body.input];
    return jsonResponse({
      data: inputs.map((_, index) => ({ index, embedding: [1, 0] })),
    });
  };

  try {
    const vectors = await embedBatch(['one', 'two', 'three'], { useCache: false });
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].body.input, ['one', 'two', 'three']);
    assert.equal(vectors.length, 3);
    for (const vector of vectors) {
      assert.deepEqual(vector, [1, 0]);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('ollamaChat maps Ollama-style payloads to OpenAI chat completions', async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    return jsonResponse({
      choices: [{ message: { role: 'assistant', content: '{"ok":true}' } }],
      usage: { prompt_tokens: 12, completion_tokens: 4 },
    });
  };

  try {
    const response = await ollamaChat({
      model: 'ignored-local-model',
      messages: [
        { role: 'system', content: 'Return JSON' },
        { role: 'user', content: 'hi' },
      ],
      format: 'json',
      options: { temperature: 0.1, num_predict: 128 },
    });

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://llm.example.test/v1/chat/completions');
    assert.equal(calls[0].body.model, 'test-chat-model');
    assert.equal(calls[0].body.response_format.type, 'json_object');
    assert.equal(calls[0].body.temperature, 0.1);
    assert.equal(calls[0].body.max_tokens, 128);
    assert.equal(response.message.content, '{"ok":true}');
    assert.equal(response.eval_count, 4);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('ollamaChat retries once without response_format when provider rejects it', async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    if (body.response_format) {
      return jsonResponse({ error: { message: 'response_format is not supported' } }, 400);
    }
    return jsonResponse({ choices: [{ message: { content: 'ok' } }] });
  };

  try {
    const response = await ollamaChat({
      model: 'x',
      messages: [{ role: 'user', content: 'hi' }],
      format: 'json',
    });
    assert.equal(calls.length, 2);
    assert.equal(calls[1].response_format, undefined);
    assert.equal(response.message.content, 'ok');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('streamChat parses OpenAI SSE chunks into Ollama-style parts', async () => {
  const encoder = new TextEncoder();
  globalThis.fetch = async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode('data: {"choices":[{"delta":{"content":"{\\"a\\":"}}]}\n\n')
        );
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"1}"}}]}\n\n'));
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
    });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };

  try {
    const iterator = await streamChat({
      model: 'x',
      messages: [{ role: 'user', content: 'hi' }],
      format: 'json',
      stream: true,
    });
    let content = '';
    for await (const part of iterator) {
      content += part?.message?.content || '';
    }
    assert.equal(content, '{"a":1}');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('checkOllamaHealth reports OpenAI-compatible provider and model availability', async () => {
  globalThis.fetch = async (url) => {
    assert.equal(String(url), 'https://llm.example.test/v1/models');
    return jsonResponse({
      data: [{ id: 'test-chat-model' }, { id: 'test-embed-model' }],
    });
  };

  try {
    const health = await checkOllamaHealth();
    assert.equal(health.provider, 'openai-compatible');
    assert.equal(health.reachable, true);
    assert.equal(health.llmModelAvailable, true);
    assert.equal(health.embeddingModelAvailable, true);
    assert.equal(health.error, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('getPublicRagConfig never exposes API keys', () => {
  const config = getPublicRagConfig();
  assert.notEqual(config.llmApiKey, 'test-api-key');
  assert.notEqual(config.embeddingApiKey, 'test-api-key');
  assert.equal(JSON.stringify(config).includes('test-api-key'), false);
});

test('active model names reflect the external provider', () => {
  const config = getPublicRagConfig();
  assert.equal(config.llmModel, 'test-chat-model');
  assert.equal(config.embeddingModel, 'test-embed-model');
  assert.equal(config.useExternalLlm, true);
  assert.equal(config.useExternalEmbeddings, true);
});

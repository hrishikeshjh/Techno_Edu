# TechnoEdu production image.
#
# By default the image only contains the Node app. RAG can use an external
# OpenAI-compatible provider (Gemini, Groq, OpenRouter, ...) configured with
# RAG_OPENAI_BASE_URL / RAG_OPENAI_API_KEY, which keeps the container small
# enough for 1 GB hosts.
#
# For self-hosting with a local Ollama, build with:
#   docker build --build-arg INSTALL_OLLAMA=true -t technoedu .
# or use docker-compose.yml (which passes that build arg).
#
# syntax=docker/dockerfile:1

# ---------- Build stage ----------
FROM node:24-bookworm-slim AS build
WORKDIR /app

# Build tools for native modules (faiss-node fallback if no prebuilt binary matches)
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ cmake git ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---------- Runtime stage ----------
FROM node:24-bookworm-slim AS runtime
WORKDIR /app

# Set to "true" to bundle Ollama for fully local RAG.
ARG INSTALL_OLLAMA=false

ENV NODE_ENV=production \
    PORT=3000 \
    TECHNOEDU_DB_PATH=/data/technoedu.db \
    RAG_VECTOR_STORE_PATH=/data/vectorstore \
    RAG_LOGS_DIR=/data/logs/rag \
    OLLAMA_MODELS=/data/ollama/models \
    RAG_OLLAMA_BASE_URL=http://127.0.0.1:11434

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl bash zstd \
  && rm -rf /var/lib/apt/lists/* \
  && if [ "$INSTALL_OLLAMA" = "true" ]; then curl -fsSL https://ollama.com/install.sh | sh; fi \
  && mkdir -p /data/ollama /data/vectorstore /data/logs/rag

# App runtime files (node_modules includes typescript, needed by RAG ingest scripts)
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/public/blogs ./public/blogs
COPY package.json package-lock.json ./
COPY server ./server
COPY scripts ./scripts
COPY src ./src

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# Persistent state is provided by a platform volume mounted at /data
# (Railway volumes / Docker -v technoedu-data:/data), not a Dockerfile VOLUME.
EXPOSE 3000

ENTRYPOINT ["docker-entrypoint.sh"]

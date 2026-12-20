#!/usr/bin/env bash
# Starts the TechnoEdu production server. When a local Ollama is available and
# configured, it also starts Ollama and pulls the required models.
# All persistent state lives under /data (mount a volume there).
set -euo pipefail

DATA_DIR="${TECHNOEDU_DATA_DIR:-/data}"
mkdir -p "$DATA_DIR/ollama" "$DATA_DIR/vectorstore" "$DATA_DIR/logs/rag"

export OLLAMA_MODELS="${OLLAMA_MODELS:-$DATA_DIR/ollama/models}"
export TECHNOEDU_DB_PATH="${TECHNOEDU_DB_PATH:-$DATA_DIR/technoedu.db}"
export RAG_VECTOR_STORE_PATH="${RAG_VECTOR_STORE_PATH:-$DATA_DIR/vectorstore}"
export RAG_LOGS_DIR="${RAG_LOGS_DIR:-$DATA_DIR/logs/rag}"
export RAG_OLLAMA_BASE_URL="${RAG_OLLAMA_BASE_URL:-http://127.0.0.1:11434}"

shared_api_base="${RAG_OPENAI_BASE_URL:-}"
shared_api_key="${RAG_OPENAI_API_KEY:-}"
external_embeddings=false
external_llm=false
if [ -n "${RAG_EMBEDDING_API_BASE_URL:-$shared_api_base}" ] && [ -n "${RAG_EMBEDDING_API_KEY:-$shared_api_key}" ]; then
  external_embeddings=true
fi
if [ -n "${RAG_LLM_API_BASE_URL:-$shared_api_base}" ] && [ -n "${RAG_LLM_API_KEY:-$shared_api_key}" ]; then
  external_llm=true
fi

available_mb() {
  df -Pk "$DATA_DIR" | awk 'NR==2 {print $4}'
}

# Pulls a model only when the volume has enough free space. This prevents a
# model download from filling the volume and breaking SQLite writes.
pull_model_if_space() {
  local model="$1"
  local required_mb="$2"

  if ollama show "$model" >/dev/null 2>&1; then
    return 0
  fi

  local free_mb
  free_mb="$(available_mb)"
  if [ "${free_mb:-0}" -lt "$required_mb" ]; then
    echo "[entrypoint] skipping $model: ${free_mb}MB free, ${required_mb}MB required (set a larger volume or use RAG_OPENAI_*)"
    return 0
  fi

  echo "[entrypoint] pulling model $model"
  ollama pull "$model" || echo "[entrypoint] failed to pull $model"
}

start_local_ollama() {
  echo "[entrypoint] starting Ollama (models: $OLLAMA_MODELS)"
  ollama serve > "$DATA_DIR/logs/ollama.log" 2>&1 &
  OLLAMA_PID=$!

  # Wait for the Ollama API to come up before starting the app.
  for _ in $(seq 1 60); do
    if curl -fsS http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done

  # Pull required models in the background on first boot so the web server can
  # start serving immediately. Pulled models are cached in the /data volume.
  (
    if [ "$external_embeddings" = "false" ]; then
      pull_model_if_space "${RAG_EMBEDDING_MODEL:-nomic-embed-text}" 500
    fi
    if [ "$external_llm" = "false" ]; then
      pull_model_if_space "${RAG_LLM_MODEL:-llama3.2:3b}" 3200
    fi
  ) >> "$DATA_DIR/logs/model-pull.log" 2>&1 &
}

cleanup() {
  if [ -n "${OLLAMA_PID:-}" ] && kill -0 "$OLLAMA_PID" 2>/dev/null; then
    kill "$OLLAMA_PID" 2>/dev/null || true
  fi
}
trap cleanup TERM INT EXIT

use_local_ollama=false
if [ "${OLLAMA_DISABLED:-false}" = "true" ]; then
  echo "[entrypoint] OLLAMA_DISABLED=true, not starting local Ollama"
elif ! command -v ollama >/dev/null 2>&1; then
  echo "[entrypoint] ollama binary not bundled; using external RAG provider"
elif [ "$external_embeddings" = "true" ] && [ "$external_llm" = "true" ]; then
  echo "[entrypoint] external LLM + embeddings configured, not starting local Ollama"
else
  case "$RAG_OLLAMA_BASE_URL" in
    http://127.0.0.1:11434|http://localhost:11434|http://127.0.0.1:11434/|http://localhost:11434/)
      use_local_ollama=true
      ;;
    *)
      echo "[entrypoint] using external Ollama at $RAG_OLLAMA_BASE_URL"
      ;;
  esac
fi

if [ "$use_local_ollama" = "true" ]; then
  start_local_ollama
fi

if [ "$external_embeddings" = "false" ] && [ "$use_local_ollama" = "false" ] && [ "${OLLAMA_DISABLED:-false}" != "true" ]; then
  echo "[entrypoint] warning: no local Ollama and no external embeddings configured; ingestion will fail"
fi
if [ "$external_llm" = "false" ] && [ "$use_local_ollama" = "false" ] && [ "${OLLAMA_DISABLED:-false}" != "true" ]; then
  echo "[entrypoint] warning: no local Ollama and no external LLM configured; generation will fail"
fi

echo "[entrypoint] starting TechnoEdu on port ${PORT:-3000}"
exec node server/prodServer.mjs

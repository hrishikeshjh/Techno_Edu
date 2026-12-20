#!/usr/bin/env bash
# Starts Ollama (for RAG) and the TechnoEdu production server in one container.
# All persistent state lives under /data (mount a volume there).
set -euo pipefail

DATA_DIR="${TECHNOEDU_DATA_DIR:-/data}"
mkdir -p "$DATA_DIR/ollama" "$DATA_DIR/vectorstore" "$DATA_DIR/logs/rag"

export OLLAMA_MODELS="${OLLAMA_MODELS:-$DATA_DIR/ollama/models}"
export TECHNOEDU_DB_PATH="${TECHNOEDU_DB_PATH:-$DATA_DIR/technoedu.db}"
export RAG_VECTOR_STORE_PATH="${RAG_VECTOR_STORE_PATH:-$DATA_DIR/vectorstore}"
export RAG_LOGS_DIR="${RAG_LOGS_DIR:-$DATA_DIR/logs/rag}"
export RAG_OLLAMA_BASE_URL="${RAG_OLLAMA_BASE_URL:-http://127.0.0.1:11434}"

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
    for model in "${RAG_EMBEDDING_MODEL:-nomic-embed-text}" "${RAG_LLM_MODEL:-llama3.2:3b}"; do
      if ! ollama show "$model" >/dev/null 2>&1; then
        echo "[entrypoint] pulling model $model"
        ollama pull "$model" || echo "[entrypoint] failed to pull $model"
      fi
    done
  ) >> "$DATA_DIR/logs/model-pull.log" 2>&1 &
}

cleanup() {
  if [ -n "${OLLAMA_PID:-}" ] && kill -0 "$OLLAMA_PID" 2>/dev/null; then
    kill "$OLLAMA_PID" 2>/dev/null || true
  fi
}
trap cleanup TERM INT EXIT

# Only start the bundled Ollama when we are not pointed at an external one.
case "$RAG_OLLAMA_BASE_URL" in
  http://127.0.0.1:11434|http://localhost:11434|http://127.0.0.1:11434/|http://localhost:11434/)
    start_local_ollama
    ;;
  *)
    echo "[entrypoint] using external Ollama at $RAG_OLLAMA_BASE_URL"
    ;;
esac

echo "[entrypoint] starting TechnoEdu on port ${PORT:-3000}"
exec node server/prodServer.mjs

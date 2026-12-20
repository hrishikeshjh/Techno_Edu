# Production Deployment Guide (Prototype → Production)

TechnoEdu is a **stateful** app:

- SQLite database (`node:sqlite`) on local disk
- Local FAISS / SQLite vector store under `/data/vectorstore`
- RAG generation + embeddings via **either**:
  - an OpenAI-compatible API (Gemini, Groq + local embeddings, OpenRouter, vLLM, ...), **or**
  - a local **Ollama** instance (`nomic-embed-text` + `llama3.2:3b`)
- Custom Node server (`server/prodServer.mjs`) serving `dist/` + `/api/*`

Because of this it **cannot run on Vercel** as-is: serverless functions have an
ephemeral `/tmp` (accounts/sessions vanish), a read-only filesystem, and no
long-running Ollama process. Use a persistent container host with a volume.

## Which RAG mode fits your host?

| Host resources | Recommended RAG mode |
| --- | --- |
| ≤ 1 GB RAM and/or 0.5 GB volume (e.g. Railway Hobby trial limits) | **External OpenAI-compatible API** (`RAG_OPENAI_*`). Local `llama3.2:3b` needs ~2.5 GB RAM and the models need ~3 GB disk, so it cannot fit. |
| ≥ 4 GB RAM and ≥ 5 GB volume (VPS / upgraded Railway) | Either external API (cheaper/faster) or local Ollama (`INSTALL_OLLAMA=true`). |

The container image ships **without Ollama by default**. Pass
`--build-arg INSTALL_OLLAMA=true` (or use `docker-compose.yml`) to bundle it.

## Recommended: Railway (Docker + Volume)

The repository ships:

- `Dockerfile` + `docker-entrypoint.sh` — builds the app, starts the Node server, and (if bundled/configured) Ollama with safe disk-space checks.
- `railway.json` — builder + healthcheck.
- `docker-compose.yml` — local/VPS alternative with Ollama enabled.

### Deploy steps

1. Push the repo to GitHub (`hrishikeshjh/technoedu`).
2. Railway → **New Project** → **Deploy from GitHub repo** → `technoedu`.
3. Service → **Settings → Volumes → Add Volume**, mount path **`/data`**.
4. **Networking → Generate Domain**. Copy the URL, e.g.
   `https://technoedu-production.up.railway.app`.
5. Add env vars below under **Variables**.
6. Deploy. Check `GET https://<domain>/api/auth/config` returns `200`.
7. To populate RAG, run the ingest commands in the service shell (see below).

### Environment variables

```env
NODE_ENV=production
APP_URL=https://<your-domain>
VITE_APP_URL=https://<your-domain>
AUTH_SESSION_SECRET=<64-char hex>
GOOGLE_CLIENT_ID=<google web client id>
VITE_GOOGLE_CLIENT_ID=<same>
EMAIL_PROVIDER_API_KEY=re_...
EMAIL_FROM=TechnoEdu <no-reply@your-domain>
CLOUDFLARE_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET_NAME=technoedu-blogs
R2_PUBLIC_URL=https://pub-....r2.dev
VITE_R2_PUBLIC_URL=https://pub-....r2.dev
VITE_R2_BLOGS_BASE_URL=https://pub-....r2.dev

# RAG — external OpenAI-compatible provider (no Ollama required)
RAG_OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
RAG_OPENAI_API_KEY=<Gemini API key>
RAG_LLM_API_MODEL=gemini-3.5-flash-lite
RAG_EMBEDDING_API_MODEL=gemini-embedding-001
# Gemini free tier allows 100 embedding inputs/minute. Keep ingestion below it.
RAG_EMBEDDING_API_MAX_INPUTS_PER_MINUTE=90
OLLAMA_DISABLED=true

# RAG — local Ollama alternative (only on hosts with >= 4 GB RAM / 5 GB volume)
# RAG_LLM_MODEL=llama3.2:3b
# RAG_EMBEDDING_MODEL=nomic-embed-text
# RAG_OLLAMA_BASE_URL=http://127.0.0.1:11434

# Image defaults (usually no need to set):
# TECHNOEDU_DB_PATH=/data/technoedu.db
# RAG_VECTOR_STORE_PATH=/data/vectorstore
# RAG_LOGS_DIR=/data/logs/rag
# YOUTUBE_API_KEY=...
```

> Production startup **fails fast** if `AUTH_SESSION_SECRET` (valid 64-hex),
> `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM` or `APP_URL` is missing/invalid.

### Where to get each value

| Variable | Where to get it |
| --- | --- |
| `APP_URL`, `VITE_APP_URL` | Public HTTPS origin of the **Node server** (Railway domain or your own subdomain). No trailing slash. |
| `EMAIL_PROVIDER_API_KEY` | <https://resend.com> → **API Keys → Create API Key** (Sending access) → `re_...`. The server calls `https://api.resend.com/emails`. |
| `EMAIL_FROM` | Resend → **Domains** → verified domain → `TechnoEdu <no-reply@yourdomain>`. `onboarding@resend.dev` only delivers to your Resend account email. |
| `AUTH_SESSION_SECRET` | `openssl rand -hex 32`. Server-only. |
| `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID` | Google Cloud Console → **APIs & Services → Credentials → OAuth 2.0 Web Client**. Add `APP_URL` under **Authorized JavaScript origins**. |
| `RAG_OPENAI_API_KEY` | <https://aistudio.google.com/apikey> → **Create API key** (free tier). Or Groq/OpenRouter/vLLM key. |
| `RAG_LLM_API_MODEL`, `RAG_EMBEDDING_API_MODEL` | Model IDs supported by your provider. For Gemini OpenAI-compat: chat `gemini-3.5-flash-lite`, embeddings `gemini-embedding-001`. Check available IDs with `GET <RAG_OPENAI_BASE_URL>/models`. |
| `RAG_EMBEDDING_API_MAX_INPUTS_PER_MINUTE` | Client-side throttle for embedding ingestion (default `90`, safe for Gemini's free 100/min limit). Raise on paid plans. |
| `CLOUDFLARE_ACCOUNT_ID`, `R2_*` | Cloudflare Dashboard → **R2 Object Storage** → Account ID; **Manage R2 API Tokens → Create API Token** (Object Read & Write, scoped to bucket). Rotate any previously committed keys. |
| `R2_BUCKET_NAME`, `R2_PUBLIC_URL`, `VITE_R2_*` | Bucket name and public `https://pub-....r2.dev` URL from bucket Settings. |

## Other hosts

- **Fly.io / Render / any Docker host:** the same `Dockerfile` works. Mount a
  volume at `/data`, expose port `3000` (or set `PORT`), set the env vars above.
- **VPS (Hetzner CX22, ~€5/mo):** `docker compose up -d --build` (installs
  Ollama), put Caddy/Nginx in front for HTTPS. Set `RAG_OPENAI_*` if you prefer
  not to run local models.

## RAG data on a fresh deployment

`data/*.db` and `data/vectorstore/` are gitignored, so a new deployment starts
with an empty database and empty RAG index. Everything outside RAG works
immediately. Populate the knowledge base from the service shell:

```bash
npm run rag:ingest:materials    # study materials from src/data
npm run rag:ingest:exams        # exams from src/data
npm run rag:ingest:roadmaps     # roadmap notes/quizzes from src/data
npm run rag:ingest:directory    # PDF catalog metadata from src/data/subjectPdfDirectory.json
```

`npm run rag:ingest:pdfs` reads the source PDFs from `public/materials/`
(large, not copied into the runtime image). Skip it for the prototype or copy
the folder into the container first.

## Post-deploy verification checklist

1. `GET https://<domain>/api/auth/config` → `200` with `googleClientId` and
   `emailVerificationRequired: true`.
2. Sign up with a real inbox → receive 6-digit code → verify → onboarding.
3. Log out, log back in; DevTools → Application → Cookies shows
   `__Host-technoedu_token`, `HttpOnly`, `Secure`, `SameSite=Lax`.
4. Forgot password → email link on your production domain → reset → old
   password rejected, new one works.
5. Sign in with Google from the production origin.
6. Sign in, then `GET https://<domain>/api/rag/status` → `ollama.reachable: true`
   and both models available (in external mode, `provider: "openai-compatible"`).
7. Rotate any leaked Cloudflare R2 token and confirm blog sync works.

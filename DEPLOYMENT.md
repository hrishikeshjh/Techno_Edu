# Production Deployment Guide (Prototype → Production)

TechnoEdu is a **stateful** app:

- SQLite database (`node:sqlite`) on local disk
- Local FAISS / SQLite vector store under `data/vectorstore`
- Local **Ollama** for embeddings (`nomic-embed-text`) and generation (`llama3.2:3b`)
- Custom Node server (`server/prodServer.mjs`) serving `dist/` + `/api/*`

Because of this it **cannot run on Vercel** as-is: serverless functions have an
ephemeral `/tmp` (accounts/sessions vanish), a read-only filesystem, and no
long-running Ollama process. Use a persistent container host with a volume.

## Recommended: Railway (Docker + Volume)

Simplest managed option: GitHub deploys, automatic HTTPS, persistent volume, env
var UI. The repo ships a `Dockerfile` that runs the Node server **and** Ollama in
one container, with all state on a volume mounted at `/data`.

**Resources:** at least **4 GB RAM / 2 vCPU** (`llama3.2:3b` ≈ 2.5 GB + embeddings
+ Node + FAISS) and a **5–10 GB volume** (Ollama models + DB + logs).

1. Push the repo to GitHub (already at `hrishikeshjh/technoedu`).
2. Go to <https://railway.com> → **New Project** → **Deploy from GitHub repo** →
   select the repo. Railway detects `Dockerfile` / `railway.json` automatically.
3. Open the service → **Settings → Volumes → Add Volume**, mount path **`/data`**.
4. **Settings → Networking → Generate Domain** (or attach a custom domain).
   Copy the URL, e.g. `https://technoedu-production.up.railway.app`.
5. Add the environment variables below under **Variables**.
6. Deploy. First boot downloads the two Ollama models into `/data/ollama/models`
   in the background (watch `Deploy Logs`); the app is already reachable while
   they download. RAG features start working once the pull finishes.
7. Run the post-deploy checks at the bottom.

### Other hosts
- **Fly.io / Render / any Docker host:** the same `Dockerfile` works. Mount a
  volume at `/data`, expose port `3000` (or set `PORT`), set the env vars below.
  `docker-compose.yml` is included for a VPS (`docker compose up -d --build`,
  put Caddy/Nginx in front for HTTPS). A ~€4–5/mo Hetzner CX22 (2 vCPU / 4 GB)
  is the cheapest place to run Ollama.

## Where to get every environment variable

| Variable | Where to get it |
| --- | --- |
| `APP_URL`, `VITE_APP_URL` | Same value, both. Your public HTTPS origin. No custom domain yet? Use the host URL (`https://<app>.up.railway.app`). Custom domain from Cloudflare Registrar / Namecheap (~₹800/yr), then point DNS to the host. No trailing slash. |
| `EMAIL_PROVIDER_API_KEY` | <https://resend.com> → sign up (free: 3,000 emails/mo) → **API Keys → Create API Key** (Sending access) → copy `re_...`. The server calls `https://api.resend.com/emails` directly, so it must be Resend. |
| `EMAIL_FROM` | Resend → **Domains → Add Domain** → add the DNS records (SPF/DKIM) it shows → wait for **Verified** → use `TechnoEdu <no-reply@yourdomain.com>`. Without a domain, `onboarding@resend.dev` only delivers to your own Resend signup email (testing only). |
| `AUTH_SESSION_SECRET` | Already generated in local `.env` (64-char hex). Keep the same value or generate a new one with `openssl rand -hex 32`. Server-only — never prefix with `VITE_`. |
| `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID` | Already in local `.env`. From <https://console.cloud.google.com> → **APIs & Services → Credentials → OAuth 2.0 Client IDs → your Web client**. Same value for both. |
| Google production origin | In the same OAuth client → **Authorized JavaScript origins → Add URI** → your `APP_URL` origin (e.g. `https://technoedu-production.up.railway.app`, scheme + host only, no path). Otherwise the Google button fails with origin mismatch. |
| `CLOUDFLARE_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Cloudflare Dashboard → **R2 Object Storage** (Account ID visible there) → **Manage R2 API Tokens → Create API Token** (Object Read & Write, scoped to the bucket). **Rotate the old token** — previous credentials are in git history. |
| `R2_BUCKET_NAME`, `R2_PUBLIC_URL`, `VITE_R2_PUBLIC_URL`, `VITE_R2_BLOGS_BASE_URL` | Bucket name and its public `https://pub-....r2.dev` URL from the R2 bucket Settings. |

### Variables to set on the host

```env
NODE_ENV=production
PORT=3000                         # Railway injects PORT automatically; harmless to omit there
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
# Optional (image defaults already point here):
# TECHNOEDU_DB_PATH=/data/technoedu.db
# RAG_VECTOR_STORE_PATH=/data/vectorstore
# RAG_OLLAMA_BASE_URL=http://127.0.0.1:11434
# YOUTUBE_API_KEY=...
```

> Production startup now **fails fast** if `AUTH_SESSION_SECRET` (valid 64-hex),
> `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM`, or `APP_URL` is missing/invalid.

## RAG data on a fresh deployment

`data/*.db` and `data/vectorstore/` are gitignored, so a new deployment starts
with an empty database and empty RAG index. Everything outside RAG works
immediately. To populate the knowledge base, run the ingest inside the host:

```bash
# Railway: service → ⋮ → Railway Shell / or `railway run` CLI; Docker Compose: docker compose exec technoedu ...
npm run rag:ingest:materials    # study materials from src/data
npm run rag:ingest:exams        # exams from src/data
npm run rag:ingest:roadmaps     # roadmap notes/quizzes from src/data
npm run rag:ingest:directory    # PDF catalog metadata from src/data/subjectPdfDirectory.json
```

`npm run rag:ingest:pdfs` needs `public/materials/` PDFs, which are not copied
into the runtime image (they are served via `dist/materials`). Skip it for the
prototype or mount/copy that folder into the container first.

## Post-deploy verification checklist

1. `GET https://<domain>/api/auth/config` → `200` with `googleClientId` and
   `emailVerificationRequired: true`.
2. Sign up with a real inbox → receive 6-digit code → verify → land on onboarding.
3. Log out, log back in; in DevTools → Application → Cookies the session cookie
   is `__Host-technoedu_token`, `HttpOnly`, `Secure`, `SameSite=Lax`.
4. Forgot password → email arrives with a link on your production domain → reset
   → old password rejected, new one works.
5. Sign in with Google → works from the production origin.
6. `GET https://<domain>/api/rag/health` → Ollama + vector store status OK after
   the model pull finishes.
7. Rotate the leaked Cloudflare R2 token and confirm blog sync still works.

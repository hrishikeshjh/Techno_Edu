# Techno Wallah — Final Deployment

Production: https://technowalla.vercel.app (Vercel project `technoedu`,
auto-deploys from `main`).

## Architecture

- **Frontend**: Vite SPA on Vercel.
- **API**: Vercel Functions. `api/[...slug].js` serves every `/api/*` route
  except `/api/blogs` (its own edge function in `api/blogs.ts`).
  ⚠️ The handler file must keep the `.js` extension — an earlier
  `api/[...slug].mjs` was silently not deployed as a function, so
  `/api/auth/*` fell through to the SPA rewrite (GET returned HTML,
  POST signup returned HTTP 405).
- **Database**: hosted libSQL/Turso when `TURSO_DATABASE_URL` +
  `TURSO_AUTH_TOKEN` are set, so users/sessions/courses persist across
  serverless instances. Without them the API falls back to a local SQLite
  file (`data/technoedu.db`, or ephemeral `/tmp` on Vercel) — fine for
  dev/tests, **not** for production accounts.
- **RAG** (FAISS + Ollama) is local-only and does **not** run on Vercel
  serverless. It needs a persistent host later; `/api/rag/*` will not work
  in production until then. Nothing about RAG is faked in this setup.

## One-time setup (project owner)

1. **Create the Turso database** (free tier is enough):
   - Sign up at https://turso.tech (GitHub login works), or use the CLI:
     `turso db create technoedu`
   - `turso db show technoedu --url` → `TURSO_DATABASE_URL` (`libsql://…`)
   - `turso db tokens create technoedu` → `TURSO_AUTH_TOKEN`
   - Schema and seed courses are created automatically on first API request.
2. **Set env vars in Vercel** (Project → Settings → Environment Variables,
   Production + Preview). Never paste secret values into chat or commits:
   - `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` (from step 1)
   - `APP_URL=https://technowalla.vercel.app`
   - `VITE_APP_URL=https://technowalla.vercel.app`
   - `VITE_GOOGLE_CLIENT_ID` (same value as the existing `GOOGLE_CLIENT_ID`)
   - `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM` (Resend; enables verification
     codes and password-reset email — without them signup auto-verifies)
   - `VITE_R2_PUBLIC_URL`, `VITE_R2_BLOGS_BASE_URL` (public R2 CDN URL)
   - Already present: `AUTH_SESSION_SECRET`, `GOOGLE_CLIENT_ID`,
     `CLOUDFLARE_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`,
     `R2_BUCKET_NAME`, `R2_PUBLIC_URL`, `PORT`.
   - `VITE_*` variables are baked in at build time: after adding/changing
     them you must redeploy for the frontend to pick them up.
3. **Rotate the exposed R2 keys**: hardcoded R2 credential fallbacks were
   removed from `api/blogs.ts` and `functions/api/blogs.ts`, but they were
   committed to a public repo, so treat those keys as compromised. Create a
   new R2 API token in Cloudflare, update `R2_ACCESS_KEY_ID` /
   `R2_SECRET_ACCESS_KEY` in Vercel, then revoke the old token.
4. **Rotate `AUTH_SESSION_SECRET`** with the final production deploy (fresh
   64-char random hex in Vercel, then redeploy). This forces a global
   re-login and invalidates any session minted before the verify-email
   takeover fix.
5. Merge to `main`, wait for the production deployment to be READY, then
   verify: homepage loads, `GET /api/auth/me` returns JSON `401` (not HTML),
   and signup/login work with a throwaway account you delete afterwards.

## Local development

```bash
npm ci
npm run dev        # Vite + API middleware, local SQLite, no Turso needed
npm run build
npm test           # frontend unit tests
npm run test:auth  # auth + libSQL-path tests
npm run test:rag   # needs local Ollama for 3 of the tests
```

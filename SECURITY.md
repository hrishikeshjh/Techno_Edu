# Security Policy

## Built-In Security Controls

TechnoEdu enforces the following controls by default in production (`NODE_ENV=production`):

- **Password hashing:** `PBKDF2-SHA512` (`100,000` rounds + 16-byte random salt), verified with `crypto.timingSafeEqual`.
- **Session & OTP storage:** Opaque tokens and 6-digit email verification codes are hashed with `HMAC-SHA256` keyed by `AUTH_SESSION_SECRET`.
- **Hardened cookies:** `__Host-technoedu_token` with `HttpOnly`, `Secure`, `SameSite=Lax`, and `Path=/`; token rotation on `/api/auth/refresh` with a 90-day absolute cap.
- **CSRF & CORS:** Strict origin allowlist (`APP_URL`, same `Host`, localhost only outside production); cross-origin mutations rejected with `403`.
- **Headers:** `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`.
- **Abuse & input protection:** 1 MB JSON body cap (`413`), per-IP rate limiting on auth routes (`429`), secret redaction in `/api/rag/status` and `/api/auth/config`, and strict server-side enrollment (`403`) + admin RBAC checks.
- **Fail-fast env checks:** Production refuses to start without a 64-char hex `AUTH_SESSION_SECRET`, email provider credentials, and `APP_URL`.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report privately to the maintainer with:
- A clear description of the issue and affected endpoint/component
- Steps to reproduce or a minimal proof of concept
- Potential impact

Rotate any accidentally committed or shared credentials (`RAG_OPENAI_API_KEY`, `EMAIL_PROVIDER_API_KEY`, `AUTH_SESSION_SECRET`, R2 tokens) immediately in both your hosting provider and local `.env`.

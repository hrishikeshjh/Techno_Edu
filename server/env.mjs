import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

let envLoaded = false;

/**
 * Loads .env and .env.local into process.env without overwriting existing variables.
 */
export function loadEnvFiles() {
  if (envLoaded) return;
  envLoaded = true;
  // Tests and containerized deployments that inject env vars directly can
  // skip reading local files so a developer's .env never leaks into them.
  if (process.env.TECHNOEDU_SKIP_ENV_FILES === '1') return;

  for (const filename of ['.env', '.env.local']) {
    const envPath = path.join(ROOT_DIR, filename);
    if (!fs.existsSync(envPath)) continue;

    const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  }
}

const PLACEHOLDER_MARKERS = [
  'your_',
  'replace_with_',
  'example',
  'xxxxxxxx',
];

export function isPlaceholderValue(val) {
  if (!val || typeof val !== 'string') return true;
  const trimmed = val.trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  return PLACEHOLDER_MARKERS.some((marker) => lower.startsWith(marker) || lower.includes('xxxxxxxxxxxxxxxx'));
}

export function getConfiguredGoogleClientId() {
  const id = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  if (isPlaceholderValue(id)) return null;
  return id;
}

export function isEmailProviderConfigured() {
  const apiKey = (process.env.EMAIL_PROVIDER_API_KEY || '').trim();
  const from = (process.env.EMAIL_FROM || '').trim();
  return !isPlaceholderValue(apiKey) && !isPlaceholderValue(from);
}

/**
 * Returns normalized lowercase emails listed in ADMIN_EMAILS (comma-separated).
 */
export function getConfiguredAdminEmails() {
  return (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isConfiguredAdminEmail(email) {
  if (!email || typeof email !== 'string') return false;
  return getConfiguredAdminEmails().includes(email.trim().toLowerCase());
}

/**
 * Validates required environment variables at startup without printing any secret values.
 */
export function validateStartupEnv() {
  loadEnvFiles();

  const isProd = process.env.NODE_ENV === 'production';
  const missingRequired = [];
  const missingOptional = [];

  if (isProd) {
    // A production signup without an email provider would silently auto-verify
    // addresses (anyone could claim someone else's email), and password reset
    // links would never be delivered. Make both hard requirements instead.
    const secret = (process.env.AUTH_SESSION_SECRET || '').trim();
    if (isPlaceholderValue(secret) || !/^[0-9a-f]{64}$/i.test(secret)) {
      missingRequired.push('AUTH_SESSION_SECRET (must be a 64-character random hex string; generate with `openssl rand -hex 32`)');
    }
    if (!isEmailProviderConfigured()) {
      missingRequired.push('EMAIL_PROVIDER_API_KEY / EMAIL_FROM (required in production to verify emails and send password reset links)');
    }
    const appUrl = (process.env.APP_URL || process.env.VITE_APP_URL || '').trim();
    if (!appUrl) {
      missingRequired.push('APP_URL (public https URL used in password reset links, e.g. https://yourdomain.com)');
    }
  } else if (isPlaceholderValue(process.env.AUTH_SESSION_SECRET)) {
    missingOptional.push('AUTH_SESSION_SECRET (using ephemeral dev secret; set a 64-char hex secret for production)');
  }

  if (!getConfiguredGoogleClientId()) {
    missingOptional.push('GOOGLE_CLIENT_ID / VITE_GOOGLE_CLIENT_ID (Google OAuth Sign-In disabled until configured)');
  }

  if (!isEmailProviderConfigured()) {
    missingOptional.push('EMAIL_PROVIDER_API_KEY / EMAIL_FROM (email verification & password recovery emails disabled in local mode)');
  }

  if (missingRequired.length > 0) {
    const msg = `[TechnoEdu Startup Error] Missing required environment variables: ${missingRequired.join(', ')}. Check .env.example for setup instructions.`;
    console.error(msg);
    throw new Error(msg);
  }

  if (missingOptional.length > 0 && !process.env.TECHNOEDU_SUPPRESS_ENV_WARNINGS) {
    console.warn(`[TechnoEdu Env Notice] Optional services not configured:\n  - ${missingOptional.join('\n  - ')}`);
  }

  return {
    valid: true,
    missingRequired,
    missingOptional,
    googleOAuthEnabled: Boolean(getConfiguredGoogleClientId()),
    emailProviderEnabled: isEmailProviderConfigured(),
  };
}

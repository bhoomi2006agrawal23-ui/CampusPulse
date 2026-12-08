import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const PLACEHOLDER_VALUES = new Set([
  'replace_with_a_random_secret',
  'changeme',
  'secret',
]);

let ephemeralDevJwtSecret: string | null = null;

function getJwtAccessSecret(env: NodeJS.ProcessEnv): string {
  const configured = env.JWT_ACCESS_SECRET?.trim();
  if (configured && !PLACEHOLDER_VALUES.has(configured.toLowerCase())) {
    return configured;
  }

  if (env.NODE_ENV === 'production') {
    return '';
  }

  if (!ephemeralDevJwtSecret) {
    ephemeralDevJwtSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralDevJwtSecret;
}

export function resolveTrustProxy(env: NodeJS.ProcessEnv = process.env): number | false {
  const raw = env.TRUST_PROXY_HOPS?.trim().toLowerCase();
  if (raw === 'false' || raw === '0') {
    return false;
  }
  if (raw !== undefined && raw !== '') {
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
      throw new Error('[CampusPulse Config] TRUST_PROXY_HOPS must be a positive integer (1-5) or false/0.');
    }
    // Bound trusted hops to prevent trusting arbitrary client-forged proxy chains
    return Math.min(parsed, 5);
  }

  const isHostedProxy =
    env.NODE_ENV === 'production' ||
    Boolean(env.RENDER || env.K_SERVICE || env.VERCEL);

  return isHostedProxy ? 1 : false;
}

export function validateEnvironment(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV !== 'production') {
    return;
  }

  const missing: string[] = [];
  const mongoUri = env.MONGODB_URI?.trim();
  const jwtSecret = env.JWT_ACCESS_SECRET?.trim();

  if (!mongoUri || mongoUri.includes('<username>') || mongoUri.includes('<password>')) {
    missing.push('MONGODB_URI');
  }

  if (!jwtSecret || PLACEHOLDER_VALUES.has(jwtSecret.toLowerCase())) {
    missing.push('JWT_ACCESS_SECRET');
  }

  if (missing.length > 0) {
    throw new Error(
      `[CampusPulse Config] Missing or placeholder required production environment variable(s): ${missing.join(', ')}`
    );
  }
}

// Fail fast at startup if running in production without required environment configuration
validateEnvironment(process.env);

export const config = {
  NODE_ENV: process.env.NODE_ENV || 'development',

  PORT: Number(process.env.PORT) || 3000,

  MONGODB_URI: process.env.MONGODB_URI?.trim() || '',

  JWT_ACCESS_SECRET: getJwtAccessSecret(process.env),

  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '15m',

  REFRESH_TOKEN_EXPIRES_DAYS: parseInt(
    process.env.REFRESH_TOKEN_EXPIRES_DAYS || '7',
    10
  ),

  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:3000',

  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',

  IMGBB_API_KEY: process.env.IMGBB_API_KEY || '',

  COOKIE_DOMAIN: process.env.COOKIE_DOMAIN || undefined,

  TRUST_PROXY: resolveTrustProxy(process.env),

  IS_PRODUCTION: process.env.NODE_ENV === 'production',
};

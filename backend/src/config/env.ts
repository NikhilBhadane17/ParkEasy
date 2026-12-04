import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  appUrl: string;
  corsOrigins: string[];
  jwtAccessSecret: string;
  cookieSecret: string;
  paymentWebhookSecret: string;
  storageDriver: 'sqlite' | 'mongodb';
  sqlitePath: string;
  mongodbUri: string;
  redisUrl: string;
  holdTtlMinutes: number;
  platformFeeInr: number;
  gstRate: number;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
}

function parseNumber(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function loadConfig(): AppConfig {
  const nodeEnv = (process.env.NODE_ENV as AppConfig['nodeEnv']) || 'development';
  const jwtAccessSecret = process.env.JWT_ACCESS_SECRET || 'dev-only-parkease-access-secret-key-2026';
  const cookieSecret = process.env.COOKIE_SECRET || 'dev-only-parkease-cookie-secret-key-2026';
  const paymentWebhookSecret =
    process.env.PAYMENT_WEBHOOK_SECRET || 'dev-only-parkease-webhook-secret-key-2026';

  if (nodeEnv === 'production') {
    if (!process.env.JWT_ACCESS_SECRET || !process.env.PAYMENT_WEBHOOK_SECRET) {
      throw new Error('JWT_ACCESS_SECRET and PAYMENT_WEBHOOK_SECRET must be set in production.');
    }
  }

  const appUrl = process.env.APP_URL || 'http://localhost:3000';
  const corsRaw = process.env.CORS_ORIGINS || `${appUrl},http://localhost:3000,http://127.0.0.1:3000`;

  return {
    nodeEnv,
    port: parseNumber(process.env.PORT, 4000),
    appUrl,
    corsOrigins: corsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    jwtAccessSecret,
    cookieSecret,
    paymentWebhookSecret,
    storageDriver: process.env.STORAGE_DRIVER === 'mongodb' ? 'mongodb' : 'sqlite',
    sqlitePath: process.env.SQLITE_PATH || path.resolve(process.cwd(), 'backend/data/parkease.sqlite'),
    mongodbUri: process.env.MONGODB_URI || '',
    redisUrl: process.env.REDIS_URL || '',
    holdTtlMinutes: parseNumber(process.env.HOLD_TTL_MINUTES, 10),
    platformFeeInr: parseNumber(process.env.PLATFORM_FEE_INR, 15),
    gstRate: parseNumber(process.env.GST_RATE, 0.18),
    accessTokenTtlSeconds: 15 * 60,
    refreshTokenTtlDays: 7,
  };
}

export const config = loadConfig();

import path from 'node:path';
import fs from 'node:fs';

export function getConfig() {
  const rootDir = path.resolve(__dirname, '../../..');
  const storageDir = process.env.STORAGE_DIR
    ? path.resolve(process.env.STORAGE_DIR)
    : path.join(rootDir, 'storage');

  const artifactsDir = path.join(storageDir, 'artifacts');
  const uploadsDir = path.join(storageDir, 'uploads');

  fs.mkdirSync(artifactsDir, { recursive: true });
  fs.mkdirSync(uploadsDir, { recursive: true });

  const dbUrl = process.env.DATABASE_URL || `sqlite://${path.join(storageDir, 'aua.db')}`;
  const isProd = process.env.NODE_ENV === 'production';

  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    isProd,
    apiPort: Number(process.env.API_PORT || 4400),
    apiBaseUrl: process.env.API_BASE_URL || 'http://localhost:4400',
    webBaseUrl: process.env.WEB_BASE_URL || 'http://localhost:4300',
    dbUrl,
    storageDir,
    artifactsDir,
    uploadsDir,
    sessionSecret:
      process.env.SESSION_SECRET ||
      'dev-only-session-hmac-secret-rotate-in-production-0123456789abcdef',
    vaultMasterKeyHex:
      process.env.VAULT_MASTER_KEY ||
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    vaultKeyVersion: Number(process.env.VAULT_KEY_VERSION || 1),
    allowLocalhostTargets: !isProd && process.env.ALLOW_LOCALHOST_TARGETS === 'true',
    workerId: process.env.WORKER_ID || `worker-${process.pid}`,
    workerConcurrency: Math.max(1, Number(process.env.WORKER_CONCURRENCY || 2)),
    workerPollIntervalMs: Math.max(300, Number(process.env.WORKER_POLL_INTERVAL_MS || 1200)),
    workerJobTimeoutMs: Math.max(15000, Number(process.env.WORKER_JOB_TIMEOUT_MS || 180000)),
    embeddedWorker: process.env.EMBEDDED_WORKER !== 'false',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModelFast: process.env.GEMINI_MODEL_FAST || 'gemini-2.5-flash',
    geminiModelDeep: process.env.GEMINI_MODEL_DEEP || 'gemini-2.5-pro',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    aiMaxCostPerAuditUsd: Number(process.env.AI_MAX_COST_PER_AUDIT_USD || 0.5),
    githubApiBase: process.env.GITHUB_API_BASE || 'https://api.github.com',
    githubDefaultToken: process.env.GITHUB_DEFAULT_TOKEN || '',
    smtpHost: process.env.SMTP_HOST || '',
    smtpPort: Number(process.env.SMTP_PORT || 587),
    smtpSecure: process.env.SMTP_SECURE === 'true',
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || '',
    smtpFrom: process.env.SMTP_FROM || 'AI Universal Auditor <no-reply@ai-universal-auditor.example>'
  };
}

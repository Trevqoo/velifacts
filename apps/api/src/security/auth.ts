import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { MemberRole } from '@aua/shared';
import { getDb } from '../db/adapter';
import { randomId, sha256Hex } from './crypto-vault';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function generateTotpSecret(): string {
  const bytes = crypto.randomBytes(20);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(base32: string): Buffer {
  const clean = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function computeTotpCode(secretBase32: string, timestampMs = Date.now()): string {
  const key = decodeBase32(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secretBase32: string, code: string, nowMs = Date.now()): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  for (const offset of [-1, 0, 1]) {
    const candidate = computeTotpCode(secretBase32, nowMs + offset * 30_000);
    if (crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(code))) {
      return true;
    }
  }
  return false;
}

export function buildOtpAuthUri(email: string, secret: string): string {
  const issuer = encodeURIComponent('AI Universal Auditor');
  const account = encodeURIComponent(email);
  return `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

export interface AuthContext {
  sessionId: string;
  userId: string;
  email: string;
  fullName: string;
  preferredLocale: 'en' | 'fr' | 'de';
  themePreference: 'light' | 'dark';
  mfaEnabled: boolean;
  isPlatformAdmin: boolean;
  onboardingCompleted: boolean;
  tenantId: string;
  tenantName: string;
  planTier: string;
  role: MemberRole;
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}

const ROLE_WEIGHT: Record<MemberRole, number> = {
  viewer: 10,
  developer: 20,
  auditor: 30,
  admin: 40,
  owner: 50
};

export function hasMinimumRole(actual: MemberRole, minimum: MemberRole): boolean {
  return (ROLE_WEIGHT[actual] || 0) >= (ROLE_WEIGHT[minimum] || 0);
}

export async function createSession(params: {
  userId: string;
  tenantId: string;
  mfaVerified: boolean;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{ rawToken: string; expiresAt: string }> {
  const db = await getDb();
  const rawToken = `aua_sess_${crypto.randomBytes(32).toString('hex')}`;
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  await db.execute(
    `INSERT INTO sessions (id, user_id, tenant_id, token_hash, mfa_verified, ip_address, user_agent, expires_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      randomId('sess'),
      params.userId,
      params.tenantId,
      tokenHash,
      params.mfaVerified,
      params.ipAddress || null,
      params.userAgent || null,
      expires.toISOString(),
      now.toISOString()
    ]
  );

  return { rawToken, expiresAt: expires.toISOString() };
}

export async function resolveAuthFromToken(rawToken: string): Promise<AuthContext | null> {
  if (!rawToken) return null;
  const db = await getDb();
  const tokenHash = sha256Hex(rawToken);
  const row = await db.queryOne<Record<string, any>>(
    `SELECT
       s.id AS session_id,
       s.expires_at,
       s.tenant_id,
       u.id AS user_id,
       u.email,
       u.full_name,
       u.preferred_locale,
       u.theme_preference,
       u.mfa_enabled,
       u.is_platform_admin,
       u.is_suspended,
       u.onboarding_completed,
       t.name AS tenant_name,
       t.plan_tier,
       t.free_full_access,
       m.role
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     JOIN tenants t ON t.id = s.tenant_id
     JOIN memberships m ON m.user_id = u.id AND m.tenant_id = t.id
     WHERE s.token_hash = $1`,
    [tokenHash]
  );

  if (!row) return null;
  if (row.is_suspended) {
    await db.execute('DELETE FROM sessions WHERE id = $1', [row.session_id]);
    return null;
  }
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await db.execute('DELETE FROM sessions WHERE id = $1', [row.session_id]);
    return null;
  }

  return {
    sessionId: row.session_id,
    userId: row.user_id,
    email: row.email,
    fullName: row.full_name,
    preferredLocale: row.preferred_locale || 'en',
    themePreference: row.theme_preference || 'dark',
    mfaEnabled: Boolean(row.mfa_enabled),
    isPlatformAdmin: Boolean(row.is_platform_admin),
    onboardingCompleted: Boolean(row.onboarding_completed),
    tenantId: row.tenant_id,
    tenantName: row.tenant_name,
    planTier: row.free_full_access ? 'enterprise' : row.plan_tier,
    role: row.role as MemberRole
  };
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice('Bearer '.length).trim();
  }
  if (typeof req.query.token === 'string' && req.query.token.startsWith('aua_sess_')) {
    return req.query.token;
  }
  return null;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const ctx = await resolveAuthFromToken(token);
    if (!ctx) {
      res.status(401).json({ error: 'Invalid or expired session.' });
      return;
    }
    req.auth = ctx;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(minimum: MemberRole) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!hasMinimumRole(req.auth.role, minimum)) {
      res.status(403).json({
        error: `Insufficient role permissions. Minimum required role: ${minimum}.`
      });
      return;
    }
    next();
  };
}

export function requirePlatformAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.auth || !req.auth.isPlatformAdmin) {
    res.status(403).json({ error: 'Platform administrator privilege required.' });
    return;
  }
  next();
}

export async function recordSecurityLog(params: {
  tenantId?: string | null;
  actorUserId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, any>;
}): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO security_audit_logs (id, tenant_id, actor_user_id, action, resource_type, resource_id, ip_address, metadata_json, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      randomId('log'),
      params.tenantId || null,
      params.actorUserId || null,
      params.action,
      params.resourceType,
      params.resourceId || null,
      params.ipAddress || null,
      JSON.stringify(params.metadata || {}),
      new Date().toISOString()
    ]
  );
}

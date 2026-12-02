import { Router } from 'express';
import { LoginSchema, PLAN_ENTITLEMENTS, PlanTier, RegisterSchema } from '@aua/shared';
import { getDb } from '../db/adapter';
import {
  buildOtpAuthUri,
  createSession,
  extractBearerToken,
  generateTotpSecret,
  hashPassword,
  recordSecurityLog,
  requireAuth,
  verifyPassword,
  verifyTotpCode
} from '../security/auth';
import { decryptVaultSecret, encryptVaultSecret, randomId, sha256Hex } from '../security/crypto-vault';
import { createRateLimiter } from '../security/rate-limit';

export const authRouter = Router();

const authRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  keyPrefix: 'auth'
});

authRouter.post('/register', authRateLimiter, async (req, res, next) => {
  try {
    const parsed = RegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid registration fields.', details: parsed.error.flatten() });
      return;
    }

    const { email, password, fullName, organizationName, preferredLocale } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();
    const db = await getDb();

    const existing = await db.queryOne('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const countRow = await db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users');
    const isFirstPlatformUser = Number(countRow?.cnt ?? 0) === 0;

    const nowIso = new Date().toISOString();
    const tenantId = randomId('ten');
    const userId = randomId('usr');
    const orgName = organizationName?.trim() || `${fullName}'s Workspace`;
    const slug = `${orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'org'}-${tenantId.slice(-6)}`;

    await db.execute(
      `INSERT INTO tenants (id, name, slug, plan_tier, spending_limit_usd, data_retention_days, created_at, updated_at)
       VALUES ($1, $2, $3, 'free', 2.0, 90, $4, $4)`,
      [tenantId, orgName, slug, nowIso]
    );

    await db.execute(
      `INSERT INTO users
       (id, email, password_hash, full_name, preferred_locale, theme_preference, mfa_enabled, is_platform_admin, onboarding_completed, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'dark', $6, $7, $8, $9, $9)`,
      [
        userId,
        normalizedEmail,
        hashPassword(password),
        fullName.trim(),
        preferredLocale,
        false,
        isFirstPlatformUser,
        false,
        nowIso
      ]
    );

    await db.execute(
      `INSERT INTO memberships (id, tenant_id, user_id, role, created_at)
       VALUES ($1, $2, $3, 'owner', $4)`,
      [randomId('mem'), tenantId, userId, nowIso]
    );

    const session = await createSession({
      userId,
      tenantId,
      mfaVerified: false,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });

    await recordSecurityLog({
      tenantId,
      actorUserId: userId,
      action: 'auth.register',
      resourceType: 'user',
      resourceId: userId,
      ipAddress: req.ip
    });

    res.status(201).json({
      token: session.rawToken,
      expiresAt: session.expiresAt,
      user: {
        id: userId,
        email: normalizedEmail,
        fullName: fullName.trim(),
        preferredLocale,
        themePreference: 'dark',
        mfaEnabled: false,
        isPlatformAdmin: isFirstPlatformUser,
        onboardingCompleted: false
      },
      tenant: {
        id: tenantId,
        name: orgName,
        planTier: 'free',
        role: 'owner',
        entitlements: PLAN_ENTITLEMENTS.free
      }
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', authRateLimiter, async (req, res, next) => {
  try {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid login request.' });
      return;
    }

    const { email, password, totpCode } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();
    const db = await getDb();

    const user = await db.queryOne<Record<string, any>>(
      'SELECT * FROM users WHERE email = $1',
      [normalizedEmail]
    );

    if (!user || !verifyPassword(password, user.password_hash)) {
      await recordSecurityLog({
        action: 'auth.login_failed',
        resourceType: 'user',
        ipAddress: req.ip,
        metadata: { email: normalizedEmail }
      });
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (user.is_suspended) {
      res.status(403).json({
        error: 'Ce compte est actuellement mis en pause par l’administrateur de la plateforme.'
      });
      return;
    }

    if (user.mfa_enabled) {
      if (!totpCode) {
        res.status(403).json({ error: 'MFA verification code required.', mfaRequired: true });
        return;
      }
      const envObj = JSON.parse(user.mfa_secret_encrypted);
      const secret = decryptVaultSecret(envObj);
      if (!verifyTotpCode(secret, totpCode)) {
        res.status(401).json({ error: 'Invalid 6-digit MFA verification code.', mfaRequired: true });
        return;
      }
    }

    const membership = await db.queryOne<Record<string, any>>(
      `SELECT m.role, t.id AS tenant_id, t.name AS tenant_name, t.plan_tier
       FROM memberships m
       JOIN tenants t ON t.id = m.tenant_id
       WHERE m.user_id = $1
       ORDER BY m.created_at ASC LIMIT 1`,
      [user.id]
    );

    if (!membership) {
      res.status(403).json({ error: 'No active organization membership found for this user.' });
      return;
    }

    const session = await createSession({
      userId: user.id,
      tenantId: membership.tenant_id,
      mfaVerified: Boolean(user.mfa_enabled),
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });

    await recordSecurityLog({
      tenantId: membership.tenant_id,
      actorUserId: user.id,
      action: 'auth.login_success',
      resourceType: 'session',
      ipAddress: req.ip
    });

    const tier = (membership.plan_tier as PlanTier) || 'free';
    res.json({
      token: session.rawToken,
      expiresAt: session.expiresAt,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        preferredLocale: user.preferred_locale || 'en',
        themePreference: user.theme_preference || 'dark',
        mfaEnabled: Boolean(user.mfa_enabled),
        isPlatformAdmin: Boolean(user.is_platform_admin),
        onboardingCompleted: Boolean(user.onboarding_completed)
      },
      tenant: {
        id: membership.tenant_id,
        name: membership.tenant_name,
        planTier: tier,
        role: membership.role,
        entitlements: PLAN_ENTITLEMENTS[tier] || PLAN_ENTITLEMENTS.free
      }
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', requireAuth, async (req, res, next) => {
  try {
    const raw = extractBearerToken(req);
    if (raw) {
      const db = await getDb();
      await db.execute('DELETE FROM sessions WHERE token_hash = $1', [sha256Hex(raw)]);
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const unreadRow = await db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM notifications
       WHERE tenant_id = $1 AND channel = 'in_app' AND is_read = $2`,
      [auth.tenantId, false]
    );
    const tier = (auth.planTier as PlanTier) || 'free';

    res.json({
      user: {
        id: auth.userId,
        email: auth.email,
        fullName: auth.fullName,
        preferredLocale: auth.preferredLocale,
        themePreference: auth.themePreference,
        mfaEnabled: auth.mfaEnabled,
        isPlatformAdmin: auth.isPlatformAdmin,
        onboardingCompleted: auth.onboardingCompleted
      },
      tenant: {
        id: auth.tenantId,
        name: auth.tenantName,
        planTier: tier,
        role: auth.role,
        entitlements: PLAN_ENTITLEMENTS[tier] || PLAN_ENTITLEMENTS.free
      },
      unreadNotifications: Number(unreadRow?.cnt ?? 0)
    });
  } catch (err) {
    next(err);
  }
});

authRouter.patch('/preferences', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const locale = ['en', 'fr', 'de'].includes(req.body.preferredLocale)
      ? req.body.preferredLocale
      : auth.preferredLocale;
    const theme = ['light', 'dark'].includes(req.body.themePreference)
      ? req.body.themePreference
      : auth.themePreference;
    const fullName =
      typeof req.body.fullName === 'string' && req.body.fullName.trim().length >= 2
        ? req.body.fullName.trim()
        : auth.fullName;
    const onboardingCompleted =
      typeof req.body.onboardingCompleted === 'boolean'
        ? req.body.onboardingCompleted
        : auth.onboardingCompleted;

    await db.execute(
      `UPDATE users
       SET preferred_locale = $1, theme_preference = $2, full_name = $3, onboarding_completed = $4, updated_at = $5
       WHERE id = $6`,
      [locale, theme, fullName, onboardingCompleted, new Date().toISOString(), auth.userId]
    );

    res.json({
      preferredLocale: locale,
      themePreference: theme,
      fullName,
      onboardingCompleted
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/mfa/setup', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const secret = generateTotpSecret();
    const encrypted = encryptVaultSecret(secret);
    const db = await getDb();
    await db.execute('UPDATE users SET mfa_secret_encrypted = $1, updated_at = $2 WHERE id = $3', [
      JSON.stringify(encrypted),
      new Date().toISOString(),
      auth.userId
    ]);
    res.json({
      secret,
      otpauthUri: buildOtpAuthUri(auth.email, secret)
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/mfa/enable', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const code = String(req.body.totpCode || '');
    const db = await getDb();
    const user = await db.queryOne<Record<string, any>>('SELECT mfa_secret_encrypted FROM users WHERE id = $1', [
      auth.userId
    ]);
    if (!user?.mfa_secret_encrypted) {
      res.status(400).json({ error: 'Run MFA setup first.' });
      return;
    }
    const secret = decryptVaultSecret(JSON.parse(user.mfa_secret_encrypted));
    if (!verifyTotpCode(secret, code)) {
      res.status(400).json({ error: 'Invalid 6-digit authenticator code.' });
      return;
    }
    await db.execute('UPDATE users SET mfa_enabled = $1, updated_at = $2 WHERE id = $3', [
      true,
      new Date().toISOString(),
      auth.userId
    ]);
    await recordSecurityLog({
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'auth.mfa_enabled',
      resourceType: 'user',
      resourceId: auth.userId,
      ipAddress: req.ip
    });
    res.json({ mfaEnabled: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/mfa/disable', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const password = String(req.body.password || '');
    const db = await getDb();
    const user = await db.queryOne<Record<string, any>>('SELECT password_hash FROM users WHERE id = $1', [
      auth.userId
    ]);
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Password confirmation failed.' });
      return;
    }
    await db.execute(
      'UPDATE users SET mfa_enabled = $1, mfa_secret_encrypted = NULL, updated_at = $2 WHERE id = $3',
      [false, new Date().toISOString(), auth.userId]
    );
    res.json({ mfaEnabled: false });
  } catch (err) {
    next(err);
  }
});

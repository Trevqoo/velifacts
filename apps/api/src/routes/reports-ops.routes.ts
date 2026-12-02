import { Router } from 'express';
import {
  CreateScheduleSchema,
  normalizeLocale,
  PLAN_ENTITLEMENTS,
  PlanTier,
  SupportedLocale
} from '@aua/shared';
import { getConfig } from '../config';
import { getDb } from '../db/adapter';
import {
  hashPassword,
  recordSecurityLog,
  requireAuth,
  requirePlatformAdmin,
  requireRole
} from '../security/auth';
import {
  generateSignedShareToken,
  randomId,
  sha256Hex,
  verifySignedShareTokenSyntax
} from '../security/crypto-vault';
import {
  buildEvidenceZipBuffer,
  buildJsonReport,
  buildPdfReportBuffer,
  buildSarifReport,
  buildUnifiedPatchBundle,
  loadHydratedAudit
} from '../services/report-export';
import { sendLocalizedNotification } from '../services/email.service';
import {
  computeNextScheduleTime,
  getWorkerRuntimeStats,
  triggerWorkerTick
} from '../services/queue.service';

export const reportsOpsRouter = Router();

async function sendFormattedExport(params: {
  res: any;
  tenantId: string;
  auditId: string;
  format: string;
  locale: SupportedLocale;
}): Promise<boolean> {
  const loaded = await loadHydratedAudit(params.tenantId, params.auditId, params.locale);
  if (!loaded) return false;

  const { res, format, locale, auditId } = params;
  if (format === 'pdf') {
    const buf = await buildPdfReportBuffer(loaded.bundle, locale);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="audit-${auditId}-${locale}.pdf"`);
    res.send(buf);
    return true;
  }
  if (format === 'sarif') {
    const sarif = buildSarifReport(loaded.bundle, locale);
    res.setHeader('Content-Type', 'application/sarif+json');
    res.setHeader('Content-Disposition', `attachment; filename="audit-${auditId}.sarif.json"`);
    res.send(JSON.stringify(sarif, null, 2));
    return true;
  }
  if (format === 'zip') {
    const zipBuf = await buildEvidenceZipBuffer(loaded.bundle, locale);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="audit-${auditId}-evidence-${locale}.zip"`);
    res.send(zipBuf);
    return true;
  }
  if (format === 'patch') {
    const patch = buildUnifiedPatchBundle(loaded.bundle);
    res.setHeader('Content-Type', 'text/x-diff; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="audit-${auditId}-fixes.patch"`);
    res.send(patch);
    return true;
  }

  const jsonObj = buildJsonReport(loaded.bundle, locale);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="audit-${auditId}-${locale}.json"`);
  res.send(JSON.stringify(jsonObj, null, 2));
  return true;
}

// 1. Multilingual On-Demand Report Exports (No Re-Run Required)
reportsOpsRouter.get('/reports/:auditId/export', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const format = String(req.query.format || 'pdf').toLowerCase();
    const locale = normalizeLocale(String(req.query.locale || auth.preferredLocale));
    const ok = await sendFormattedExport({
      res,
      tenantId: auth.tenantId,
      auditId: req.params.auditId,
      format,
      locale
    });
    if (!ok) {
      res.status(404).json({ error: 'Audit not found.' });
    }
  } catch (err) {
    next(err);
  }
});

// 2. Expiring HMAC-Signed Share Links
reportsOpsRouter.post(
  '/reports/:auditId/share-link',
  requireAuth,
  requireRole('auditor'),
  async (req, res, next) => {
    try {
      const auth = req.auth!;
      const format = ['pdf', 'json', 'sarif', 'zip', 'patch'].includes(req.body.format)
        ? req.body.format
        : 'pdf';
      const locale = normalizeLocale(req.body.locale || auth.preferredLocale);
      const expiresInHours = Math.min(168, Math.max(1, Number(req.body.expiresInHours || 24)));

      const db = await getDb();
      const audit = await db.queryOne('SELECT id FROM audits WHERE id = $1 AND tenant_id = $2', [
        req.params.auditId,
        auth.tenantId
      ]);
      if (!audit) {
        res.status(404).json({ error: 'Audit not found.' });
        return;
      }

      const { rawToken, tokenHash } = generateSignedShareToken();
      const expiresAt = new Date(Date.now() + expiresInHours * 3600_000).toISOString();
      const linkId = randomId('shl');

      await db.execute(
        `INSERT INTO share_links
         (id, tenant_id, audit_id, format, locale, token_hash, created_by, expires_at, download_count, max_downloads, revoked, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,25,$9,$10)`,
        [
          linkId,
          auth.tenantId,
          audit.id,
          format,
          locale,
          tokenHash,
          auth.userId,
          expiresAt,
          false,
          new Date().toISOString()
        ]
      );

      const cfg = getConfig();
      res.status(201).json({
        id: linkId,
        downloadUrl: `${cfg.apiBaseUrl}/api/v1/public/shared-report/${rawToken}`,
        format,
        locale,
        expiresAt
      });
    } catch (err) {
      next(err);
    }
  }
);

reportsOpsRouter.get('/public/shared-report/:token', async (req, res, next) => {
  try {
    const rawToken = req.params.token;
    if (!verifySignedShareTokenSyntax(rawToken)) {
      res.status(403).json({ error: 'Invalid report link signature.' });
      return;
    }

    const db = await getDb();
    const row = await db.queryOne<Record<string, any>>(
      'SELECT * FROM share_links WHERE token_hash = $1',
      [sha256Hex(rawToken)]
    );
    if (!row || Boolean(row.revoked)) {
      res.status(404).json({ error: 'Shared link not found or revoked.' });
      return;
    }
    if (new Date(row.expires_at).getTime() <= Date.now()) {
      res.status(410).json({ error: 'Shared download link has expired.' });
      return;
    }
    if (Number(row.download_count) >= Number(row.max_downloads)) {
      res.status(410).json({ error: 'Maximum download count reached for this link.' });
      return;
    }

    await db.execute('UPDATE share_links SET download_count = download_count + 1 WHERE id = $1', [
      row.id
    ]);

    const ok = await sendFormattedExport({
      res,
      tenantId: row.tenant_id,
      auditId: row.audit_id,
      format: row.format,
      locale: normalizeLocale(row.locale)
    });
    if (!ok) {
      res.status(404).json({ error: 'Underlying audit record not found.' });
    }
  } catch (err) {
    next(err);
  }
});

reportsOpsRouter.post(
  '/reports/:auditId/email',
  requireAuth,
  requireRole('auditor'),
  async (req, res, next) => {
    try {
      const auth = req.auth!;
      const recipientEmail = String(req.body.recipientEmail || auth.email).trim();
      const locale = normalizeLocale(req.body.locale || auth.preferredLocale);

      const loaded = await loadHydratedAudit(auth.tenantId, req.params.auditId, locale);
      if (!loaded) {
        res.status(404).json({ error: 'Audit not found.' });
        return;
      }

      const { rawToken, tokenHash } = generateSignedShareToken();
      const expiresAt = new Date(Date.now() + 24 * 3600_000).toISOString();
      const db = await getDb();

      await db.execute(
        `INSERT INTO share_links
         (id, tenant_id, audit_id, format, locale, token_hash, created_by, expires_at, download_count, max_downloads, revoked, created_at)
         VALUES ($1,$2,$3,'pdf',$4,$5,$6,$7,0,10,$8,$9)`,
        [
          randomId('shl'),
          auth.tenantId,
          loaded.bundle.audit.id,
          locale,
          tokenHash,
          auth.userId,
          expiresAt,
          false,
          new Date().toISOString()
        ]
      );

      const linkUrl = `${getConfig().apiBaseUrl}/api/v1/public/shared-report/${rawToken}`;
      const score = loaded.bundle.audit.score_overall ?? 'N/A';
      const pName = loaded.bundle.project.name;

      const delivery = await sendLocalizedNotification({
        tenantId: auth.tenantId,
        userId: auth.userId,
        recipientEmail,
        auditId: loaded.bundle.audit.id,
        locale,
        sendEmail: true,
        subjectByLocale: {
          en: `[AI Universal Auditor] Report Ready — ${pName} (${score}/100)`,
          fr: `[AI Universal Auditor] Rapport disponible — ${pName} (${score}/100)`,
          de: `[AI Universal Auditor] Bericht bereit — ${pName} (${score}/100)`
        },
        bodyByLocale: {
          en: `Your verified audit report for "${pName}" is ready.\nScore: ${score}/100\nExpiring Download Link (24h): ${linkUrl}`,
          fr: `Votre rapport d’audit vérifié pour « ${pName} » est disponible.\nScore : ${score}/100\nLien sécurisé (expire sous 24h) : ${linkUrl}`,
          de: `Ihr verifizierter Auditbericht für „${pName}“ steht bereit.\nBewertung: ${score}/100\nSicherer Download-Link (24h gültig): ${linkUrl}`
        }
      });

      res.json({ delivered: true, emailStatus: delivery.emailStatus, expiresAt });
    } catch (err) {
      next(err);
    }
  }
);

// 3. Automated Schedules & CI/CD Webhook Trigger
reportsOpsRouter.get('/schedules', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const rows = await db.query(
      `SELECT s.*, p.name AS project_name
       FROM audit_schedules s
       JOIN projects p ON p.id = s.project_id
       WHERE s.tenant_id = $1
       ORDER BY s.created_at DESC`,
      [auth.tenantId]
    );
    res.json({ schedules: rows });
  } catch (err) {
    next(err);
  }
});

reportsOpsRouter.post('/schedules', requireAuth, requireRole('auditor'), async (req, res, next) => {
  try {
    const auth = req.auth!;
    const parsed = CreateScheduleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid schedule configuration.', details: parsed.error.flatten() });
      return;
    }

    const db = await getDb();
    const data = parsed.data;
    const project = await db.queryOne('SELECT id FROM projects WHERE id = $1 AND tenant_id = $2', [
      data.projectId,
      auth.tenantId
    ]);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }

    // Prevent duplicate identical schedules
    const dup = await db.queryOne(
      'SELECT id FROM audit_schedules WHERE project_id = $1 AND trigger_type = $2 AND mode = $3',
      [data.projectId, data.triggerType, data.mode]
    );
    if (dup) {
      res.status(409).json({
        error: 'A schedule with the same project, trigger frequency, and audit mode already exists.'
      });
      return;
    }

    const rawWebhookToken = randomId('whsec');
    const schedId = randomId('sch');
    const now = new Date();
    const nextRunAt = computeNextScheduleTime(data.triggerType, now);

    await db.execute(
      `INSERT INTO audit_schedules
       (id, tenant_id, project_id, name, trigger_type, mode, selected_modules_json, webhook_secret_hash,
        notify_min_severity, is_active, next_run_at, created_by, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        schedId,
        auth.tenantId,
        data.projectId,
        data.name.trim(),
        data.triggerType,
        data.mode,
        JSON.stringify(data.selectedModules),
        sha256Hex(rawWebhookToken),
        data.notifyMinSeverity,
        true,
        nextRunAt,
        auth.userId,
        now.toISOString()
      ]
    );

    res.status(201).json({
      schedule: {
        id: schedId,
        projectId: data.projectId,
        name: data.name.trim(),
        triggerType: data.triggerType,
        nextRunAt,
        webhookTokenOnce: ['post_deploy', 'git_push', 'pre_release'].includes(data.triggerType)
          ? rawWebhookToken
          : undefined
      }
    });
  } catch (err) {
    next(err);
  }
});

reportsOpsRouter.delete('/schedules/:id', requireAuth, requireRole('auditor'), async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    await db.execute('DELETE FROM audit_schedules WHERE id = $1 AND tenant_id = $2', [
      req.params.id,
      auth.tenantId
    ]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

reportsOpsRouter.post('/webhooks/schedule/:id', async (req, res, next) => {
  try {
    const token = String(req.headers['x-aua-webhook-token'] || '');
    if (!token) {
      res.status(401).json({ error: 'Missing X-AUA-Webhook-Token header.' });
      return;
    }

    const db = await getDb();
    const sched = await db.queryOne<Record<string, any>>(
      'SELECT * FROM audit_schedules WHERE id = $1 AND is_active = $2',
      [req.params.id, true]
    );
    if (!sched || sched.webhook_secret_hash !== sha256Hex(token)) {
      res.status(403).json({ error: 'Invalid schedule webhook token.' });
      return;
    }

    const activeRun = await db.queryOne(
      `SELECT id FROM audits WHERE project_id = $1 AND status IN ('queued','preparing','running','verifying','generating_report')`,
      [sched.project_id]
    );
    if (activeRun) {
      res.status(202).json({ skippedDuplicate: true, activeAuditId: activeRun.id });
      return;
    }

    const nowIso = new Date().toISOString();
    const auditId = randomId('aud');
    await db.execute(
      `INSERT INTO audits
       (id, tenant_id, project_id, triggered_by, mode, selected_modules_json, environment_type,
        safe_non_destructive, scope_approved, scope_approved_by, scope_approved_at, status,
        progress_percent, current_stage, queued_at, created_at)
       VALUES ($1,$2,$3,$4,'scheduled',$5,'production',$6,$6,$4,$7,'queued',0,'queued',$7,$7)`,
      [
        auditId,
        sched.tenant_id,
        sched.project_id,
        sched.created_by,
        sched.selected_modules_json || '[]',
        true,
        nowIso
      ]
    );

    await db.execute('UPDATE audit_schedules SET last_run_at = $1 WHERE id = $2', [nowIso, sched.id]);
    setImmediate(() => {
      triggerWorkerTick().catch(() => {});
    });

    res.status(201).json({ triggered: true, auditId });
  } catch (err) {
    next(err);
  }
});

// 4. Team & RBAC Management
reportsOpsRouter.get('/team/members', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const members = await db.query(
      `SELECT m.id, m.role, m.created_at, u.id AS user_id, u.email, u.full_name, u.mfa_enabled
       FROM memberships m
       JOIN users u ON u.id = m.user_id
       WHERE m.tenant_id = $1
       ORDER BY m.created_at ASC`,
      [auth.tenantId]
    );
    res.json({ members });
  } catch (err) {
    next(err);
  }
});

reportsOpsRouter.post('/team/members', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const auth = req.auth!;
    const email = String(req.body.email || '').toLowerCase().trim();
    const fullName = String(req.body.fullName || email.split('@')[0] || 'Team Member').trim();
    const role = ['admin', 'auditor', 'developer', 'viewer'].includes(req.body.role)
      ? req.body.role
      : 'viewer';
    const tempPassword = String(req.body.temporaryPassword || 'ChangeMe123!');

    if (!email.includes('@')) {
      res.status(400).json({ error: 'Valid member email required.' });
      return;
    }

    const db = await getDb();
    const tier = (auth.planTier as PlanTier) || 'free';
    const entitlements = PLAN_ENTITLEMENTS[tier] || PLAN_ENTITLEMENTS.free;
    const countRow = await db.queryOne<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM memberships WHERE tenant_id = $1',
      [auth.tenantId]
    );
    if (Number(countRow?.cnt ?? 0) >= entitlements.maxTeamMembers) {
      res.status(403).json({
        error: `Team member limit (${entitlements.maxTeamMembers}) reached for your ${tier} plan.`
      });
      return;
    }

    const nowIso = new Date().toISOString();
    let user = await db.queryOne<Record<string, any>>('SELECT * FROM users WHERE email = $1', [email]);
    if (!user) {
      const uid = randomId('usr');
      await db.execute(
        `INSERT INTO users
         (id, email, password_hash, full_name, preferred_locale, theme_preference, mfa_enabled, is_platform_admin, onboarding_completed, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,'dark',$6,$6,$7,$8,$8)`,
        [uid, email, hashPassword(tempPassword), fullName, auth.preferredLocale, false, true, nowIso]
      );
      user = { id: uid, email, full_name: fullName };
    }

    const existingMem = await db.queryOne(
      'SELECT id FROM memberships WHERE tenant_id = $1 AND user_id = $2',
      [auth.tenantId, user.id]
    );
    if (existingMem) {
      res.status(409).json({ error: 'User is already a member of this workspace.' });
      return;
    }

    await db.execute(
      'INSERT INTO memberships (id, tenant_id, user_id, role, created_at) VALUES ($1,$2,$3,$4,$5)',
      [randomId('mem'), auth.tenantId, user.id, role, nowIso]
    );

    await recordSecurityLog({
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'team.member_added',
      resourceType: 'membership',
      resourceId: user.id,
      ipAddress: req.ip,
      metadata: { email, role }
    });

    res.status(201).json({ userId: user.id, email, role });
  } catch (err) {
    next(err);
  }
});

// 5. Usage, Cost Optimization & Entitlements
reportsOpsRouter.get('/billing/usage', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const tenant = await db.queryOne<Record<string, any>>('SELECT * FROM tenants WHERE id = $1', [
      auth.tenantId
    ]);
    const ledger = await db.query(
      'SELECT * FROM usage_ledger WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 50',
      [auth.tenantId]
    );
    const totals = await db.queryOne<Record<string, any>>(
      `SELECT COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens,
              COALESCE(SUM(completion_tokens), 0) AS completion_tokens,
              COALESCE(SUM(ai_cost_usd), 0) AS ai_cost_usd,
              COALESCE(SUM(worker_ms), 0) AS worker_ms,
              COALESCE(SUM(browser_ms), 0) AS browser_ms,
              COALESCE(SUM(storage_bytes), 0) AS storage_bytes,
              COALESCE(SUM(total_cost_usd), 0) AS total_cost_usd
       FROM usage_ledger WHERE tenant_id = $1`,
      [auth.tenantId]
    );

    const tier = (tenant?.plan_tier as PlanTier) || 'free';
    res.json({
      planTier: tier,
      spendingLimitUsd: Number(tenant?.spending_limit_usd ?? 2.0),
      dataRetentionDays: Number(tenant?.data_retention_days ?? 90),
      entitlements: PLAN_ENTITLEMENTS[tier] || PLAN_ENTITLEMENTS.free,
      allPlans: PLAN_ENTITLEMENTS,
      billingCheckoutEnabled: false,
      billingComplianceNote:
        'Paid subscription checkout is intentionally disabled until merchant billing and tax compliance sign-off is approved.',
      totals,
      ledger
    });
  } catch (err) {
    next(err);
  }
});

reportsOpsRouter.patch('/billing/settings', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const spendingLimitUsd = Math.max(0, Math.min(10_000, Number(req.body.spendingLimitUsd ?? 5)));
    const dataRetentionDays = Math.max(7, Math.min(365, Number(req.body.dataRetentionDays ?? 90)));
    const planTier = ['free', 'starter', 'pro', 'business', 'enterprise'].includes(req.body.previewPlanTier)
      ? req.body.previewPlanTier
      : auth.planTier;

    await db.execute(
      `UPDATE tenants SET spending_limit_usd = $1, data_retention_days = $2, plan_tier = $3, updated_at = $4 WHERE id = $5`,
      [spendingLimitUsd, dataRetentionDays, planTier, new Date().toISOString(), auth.tenantId]
    );

    res.json({ spendingLimitUsd, dataRetentionDays, planTier });
  } catch (err) {
    next(err);
  }
});

// 6. Notifications & Email Outbox
reportsOpsRouter.get('/notifications', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const rows = await db.query(
      'SELECT * FROM notifications WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 60',
      [auth.tenantId]
    );
    res.json({ notifications: rows });
  } catch (err) {
    next(err);
  }
});

reportsOpsRouter.patch('/notifications/:id/read', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    await db.execute('UPDATE notifications SET is_read = $1 WHERE id = $2 AND tenant_id = $3', [
      true,
      req.params.id,
      auth.tenantId
    ]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// 7. Platform Administrator Console & Dynamic Pricing Engine
const DEFAULT_PLAN_ENTITLEMENTS = JSON.parse(JSON.stringify(PLAN_ENTITLEMENTS));

export async function syncCustomPricingFromDb(): Promise<void> {
  try {
    const db = await getDb();
    try {
      await db.execute(
        `CREATE TABLE IF NOT EXISTS platform_settings (
          key TEXT PRIMARY KEY,
          value_json TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`
      );
    } catch {}
    try {
      await db.execute('ALTER TABLE users ADD COLUMN is_suspended INTEGER NOT NULL DEFAULT 0');
    } catch {}
    try {
      await db.execute('ALTER TABLE tenants ADD COLUMN free_full_access INTEGER NOT NULL DEFAULT 0');
    } catch {}

    const row = await db.queryOne<{ value_json: string }>(
      `SELECT value_json FROM platform_settings WHERE key = $1`,
      ['custom_pricing']
    );
    if (!row?.value_json) return;
    const custom = JSON.parse(row.value_json);
    for (const tier of ['free', 'starter', 'pro', 'business', 'enterprise'] as PlanTier[]) {
      if (custom[tier] && PLAN_ENTITLEMENTS[tier]) {
        Object.assign(PLAN_ENTITLEMENTS[tier], custom[tier]);
      }
    }
  } catch {
    // Ignore if table not yet initialized
  }
}

reportsOpsRouter.get('/admin/overview', requireAuth, requirePlatformAdmin, async (_req, res, next) => {
  try {
    await syncCustomPricingFromDb();
    const db = await getDb();
    const tenants = await db.query(
      `SELECT t.*,
        (SELECT COUNT(*) FROM memberships m WHERE m.tenant_id = t.id) AS member_count,
        (SELECT COUNT(*) FROM projects p WHERE p.tenant_id = t.id) AS project_count,
        (SELECT COUNT(*) FROM audits a WHERE a.tenant_id = t.id) AS audit_count
       FROM tenants t ORDER BY t.created_at DESC LIMIT 100`
    );

    const users = await db.query(
      `SELECT
         u.id,
         u.email,
         u.full_name,
         u.preferred_locale,
         u.is_platform_admin,
         u.is_suspended,
         u.created_at,
         m.role,
         t.id AS tenant_id,
         t.name AS tenant_name,
         t.plan_tier,
         t.free_full_access,
         (SELECT COUNT(*) FROM projects p WHERE p.tenant_id = t.id) AS project_count,
         (SELECT COUNT(*) FROM audits a WHERE a.tenant_id = t.id) AS audit_count
       FROM users u
       LEFT JOIN memberships m ON m.user_id = u.id
       LEFT JOIN tenants t ON t.id = m.tenant_id
       ORDER BY u.created_at DESC
       LIMIT 200`
    );

    const queueSummary = await db.query(
      'SELECT status, COUNT(*) AS count FROM audits GROUP BY status'
    );

    const securityLogs = await db.query(
      'SELECT * FROM security_audit_logs ORDER BY created_at DESC LIMIT 50'
    );

    res.json({
      workerRuntime: getWorkerRuntimeStats(),
      databaseDialect: db.dialect,
      tenants,
      users,
      plans: PLAN_ENTITLEMENTS,
      queueSummary,
      securityLogs
    });
  } catch (err) {
    next(err);
  }
});

// Allow workspace owner to activate Founder Super-Admin privileges
reportsOpsRouter.post(
  '/admin/claim-founder',
  requireAuth,
  requireRole('owner'),
  async (req, res, next) => {
    try {
      const auth = req.auth!;
      const db = await getDb();
      await db.execute(
        'UPDATE users SET is_platform_admin = $1, updated_at = $2 WHERE id = $3',
        [true, new Date().toISOString(), auth.userId]
      );
      await recordSecurityLog({
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        action: 'admin.founder_claimed',
        resourceType: 'user',
        resourceId: auth.userId,
        ipAddress: req.ip
      });
      res.json({ ok: true, isPlatformAdmin: true });
    } catch (err) {
      next(err);
    }
  }
);

// Pause (suspend) or restore a user account
reportsOpsRouter.patch(
  '/admin/users/:userId/status',
  requireAuth,
  requirePlatformAdmin,
  async (req, res, next) => {
    try {
      const auth = req.auth!;
      const targetUserId = req.params.userId;
      const suspended = Boolean(req.body.suspended);
      const db = await getDb();

      const target = await db.queryOne<{ id: string; email: string }>(
        'SELECT id, email FROM users WHERE id = $1',
        [targetUserId]
      );
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      await db.execute(
        'UPDATE users SET is_suspended = $1, updated_at = $2 WHERE id = $3',
        [suspended, new Date().toISOString(), targetUserId]
      );

      if (suspended) {
        await db.execute('DELETE FROM sessions WHERE user_id = $1', [targetUserId]);
      }

      await recordSecurityLog({
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        action: suspended ? 'admin.user_paused' : 'admin.user_restored',
        resourceType: 'user',
        resourceId: targetUserId,
        ipAddress: req.ip,
        metadata: { email: target.email, suspended }
      });

      res.json({ ok: true, userId: targetUserId, suspended });
    } catch (err) {
      next(err);
    }
  }
);

// Grant Free Full Access (VIP Enterprise) or change a tenant's plan tier
reportsOpsRouter.patch(
  '/admin/tenants/:tenantId/access',
  requireAuth,
  requirePlatformAdmin,
  async (req, res, next) => {
    try {
      const auth = req.auth!;
      const targetTenantId = req.params.tenantId;
      const freeFullAccess = Boolean(req.body.freeFullAccess);
      const requestedTier = String(req.body.planTier || 'free') as PlanTier;
      const validTiers: PlanTier[] = ['free', 'starter', 'pro', 'business', 'enterprise'];
      const finalTier: PlanTier = freeFullAccess
        ? 'enterprise'
        : validTiers.includes(requestedTier)
          ? requestedTier
          : 'free';

      const db = await getDb();
      await db.execute(
        'UPDATE tenants SET plan_tier = $1, free_full_access = $2, updated_at = $3 WHERE id = $4',
        [finalTier, freeFullAccess, new Date().toISOString(), targetTenantId]
      );

      await recordSecurityLog({
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        action: 'admin.tenant_access_updated',
        resourceType: 'tenant',
        resourceId: targetTenantId,
        ipAddress: req.ip,
        metadata: { planTier: finalTier, freeFullAccess }
      });

      res.json({
        ok: true,
        tenantId: targetTenantId,
        planTier: finalTier,
        freeFullAccess
      });
    } catch (err) {
      next(err);
    }
  }
);

// Update platform-wide pricing & plan quotas
reportsOpsRouter.put(
  '/admin/pricing',
  requireAuth,
  requirePlatformAdmin,
  async (req, res, next) => {
    try {
      const auth = req.auth!;
      const incomingPlans = req.body.plans || {};
      const validTiers: PlanTier[] = ['free', 'starter', 'pro', 'business', 'enterprise'];

      for (const tier of validTiers) {
        const update = incomingPlans[tier];
        if (!update || !PLAN_ENTITLEMENTS[tier]) continue;

        if (update.monthlyPriceLabel && typeof update.monthlyPriceLabel === 'object') {
          PLAN_ENTITLEMENTS[tier].monthlyPriceLabel = {
            en: String(update.monthlyPriceLabel.en || PLAN_ENTITLEMENTS[tier].monthlyPriceLabel.en),
            fr: String(update.monthlyPriceLabel.fr || PLAN_ENTITLEMENTS[tier].monthlyPriceLabel.fr),
            de: String(update.monthlyPriceLabel.de || PLAN_ENTITLEMENTS[tier].monthlyPriceLabel.de)
          };
        }
        if (typeof update.maxProjects === 'number' && update.maxProjects >= 1) {
          PLAN_ENTITLEMENTS[tier].maxProjects = Math.round(update.maxProjects);
        }
        if (typeof update.maxAuditsPerMonth === 'number' && update.maxAuditsPerMonth >= 1) {
          PLAN_ENTITLEMENTS[tier].maxAuditsPerMonth = Math.round(update.maxAuditsPerMonth);
        }
        if (typeof update.maxConcurrentJobs === 'number' && update.maxConcurrentJobs >= 1) {
          PLAN_ENTITLEMENTS[tier].maxConcurrentJobs = Math.round(update.maxConcurrentJobs);
        }
        if (typeof update.maxTeamMembers === 'number' && update.maxTeamMembers >= 1) {
          PLAN_ENTITLEMENTS[tier].maxTeamMembers = Math.round(update.maxTeamMembers);
        }
      }

      const db = await getDb();
      const nowIso = new Date().toISOString();
      const existing = await db.queryOne(
        'SELECT key FROM platform_settings WHERE key = $1',
        ['custom_pricing']
      );
      if (existing) {
        await db.execute(
          'UPDATE platform_settings SET value_json = $1, updated_at = $2 WHERE key = $3',
          [JSON.stringify(PLAN_ENTITLEMENTS), nowIso, 'custom_pricing']
        );
      } else {
        await db.execute(
          'INSERT INTO platform_settings (key, value_json, updated_at) VALUES ($1, $2, $3)',
          ['custom_pricing', JSON.stringify(PLAN_ENTITLEMENTS), nowIso]
        );
      }

      await recordSecurityLog({
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        action: 'admin.pricing_updated',
        resourceType: 'platform_settings',
        resourceId: 'custom_pricing',
        ipAddress: req.ip
      });

      res.json({ ok: true, plans: PLAN_ENTITLEMENTS });
    } catch (err) {
      next(err);
    }
  }
);

reportsOpsRouter.delete(
  '/admin/pricing',
  requireAuth,
  requirePlatformAdmin,
  async (req, res, next) => {
    try {
      const auth = req.auth!;
      for (const tier of ['free', 'starter', 'pro', 'business', 'enterprise'] as PlanTier[]) {
        Object.assign(PLAN_ENTITLEMENTS[tier], JSON.parse(JSON.stringify(DEFAULT_PLAN_ENTITLEMENTS[tier])));
      }
      const db = await getDb();
      await db.execute('DELETE FROM platform_settings WHERE key = $1', ['custom_pricing']);
      await recordSecurityLog({
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        action: 'admin.pricing_reset',
        resourceType: 'platform_settings',
        resourceId: 'custom_pricing',
        ipAddress: req.ip
      });
      res.json({ ok: true, plans: PLAN_ENTITLEMENTS });
    } catch (err) {
      next(err);
    }
  }
);

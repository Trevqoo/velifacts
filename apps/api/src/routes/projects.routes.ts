import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import {
  computeSmartAccessAdvice,
  CreateAccessCredentialSchema,
  CreateProjectSchema,
  PLAN_ENTITLEMENTS,
  PlanTier
} from '@aua/shared';
import { getConfig } from '../config';
import { getDb } from '../db/adapter';
import { recordSecurityLog, requireAuth, requireRole } from '../security/auth';
import { encryptVaultSecret, randomId } from '../security/crypto-vault';
import { assertSafeTargetUrl, SsrfBlockedError } from '../security/ssrf-guard';
import { inspectZipBufferSafely, UnsafeArchiveError } from '../security/zip-guard';

export const projectsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }
});

projectsRouter.get('/projects', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const projects = await db.query<Record<string, any>>(
      `SELECT p.*,
        (SELECT a.status FROM audits a WHERE a.project_id = p.id ORDER BY a.created_at DESC LIMIT 1) AS latest_audit_status,
        (SELECT a.score_overall FROM audits a WHERE a.project_id = p.id AND a.score_overall IS NOT NULL ORDER BY a.created_at DESC LIMIT 1) AS latest_score,
        (SELECT COUNT(*) FROM audits a WHERE a.project_id = p.id) AS total_audits
       FROM projects p
       WHERE p.tenant_id = $1
       ORDER BY p.created_at DESC`,
      [auth.tenantId]
    );

    res.json({
      projects: projects.map((p) => ({
        ...p,
        detectedStack: JSON.parse(p.detected_stack_json || '[]'),
        hasOpenApiSpec: Boolean(p.openapi_spec_json),
        hasZipArchive: Boolean(p.archive_storage_path)
      }))
    });
  } catch (err) {
    next(err);
  }
});

projectsRouter.post('/projects', requireAuth, requireRole('developer'), async (req, res, next) => {
  try {
    const auth = req.auth!;
    const parsed = CreateProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid project payload.', details: parsed.error.flatten() });
      return;
    }

    const db = await getDb();
    const tier = (auth.planTier as PlanTier) || 'free';
    const entitlements = PLAN_ENTITLEMENTS[tier] || PLAN_ENTITLEMENTS.free;

    const currentCount = await db.queryOne<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM projects WHERE tenant_id = $1',
      [auth.tenantId]
    );
    if (Number(currentCount?.cnt ?? 0) >= entitlements.maxProjects) {
      res.status(403).json({
        error: `Plan limit reached: your ${tier} plan supports up to ${entitlements.maxProjects} connected projects.`
      });
      return;
    }

    const data = parsed.data;
    if (data.targetUrl) {
      await assertSafeTargetUrl(data.targetUrl);
    }

    const projectId = randomId('prj');
    const nowIso = new Date().toISOString();

    await db.execute(
      `INSERT INTO projects
       (id, tenant_id, name, description, connection_type, target_url, repo_url, repo_branch,
        openapi_spec_json, environment_type, detected_stack_json, created_by, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'[]',$11,$12,$12)`,
      [
        projectId,
        auth.tenantId,
        data.name.trim(),
        data.description,
        data.connectionType,
        data.targetUrl || null,
        data.repoUrl || null,
        data.repoBranch || 'main',
        data.openapiSpecJson || null,
        data.environmentType,
        auth.userId,
        nowIso
      ]
    );

    await recordSecurityLog({
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'project.created',
      resourceType: 'project',
      resourceId: projectId,
      ipAddress: req.ip,
      metadata: { connectionType: data.connectionType }
    });

    const created = await db.queryOne('SELECT * FROM projects WHERE id = $1', [projectId]);
    res.status(201).json({ project: created });
  } catch (err) {
    if (err instanceof SsrfBlockedError) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
});

projectsRouter.post(
  '/projects/upload-zip',
  requireAuth,
  requireRole('developer'),
  upload.single('archive'),
  async (req, res, next) => {
    try {
      const auth = req.auth!;
      if (!req.file || !req.file.buffer) {
        res.status(400).json({ error: 'Missing ZIP file in "archive" field.' });
        return;
      }

      const name = String(req.body.name || req.file.originalname.replace(/\.zip$/i, '') || 'Uploaded Project').trim();
      const description = String(req.body.description || '').slice(0, 1000);
      const environmentType = ['sandbox', 'staging', 'production', 'local'].includes(req.body.environmentType)
        ? req.body.environmentType
        : 'staging';
      const targetUrl = req.body.targetUrl ? String(req.body.targetUrl).trim() : null;

      if (targetUrl) {
        await assertSafeTargetUrl(targetUrl);
      }

      const inspected = await inspectZipBufferSafely(req.file.buffer);
      const cfg = getConfig();
      const projectId = randomId('prj');
      const archivePath = path.join(cfg.uploadsDir, `${projectId}.zip`);
      fs.writeFileSync(archivePath, req.file.buffer);

      const nowIso = new Date().toISOString();
      const db = await getDb();
      await db.execute(
        `INSERT INTO projects
         (id, tenant_id, name, description, connection_type, target_url, archive_storage_path,
          environment_type, detected_stack_json, created_by, created_at, updated_at)
         VALUES ($1,$2,$3,$4,'zip',$5,$6,$7,$8,$9,$10,$10)`,
        [
          projectId,
          auth.tenantId,
          name,
          description,
          targetUrl,
          archivePath,
          environmentType,
          JSON.stringify(['ZIP Source Archive']),
          auth.userId,
          nowIso
        ]
      );

      await recordSecurityLog({
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        action: 'project.zip_uploaded',
        resourceType: 'project',
        resourceId: projectId,
        ipAddress: req.ip,
        metadata: {
          totalFiles: inspected.totalFiles,
          inspectableTextFiles: inspected.textFiles.length,
          uncompressedBytes: inspected.totalUncompressedBytes
        }
      });

      const created = await db.queryOne('SELECT * FROM projects WHERE id = $1', [projectId]);
      res.status(201).json({
        project: created,
        archiveInspection: {
          totalFiles: inspected.totalFiles,
          inspectableTextFiles: inspected.textFiles.length,
          skippedBinaryFiles: inspected.skippedBinaryPaths.length,
          totalUncompressedBytes: inspected.totalUncompressedBytes
        }
      });
    } catch (err) {
      if (err instanceof UnsafeArchiveError || err instanceof SsrfBlockedError) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  }
);

projectsRouter.get('/projects/:id', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const project = await db.queryOne(
      'SELECT * FROM projects WHERE id = $1 AND tenant_id = $2',
      [req.params.id, auth.tenantId]
    );
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }

    const credentials = await db.query(
      `SELECT id, label, access_method, role_name, key_version, status, scope_confirmed, last_rotated_at, revoked_at, created_at
       FROM access_credentials
       WHERE project_id = $1 AND tenant_id = $2
       ORDER BY created_at DESC`,
      [project.id, auth.tenantId]
    );

    const audits = await db.query(
      `SELECT id, mode, status, progress_percent, current_stage, score_overall, created_at, completed_at
       FROM audits
       WHERE project_id = $1 AND tenant_id = $2
       ORDER BY created_at DESC LIMIT 20`,
      [project.id, auth.tenantId]
    );

    res.json({
      project: {
        ...project,
        detectedStack: JSON.parse(project.detected_stack_json || '[]')
      },
      credentials,
      audits
    });
  } catch (err) {
    next(err);
  }
});

projectsRouter.delete('/projects/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const project = await db.queryOne(
      'SELECT * FROM projects WHERE id = $1 AND tenant_id = $2',
      [req.params.id, auth.tenantId]
    );
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }

    if (project.archive_storage_path && fs.existsSync(project.archive_storage_path)) {
      fs.unlinkSync(project.archive_storage_path);
    }

    await db.execute('DELETE FROM projects WHERE id = $1 AND tenant_id = $2', [
      project.id,
      auth.tenantId
    ]);

    await recordSecurityLog({
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'project.deleted_securely',
      resourceType: 'project',
      resourceId: project.id,
      ipAddress: req.ip
    });

    res.json({ deleted: true, id: project.id });
  } catch (err) {
    next(err);
  }
});

// Smart Test Access Endpoints (Encrypted Credential Vault)
projectsRouter.post('/access-advice', requireAuth, (req, res) => {
  const advice = computeSmartAccessAdvice({
    connectionType: req.body.connectionType || 'url',
    mode: req.body.mode || 'complete_intelligent',
    modules: Array.isArray(req.body.modules) ? req.body.modules : [],
    environmentType: req.body.environmentType || 'production'
  });
  res.json({ advice });
});

projectsRouter.get('/access-credentials', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const projectFilter = typeof req.query.projectId === 'string' ? req.query.projectId : null;
    const rows = projectFilter
      ? await db.query(
          `SELECT id, project_id, label, access_method, role_name, key_version, status, scope_confirmed, last_rotated_at, revoked_at, created_at
           FROM access_credentials WHERE tenant_id = $1 AND project_id = $2 ORDER BY created_at DESC`,
          [auth.tenantId, projectFilter]
        )
      : await db.query(
          `SELECT id, project_id, label, access_method, role_name, key_version, status, scope_confirmed, last_rotated_at, revoked_at, created_at
           FROM access_credentials WHERE tenant_id = $1 ORDER BY created_at DESC`,
          [auth.tenantId]
        );
    res.json({ credentials: rows });
  } catch (err) {
    next(err);
  }
});

projectsRouter.post('/access-credentials', requireAuth, requireRole('auditor'), async (req, res, next) => {
  try {
    const auth = req.auth!;
    const parsed = CreateAccessCredentialSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Smart Access credential payload.', details: parsed.error.flatten() });
      return;
    }

    if (!parsed.data.scopeConfirmed) {
      res.status(400).json({ error: 'Explicit authorization and scope confirmation is required.' });
      return;
    }

    const db = await getDb();
    const project = await db.queryOne(
      'SELECT id FROM projects WHERE id = $1 AND tenant_id = $2',
      [parsed.data.projectId, auth.tenantId]
    );
    if (!project) {
      res.status(404).json({ error: 'Target project not found in your workspace.' });
      return;
    }

    const env = encryptVaultSecret(JSON.stringify(parsed.data.secretPayload));
    const credId = randomId('cred');
    const nowIso = new Date().toISOString();

    await db.execute(
      `INSERT INTO access_credentials
       (id, tenant_id, project_id, label, access_method, role_name, encrypted_payload, iv_hex, auth_tag_hex,
        key_version, status, authorized_by, scope_confirmed, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'active',$11,$12,$13)`,
      [
        credId,
        auth.tenantId,
        project.id,
        parsed.data.label.trim(),
        parsed.data.accessMethod,
        parsed.data.roleName,
        env.ciphertextHex,
        env.ivHex,
        env.authTagHex,
        env.keyVersion,
        auth.userId,
        true,
        nowIso
      ]
    );

    await recordSecurityLog({
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'vault.credential_stored',
      resourceType: 'access_credential',
      resourceId: credId,
      ipAddress: req.ip,
      metadata: { accessMethod: parsed.data.accessMethod, roleName: parsed.data.roleName }
    });

    res.status(201).json({
      credential: {
        id: credId,
        projectId: project.id,
        label: parsed.data.label.trim(),
        accessMethod: parsed.data.accessMethod,
        roleName: parsed.data.roleName,
        status: 'active',
        keyVersion: env.keyVersion,
        createdAt: nowIso
      }
    });
  } catch (err) {
    next(err);
  }
});

projectsRouter.post(
  '/access-credentials/:id/rotate',
  requireAuth,
  requireRole('auditor'),
  async (req, res, next) => {
    try {
      const auth = req.auth!;
      const secretPayload = req.body.secretPayload;
      if (!secretPayload || typeof secretPayload !== 'object') {
        res.status(400).json({ error: 'Updated secretPayload object is required for rotation.' });
        return;
      }

      const db = await getDb();
      const existing = await db.queryOne(
        'SELECT id FROM access_credentials WHERE id = $1 AND tenant_id = $2',
        [req.params.id, auth.tenantId]
      );
      if (!existing) {
        res.status(404).json({ error: 'Credential not found.' });
        return;
      }

      const env = encryptVaultSecret(JSON.stringify(secretPayload));
      const nowIso = new Date().toISOString();
      await db.execute(
        `UPDATE access_credentials
         SET encrypted_payload = $1, iv_hex = $2, auth_tag_hex = $3, key_version = $4, status = 'active', last_rotated_at = $5
         WHERE id = $6 AND tenant_id = $7`,
        [env.ciphertextHex, env.ivHex, env.authTagHex, env.keyVersion, nowIso, existing.id, auth.tenantId]
      );

      await recordSecurityLog({
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        action: 'vault.credential_rotated',
        resourceType: 'access_credential',
        resourceId: existing.id,
        ipAddress: req.ip
      });

      res.json({ id: existing.id, status: 'active', lastRotatedAt: nowIso });
    } catch (err) {
      next(err);
    }
  }
);

projectsRouter.post(
  '/access-credentials/:id/revoke',
  requireAuth,
  requireRole('auditor'),
  async (req, res, next) => {
    try {
      const auth = req.auth!;
      const db = await getDb();
      const nowIso = new Date().toISOString();
      const updated = await db.execute(
        `UPDATE access_credentials
         SET status = 'revoked', encrypted_payload = 'REVOKED', revoked_at = $1
         WHERE id = $2 AND tenant_id = $3`,
        [nowIso, req.params.id, auth.tenantId]
      );
      if (updated.changes === 0) {
        res.status(404).json({ error: 'Credential not found.' });
        return;
      }

      await recordSecurityLog({
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        action: 'vault.credential_revoked',
        resourceType: 'access_credential',
        resourceId: req.params.id,
        ipAddress: req.ip
      });

      res.json({ id: req.params.id, status: 'revoked', revokedAt: nowIso });
    } catch (err) {
      next(err);
    }
  }
);

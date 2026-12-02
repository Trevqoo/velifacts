import fs from 'node:fs';
import { Router } from 'express';
import {
  AUDIT_MODULES,
  BetaScenario,
  CreateAuditSchema,
  getLocalizedFindingCopy,
  normalizeLocale,
  PLAN_ENTITLEMENTS,
  PlanTier
} from '@aua/shared';
import { getDb } from '../db/adapter';
import { recordSecurityLog, requireAuth, requireRole } from '../security/auth';
import { randomId } from '../security/crypto-vault';
import { assertSafeTargetUrl, SsrfBlockedError } from '../security/ssrf-guard';
import { auditLiveEvents, getAuditLiveHistory } from '../agents/orchestrator';
import { getWorkerRuntimeStats, triggerWorkerTick } from '../services/queue.service';
import { loadHydratedAudit } from '../services/report-export';

export const auditsRouter = Router();

auditsRouter.get('/dashboard/summary', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();

    const projectsRow = await db.queryOne<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM projects WHERE tenant_id = $1',
      [auth.tenantId]
    );
    const auditsRow = await db.queryOne<{ cnt: number; avg_score: number | null }>(
      'SELECT COUNT(*) AS cnt, AVG(score_overall) AS avg_score FROM audits WHERE tenant_id = $1',
      [auth.tenantId]
    );
    const runningRow = await db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM audits
       WHERE tenant_id = $1 AND status IN ('queued','preparing','running','verifying','generating_report')`,
      [auth.tenantId]
    );

    const sevRows = await db.query<{ severity: string; verification_status: string; cnt: number }>(
      `SELECT severity, verification_status, COUNT(*) AS cnt
       FROM findings
       WHERE tenant_id = $1 AND status = 'open'
       GROUP BY severity, verification_status`,
      [auth.tenantId]
    );

    const recentAudits = await db.query<Record<string, any>>(
      `SELECT a.id, a.project_id, p.name AS project_name, p.connection_type, a.mode, a.status,
              a.progress_percent, a.current_stage, a.score_overall, a.created_at, a.completed_at
       FROM audits a
       JOIN projects p ON p.id = a.project_id
       WHERE a.tenant_id = $1
       ORDER BY a.created_at DESC LIMIT 8`,
      [auth.tenantId]
    );

    const spendRow = await db.queryOne<{ total_usd: number; worker_ms: number; browser_ms: number }>(
      `SELECT COALESCE(SUM(total_cost_usd), 0) AS total_usd,
              COALESCE(SUM(worker_ms), 0) AS worker_ms,
              COALESCE(SUM(browser_ms), 0) AS browser_ms
       FROM usage_ledger WHERE tenant_id = $1`,
      [auth.tenantId]
    );

    const severityBreakdown: Record<string, number> = {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      info: 0
    };
    let confirmedOpen = 0;
    let suspectedOpen = 0;

    for (const r of sevRows) {
      severityBreakdown[r.severity] = (severityBreakdown[r.severity] || 0) + Number(r.cnt);
      if (r.verification_status === 'confirmed') confirmedOpen += Number(r.cnt);
      else suspectedOpen += Number(r.cnt);
    }

    res.json({
      totalProjects: Number(projectsRow?.cnt ?? 0),
      totalAudits: Number(auditsRow?.cnt ?? 0),
      activeAudits: Number(runningRow?.cnt ?? 0),
      averageScore: auditsRow?.avg_score != null ? Math.round(Number(auditsRow.avg_score)) : null,
      openFindings: {
        confirmed: confirmedOpen,
        suspected: suspectedOpen,
        bySeverity: severityBreakdown
      },
      usage: {
        totalCostUsd: Number(Number(spendRow?.total_usd ?? 0).toFixed(4)),
        workerSeconds: Math.round(Number(spendRow?.worker_ms ?? 0) / 1000),
        browserSeconds: Math.round(Number(spendRow?.browser_ms ?? 0) / 1000)
      },
      workerPool: getWorkerRuntimeStats(),
      recentAudits
    });
  } catch (err) {
    next(err);
  }
});

auditsRouter.post('/beta/propose-scenarios', requireAuth, (req, res) => {
  const featureName = String(req.body.featureName || 'New Feature').trim();
  const expectedBehavior = String(req.body.expectedBehavior || 'Feature operates reliably without errors.').trim();
  const betaMode = String(req.body.betaMode || 'beta_quick');

  const baseScenarios: BetaScenario[] = [
    {
      id: 'scn_smoke_1',
      category: 'smoke',
      title: `Smoke availability & zero runtime crashes for "${featureName}"`,
      expectedOutcome: 'Target route responds HTTP 200–399 with zero uncaught JS exceptions.'
    },
    {
      id: 'scn_happy_1',
      category: 'happy_path',
      title: `Primary happy-path verification: ${featureName}`,
      expectedOutcome: expectedBehavior.slice(0, 180)
    },
    {
      id: 'scn_mobile_1',
      category: 'mobile',
      title: `Smartphone 390×844 layout & tap-target check for "${featureName}"`,
      expectedOutcome: 'Zero horizontal overflow and touch controls remain accessible.'
    }
  ];

  if (betaMode === 'beta_quick' || betaMode === 'beta_deep') {
    baseScenarios.push(
      {
        id: 'scn_neg_1',
        category: 'negative',
        title: `Negative input / error boundary resilience on "${featureName}"`,
        expectedOutcome: 'No unhandled HTTP 500 stack traces or broken UI state.'
      },
      {
        id: 'scn_perf_1',
        category: 'performance',
        title: `Response latency & asset weight budget check`,
        expectedOutcome: 'TTFB under 800ms and full load within acceptable budget.'
      }
    );
  }

  if (betaMode === 'beta_deep') {
    baseScenarios.push(
      {
        id: 'scn_role_1',
        category: 'role_based',
        title: `Authorized role access check via Smart Test Access`,
        expectedOutcome: 'Authenticated test account accesses permitted scope without privilege leak.'
      },
      {
        id: 'scn_api_1',
        category: 'api',
        title: `Backing API contract & security header consistency`,
        expectedOutcome: 'JSON endpoints enforce expected headers and schema integrity.'
      },
      {
        id: 'scn_reg_1',
        category: 'regression',
        title: `Baseline regression diff against prior project audit`,
        expectedOutcome: 'Zero newly introduced critical or high severity regressions.'
      }
    );
  }

  const workerStats = getWorkerRuntimeStats();
  const queueLoadFactor = workerStats.activeSlots >= workerStats.maxConcurrency ? 1.6 : 1.0;
  const estRangeSec =
    betaMode === 'quick_smoke'
      ? [4, Math.round(10 * queueLoadFactor)]
      : betaMode === 'beta_quick'
        ? [6, Math.round(16 * queueLoadFactor)]
        : [10, Math.round(28 * queueLoadFactor)];

  res.json({
    proposedScenarios: baseScenarios,
    estimatedDurationRangeSeconds: estRangeSec,
    estimateDisclaimer:
      'Estimates reflect current worker concurrency and network responsiveness; actual runtime varies by target complexity.'
  });
});

auditsRouter.get('/audits', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : null;

    const rows = projectId
      ? await db.query(
          `SELECT a.*, p.name AS project_name, p.connection_type, p.target_url
           FROM audits a JOIN projects p ON p.id = a.project_id
           WHERE a.tenant_id = $1 AND a.project_id = $2
           ORDER BY a.created_at DESC LIMIT 50`,
          [auth.tenantId, projectId]
        )
      : await db.query(
          `SELECT a.*, p.name AS project_name, p.connection_type, p.target_url
           FROM audits a JOIN projects p ON p.id = a.project_id
           WHERE a.tenant_id = $1
           ORDER BY a.created_at DESC LIMIT 50`,
          [auth.tenantId]
        );

    res.json({ audits: rows });
  } catch (err) {
    next(err);
  }
});

auditsRouter.post('/audits', requireAuth, requireRole('auditor'), async (req, res, next) => {
  try {
    const auth = req.auth!;
    const parsed = CreateAuditSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid audit configuration.', details: parsed.error.flatten() });
      return;
    }

    const db = await getDb();
    const data = parsed.data;

    const project = await db.queryOne<Record<string, any>>(
      'SELECT * FROM projects WHERE id = $1 AND tenant_id = $2',
      [data.projectId, auth.tenantId]
    );
    if (!project) {
      res.status(404).json({ error: 'Project not found in your workspace.' });
      return;
    }

    if (project.target_url) {
      await assertSafeTargetUrl(project.target_url);
    }

    const tier = (auth.planTier as PlanTier) || 'free';
    const entitlements = PLAN_ENTITLEMENTS[tier] || PLAN_ENTITLEMENTS.free;

    const runningJobs = await db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM audits
       WHERE tenant_id = $1 AND status IN ('queued','preparing','running','verifying','generating_report')`,
      [auth.tenantId]
    );
    if (Number(runningJobs?.cnt ?? 0) >= entitlements.maxConcurrentJobs) {
      res.status(429).json({
        error: `Concurrent job limit reached (${entitlements.maxConcurrentJobs} active job(s) on ${tier} plan). Wait for completion or cancel an active audit.`
      });
      return;
    }

    const modulesList =
      data.mode === 'complete_intelligent' || data.selectedModules.length === 0
        ? AUDIT_MODULES.map((m) => m.id)
        : data.selectedModules;

    const isProd = (data.environmentType || project.environment_type) === 'production';
    const explicitSyntheticAuthOnProd =
      isProd &&
      data.safeNonDestructive === false &&
      Boolean(
        data.authExploration &&
          (data.authExploration.mode === 'register_synthetic' ||
            data.authExploration.mode === 'register_and_login')
      );
    const safeMode = explicitSyntheticAuthOnProd ? false : isProd ? true : data.safeNonDestructive;
    const initialStatus = data.scopeApproved ? 'queued' : 'awaiting_access';
    const nowIso = new Date().toISOString();
    const auditId = randomId('aud');

    const scopePlan = {
      connectionType: project.connection_type,
      targetUrl: project.target_url || null,
      repoUrl: project.repo_url || null,
      modulesToExecute: modulesList,
      safeNonDestructive: safeMode,
      authExploration: data.authExploration || { mode: 'none' },
      inaccessibleDisclosures:
        project.connection_type === 'url'
          ? ['Private server source code and internal database infrastructure are outside URL-only scope.']
          : []
    };

    await db.execute(
      `INSERT INTO audits
       (id, tenant_id, project_id, triggered_by, mode, selected_modules_json, environment_type,
        safe_non_destructive, scope_approved, scope_approved_by, scope_approved_at, scope_plan_json,
        access_credential_ids_json, beta_config_json, baseline_audit_id, status, progress_percent,
        current_stage, queued_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,0,$16,$17,$17)`,
      [
        auditId,
        auth.tenantId,
        project.id,
        auth.userId,
        data.mode,
        JSON.stringify(modulesList),
        data.environmentType || project.environment_type,
        safeMode,
        data.scopeApproved,
        data.scopeApproved ? auth.userId : null,
        data.scopeApproved ? nowIso : null,
        JSON.stringify(scopePlan),
        JSON.stringify(data.accessCredentialIds),
        data.betaConfig ? JSON.stringify(data.betaConfig) : null,
        data.baselineAuditId || null,
        initialStatus,
        nowIso
      ]
    );

    await recordSecurityLog({
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'audit.launched',
      resourceType: 'audit',
      resourceId: auditId,
      ipAddress: req.ip,
      metadata: { mode: data.mode, status: initialStatus, safeMode }
    });

    if (initialStatus === 'queued') {
      setImmediate(() => {
        triggerWorkerTick().catch(() => {});
      });
    }

    const created = await db.queryOne('SELECT * FROM audits WHERE id = $1', [auditId]);
    res.status(201).json({ audit: created, scopePlan });
  } catch (err) {
    if (err instanceof SsrfBlockedError) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
});

auditsRouter.post('/audits/quick-launch', requireAuth, requireRole('auditor'), async (req, res, next) => {
  try {
    const auth = req.auth!;
    const rawUrl = String(req.body?.targetUrl || '').trim();
    if (!rawUrl) {
      res.status(400).json({ error: 'Target URL is required for quick launch.' });
      return;
    }

    const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(normalizedUrl);
    } catch {
      res.status(400).json({ error: 'Invalid URL format.' });
      return;
    }

    await assertSafeTargetUrl(parsedUrl.toString());

    const authModeRaw = String(req.body?.authMode || 'register_and_login');
    const authMode: 'none' | 'register_synthetic' | 'register_and_login' =
      authModeRaw === 'none' || authModeRaw === 'register_synthetic'
        ? authModeRaw
        : 'register_and_login';
    const environmentType =
      req.body?.environmentType === 'staging' || req.body?.environmentType === 'development'
        ? req.body.environmentType
        : 'production';

    const db = await getDb();
    const tier = (auth.planTier as PlanTier) || 'free';
    const entitlements = PLAN_ENTITLEMENTS[tier] || PLAN_ENTITLEMENTS.free;

    const runningJobs = await db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM audits
       WHERE tenant_id = $1 AND status IN ('queued','preparing','running','verifying','generating_report')`,
      [auth.tenantId]
    );
    if (Number(runningJobs?.cnt ?? 0) >= entitlements.maxConcurrentJobs) {
      res.status(429).json({
        error: `Concurrent job limit reached (${entitlements.maxConcurrentJobs} active job(s) on ${tier} plan). Wait for completion or cancel an active audit.`
      });
      return;
    }

    const nowIso = new Date().toISOString();
    let project = await db.queryOne<Record<string, any>>(
      'SELECT * FROM projects WHERE tenant_id = $1 AND target_url = $2 ORDER BY created_at DESC LIMIT 1',
      [auth.tenantId, parsedUrl.toString()]
    );

    if (!project) {
      const currentCount = await db.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM projects WHERE tenant_id = $1',
        [auth.tenantId]
      );
      const customName = String(req.body?.projectName || '').trim();
      const autoName =
        customName ||
        `${parsedUrl.hostname}${parsedUrl.pathname && parsedUrl.pathname !== '/' ? parsedUrl.pathname : ''}`.slice(
          0,
          100
        );

      if (Number(currentCount?.cnt ?? 0) < entitlements.maxProjects) {
        const projectId = randomId('prj');
        await db.execute(
          `INSERT INTO projects
           (id, tenant_id, name, description, connection_type, target_url, repo_url, repo_branch,
            openapi_spec_json, environment_type, detected_stack_json, created_by, created_at, updated_at)
           VALUES ($1,$2,$3,$4,'url',$5,NULL,'main',NULL,$6,'[]',$7,$8,$8)`,
          [
            projectId,
            auth.tenantId,
            autoName,
            `Quick-launched deep audit target (${parsedUrl.origin})`,
            parsedUrl.toString(),
            environmentType,
            auth.userId,
            nowIso
          ]
        );
        project = await db.queryOne<Record<string, any>>('SELECT * FROM projects WHERE id = $1', [projectId]);
      } else {
        // Reuse most recent URL project if tenant is at project cap
        const fallbackProject = await db.queryOne<Record<string, any>>(
          `SELECT * FROM projects WHERE tenant_id = $1 AND connection_type = 'url' ORDER BY updated_at DESC LIMIT 1`,
          [auth.tenantId]
        );
        if (!fallbackProject) {
          res.status(403).json({
            error: `Plan limit reached: your ${tier} plan supports up to ${entitlements.maxProjects} connected projects.`
          });
          return;
        }
        await db.execute(
          'UPDATE projects SET target_url = $1, updated_at = $2 WHERE id = $3',
          [parsedUrl.toString(), nowIso, fallbackProject.id]
        );
        project = await db.queryOne<Record<string, any>>('SELECT * FROM projects WHERE id = $1', [fallbackProject.id]);
      }
    }

    const modulesList = AUDIT_MODULES.map((m) => m.id);
    const safeMode = authMode === 'none';
    const auditId = randomId('aud');
    const scopePlan = {
      connectionType: 'url',
      targetUrl: parsedUrl.toString(),
      repoUrl: null,
      modulesToExecute: modulesList,
      safeNonDestructive: safeMode,
      authExploration: { mode: authMode },
      inaccessibleDisclosures: [
        'Private server source code and internal database infrastructure are outside URL-only scope.'
      ]
    };

    await db.execute(
      `INSERT INTO audits
       (id, tenant_id, project_id, triggered_by, mode, selected_modules_json, environment_type,
        safe_non_destructive, scope_approved, scope_approved_by, scope_approved_at, scope_plan_json,
        access_credential_ids_json, beta_config_json, baseline_audit_id, status, progress_percent,
        current_stage, queued_at, created_at)
       VALUES ($1,$2,$3,$4,'complete_intelligent',$5,$6,$7,$8,$9,$10,$11,'[]',NULL,NULL,'queued',0,'queued',$10,$10)`,
      [
        auditId,
        auth.tenantId,
        project!.id,
        auth.userId,
        JSON.stringify(modulesList),
        environmentType,
        safeMode,
        true,
        auth.userId,
        nowIso,
        JSON.stringify(scopePlan)
      ]
    );

    await recordSecurityLog({
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'audit.quick_launched',
      resourceType: 'audit',
      resourceId: auditId,
      ipAddress: req.ip,
      metadata: { targetUrl: parsedUrl.toString(), authMode, safeMode }
    });

    setImmediate(() => {
      triggerWorkerTick().catch(() => {});
    });

    const created = await db.queryOne('SELECT * FROM audits WHERE id = $1', [auditId]);
    res.status(201).json({ project, audit: created, scopePlan });
  } catch (err) {
    if (err instanceof SsrfBlockedError) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
});

auditsRouter.post('/audits/:id/approve-scope', requireAuth, requireRole('auditor'), async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const nowIso = new Date().toISOString();
    const updated = await db.execute(
      `UPDATE audits
       SET scope_approved = $1, scope_approved_by = $2, scope_approved_at = $3,
           status = 'queued', current_stage = 'queued', queued_at = $3
       WHERE id = $4 AND tenant_id = $5 AND status = 'awaiting_access'`,
      [true, auth.userId, nowIso, req.params.id, auth.tenantId]
    );
    if (updated.changes === 0) {
      res.status(404).json({ error: 'Audit awaiting scope approval not found.' });
      return;
    }
    setImmediate(() => {
      triggerWorkerTick().catch(() => {});
    });
    res.json({ id: req.params.id, status: 'queued' });
  } catch (err) {
    next(err);
  }
});

auditsRouter.post('/audits/:id/cancel', requireAuth, requireRole('auditor'), async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const row = await db.queryOne<Record<string, any>>(
      'SELECT id, status FROM audits WHERE id = $1 AND tenant_id = $2',
      [req.params.id, auth.tenantId]
    );
    if (!row) {
      res.status(404).json({ error: 'Audit not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    if (row.status === 'queued' || row.status === 'awaiting_access') {
      await db.execute(
        `UPDATE audits SET status = 'cancelled', current_stage = 'cancelled', cancel_requested = $1, completed_at = $2 WHERE id = $3`,
        [true, nowIso, row.id]
      );
    } else if (['preparing', 'running', 'verifying', 'generating_report'].includes(row.status)) {
      await db.execute('UPDATE audits SET cancel_requested = $1 WHERE id = $2', [true, row.id]);
    }

    res.json({ id: row.id, cancelRequested: true });
  } catch (err) {
    next(err);
  }
});

auditsRouter.get('/audits/compare/:baseId/:targetId', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const locale = normalizeLocale(String(req.query.locale || auth.preferredLocale));
    const baseLoaded = await loadHydratedAudit(auth.tenantId, req.params.baseId, locale);
    const targetLoaded = await loadHydratedAudit(auth.tenantId, req.params.targetId, locale);

    if (!baseLoaded || !targetLoaded) {
      res.status(404).json({ error: 'One or both audits were not found in your workspace.' });
      return;
    }

    const baseMap = new Map(baseLoaded.bundle.findings.map((f) => [f.fingerprint, f]));
    const targetMap = new Map(targetLoaded.bundle.findings.map((f) => [f.fingerprint, f]));

    const newFindings = targetLoaded.bundle.findings.filter((f) => !baseMap.has(f.fingerprint));
    const resolvedFindings = baseLoaded.bundle.findings.filter((f) => !targetMap.has(f.fingerprint));
    const persistentFindings = targetLoaded.bundle.findings.filter((f) => baseMap.has(f.fingerprint));

    const baseCov = JSON.parse(baseLoaded.bundle.audit.coverage_summary_json || '{}');
    const targetCov = JSON.parse(targetLoaded.bundle.audit.coverage_summary_json || '{}');
    const baseLoad = baseCov?.browserMetrics?.loadEventMs ?? null;
    const targetLoad = targetCov?.browserMetrics?.loadEventMs ?? null;

    res.json({
      baselineAudit: {
        id: baseLoaded.bundle.audit.id,
        createdAt: baseLoaded.bundle.audit.created_at,
        scoreOverall: baseLoaded.bundle.audit.score_overall
      },
      comparedAudit: {
        id: targetLoaded.bundle.audit.id,
        createdAt: targetLoaded.bundle.audit.created_at,
        scoreOverall: targetLoaded.bundle.audit.score_overall
      },
      summary: {
        newFindingsCount: newFindings.length,
        resolvedFindingsCount: resolvedFindings.length,
        persistentFindingsCount: persistentFindings.length,
        scoreDelta:
          Number(targetLoaded.bundle.audit.score_overall ?? 0) -
          Number(baseLoaded.bundle.audit.score_overall ?? 0),
        loadTimeDeltaMs: baseLoad != null && targetLoad != null ? targetLoad - baseLoad : null
      },
      newFindings,
      resolvedFindings,
      persistentFindings
    });
  } catch (err) {
    next(err);
  }
});

auditsRouter.get('/audits/:id', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const locale = normalizeLocale(String(req.query.locale || auth.preferredLocale));
    const loaded = await loadHydratedAudit(auth.tenantId, req.params.id, locale);
    if (!loaded) {
      res.status(404).json({ error: 'Audit not found.' });
      return;
    }

    const { audit, project, agentRuns, findings, artifacts } = loaded.bundle;
    res.json({
      audit: {
        ...audit,
        selectedModules: JSON.parse(audit.selected_modules_json || '[]'),
        scopePlan: JSON.parse(audit.scope_plan_json || '{}'),
        coverageSummary: JSON.parse(audit.coverage_summary_json || '{}'),
        untestedAreas: JSON.parse(audit.untested_areas_json || '[]'),
        executiveSummary: JSON.parse(audit.executive_summary_json || '{}'),
        betaReadiness: audit.beta_readiness_json ? JSON.parse(audit.beta_readiness_json) : null,
        regressionSummary: audit.regression_summary_json ? JSON.parse(audit.regression_summary_json) : null
      },
      project,
      agentRuns: agentRuns.map((r) => ({
        ...r,
        metrics: JSON.parse(r.metrics_json || '{}')
      })),
      findings,
      artifacts: artifacts.map((a) => ({
        id: a.id,
        kind: a.kind,
        filename: a.filename,
        mimeType: a.mime_type,
        byteSize: a.byte_size,
        sha256: a.sha256,
        createdAt: a.created_at
      }))
    });
  } catch (err) {
    next(err);
  }
});

// Live SSE Stream for Real-Time Cross-Device Synchronization
auditsRouter.get('/audits/:id/stream', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const audit = await db.queryOne<Record<string, any>>(
      'SELECT id, status, progress_percent, current_stage, score_overall, error_message FROM audits WHERE id = $1 AND tenant_id = $2',
      [req.params.id, auth.tenantId]
    );
    if (!audit) {
      res.status(404).json({ error: 'Audit not found.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, any>) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    const bufferedEvents = getAuditLiveHistory(audit.id);
    const latestCounters =
      bufferedEvents.length > 0 ? bufferedEvents[bufferedEvents.length - 1].counters : undefined;

    sendEvent({
      auditId: audit.id,
      status: audit.status,
      progressPercent: audit.progress_percent,
      currentStage: audit.current_stage,
      scoreOverall: audit.score_overall,
      errorMessage: audit.error_message,
      historyEvents: bufferedEvents,
      counters: latestCounters,
      timestamp: new Date().toISOString()
    });

    const listener = (evt: Record<string, any>) => {
      sendEvent(evt);
    };
    auditLiveEvents.on(`audit:${audit.id}`, listener);

    const keepAlive = setInterval(() => {
      res.write(': keep-alive\n\n');
    }, 15_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      auditLiveEvents.off(`audit:${audit.id}`, listener);
    });
  } catch (err) {
    next(err);
  }
});

// Findings Explorer & Finding Details
auditsRouter.get('/findings', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const locale = normalizeLocale(String(req.query.locale || auth.preferredLocale));
    const db = await getDb();

    const rows = await db.query<Record<string, any>>(
      `SELECT f.*, p.name AS project_name,
              fl.title AS loc_title, fl.explanation AS loc_explanation,
              fl.business_impact AS loc_impact, fl.recommendation AS loc_recommendation
       FROM findings f
       JOIN projects p ON p.id = f.project_id
       LEFT JOIN finding_localizations fl ON fl.finding_id = f.id AND fl.locale = $2
       WHERE f.tenant_id = $1
       ORDER BY f.created_at DESC LIMIT 200`,
      [auth.tenantId, locale]
    );

    const filtered = rows
      .filter((f) => (!req.query.severity || f.severity === req.query.severity))
      .filter((f) => (!req.query.verification || f.verification_status === req.query.verification))
      .filter((f) => (!req.query.module || f.module === req.query.module))
      .filter((f) => (!req.query.projectId || f.project_id === req.query.projectId))
      .map((f) => {
        const fb = getLocalizedFindingCopy(f.canonical_code, locale);
        return {
          ...f,
          localized: {
            locale,
            title: f.loc_title || fb.title,
            explanation: f.loc_explanation || fb.explanation,
            businessImpact: f.loc_impact || fb.businessImpact,
            recommendation: f.loc_recommendation || fb.recommendation
          },
          evidence: JSON.parse(f.evidence_json || '{}'),
          reproductionSteps: JSON.parse(f.reproduction_steps_json || '[]')
        };
      });

    res.json({ findings: filtered });
  } catch (err) {
    next(err);
  }
});

auditsRouter.get('/findings/:id', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const locale = normalizeLocale(String(req.query.locale || auth.preferredLocale));
    const db = await getDb();

    const f = await db.queryOne<Record<string, any>>(
      `SELECT f.*, p.name AS project_name,
              fl.title AS loc_title, fl.explanation AS loc_explanation,
              fl.business_impact AS loc_impact, fl.recommendation AS loc_recommendation
       FROM findings f
       JOIN projects p ON p.id = f.project_id
       LEFT JOIN finding_localizations fl ON fl.finding_id = f.id AND fl.locale = $3
       WHERE f.id = $1 AND f.tenant_id = $2`,
      [req.params.id, auth.tenantId, locale]
    );

    if (!f) {
      res.status(404).json({ error: 'Finding not found.' });
      return;
    }

    const fb = getLocalizedFindingCopy(f.canonical_code, locale);
    res.json({
      finding: {
        ...f,
        localized: {
          locale,
          title: f.loc_title || fb.title,
          explanation: f.loc_explanation || fb.explanation,
          businessImpact: f.loc_impact || fb.businessImpact,
          recommendation: f.loc_recommendation || fb.recommendation
        },
        evidence: JSON.parse(f.evidence_json || '{}'),
        reproductionSteps: JSON.parse(f.reproduction_steps_json || '[]')
      }
    });
  } catch (err) {
    next(err);
  }
});

auditsRouter.patch('/findings/:id/status', requireAuth, requireRole('developer'), async (req, res, next) => {
  try {
    const auth = req.auth!;
    const status = String(req.body.status || '');
    if (!['open', 'acknowledged', 'resolved', 'false_positive'].includes(status)) {
      res.status(400).json({ error: 'Invalid finding status.' });
      return;
    }
    const db = await getDb();
    const updated = await db.execute(
      'UPDATE findings SET status = $1 WHERE id = $2 AND tenant_id = $3',
      [status, req.params.id, auth.tenantId]
    );
    if (updated.changes === 0) {
      res.status(404).json({ error: 'Finding not found.' });
      return;
    }
    res.json({ id: req.params.id, status });
  } catch (err) {
    next(err);
  }
});

auditsRouter.get('/artifacts/:id', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const db = await getDb();
    const art = await db.queryOne<Record<string, any>>(
      'SELECT * FROM audit_artifacts WHERE id = $1 AND tenant_id = $2',
      [req.params.id, auth.tenantId]
    );
    if (!art || !art.storage_path || !fs.existsSync(art.storage_path)) {
      res.status(404).json({ error: 'Artifact file not found.' });
      return;
    }
    res.setHeader('Content-Type', art.mime_type || 'application/octet-stream');
    res.sendFile(art.storage_path);
  } catch (err) {
    next(err);
  }
});

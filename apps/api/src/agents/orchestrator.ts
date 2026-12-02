import { EventEmitter } from 'node:events';
import {
  AUDIT_MODULES,
  AuditModuleId,
  FINDING_TEMPLATES,
  getLocalizedFindingCopy,
  LiveTelemetryEvent,
  SupportedLocale
} from '@aua/shared';
import { getDb } from '../db/adapter';
import { decryptVaultSecret, randomId } from '../security/crypto-vault';
import { sendLocalizedNotification } from '../services/email.service';
import { runDiscoveryAgent, runPlaywrightBrowserAgents } from './web-agents';
import {
  runApiDataAgent,
  runCodeAnalysisAgent,
  runInfrastructureAgent,
  runSecurityAgent
} from './security-code-api-agents';
import {
  buildReportArtifactsMetadata,
  computeFindingFingerprint,
  runFindingVerificationAgent,
  runFixRecommendationAgent,
  runRegressionAgent
} from './postprocess-agents';
import type { AgentRunRecord, AuditRuntimeContext, DecryptedCredentialItem } from './types';

export const auditLiveEvents = new EventEmitter();
auditLiveEvents.setMaxListeners(200);

const auditLiveHistory = new Map<string, LiveTelemetryEvent[]>();

export function getAuditLiveHistory(auditId: string): LiveTelemetryEvent[] {
  return auditLiveHistory.get(auditId) || [];
}

function recordAuditHistory(auditId: string, events: LiveTelemetryEvent[]): void {
  if (!auditLiveHistory.has(auditId) && auditLiveHistory.size >= 80) {
    const oldestKey = auditLiveHistory.keys().next().value;
    if (oldestKey) auditLiveHistory.delete(oldestKey);
  }
  auditLiveHistory.set(auditId, events);
}

async function persistAgentRun(auditId: string, tenantId: string, r: AgentRunRecord): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO audit_agent_runs
     (id, audit_id, tenant_id, agent_key, agent_name, status, permissions_json, metrics_json, summary_text, error_text, duration_ms, started_at, completed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
    [
      randomId('agrun'),
      auditId,
      tenantId,
      r.agentKey,
      r.agentName,
      r.status,
      JSON.stringify(r.permissions),
      JSON.stringify(r.metrics),
      r.summary,
      r.errorText || null,
      r.durationMs,
      now,
      now
    ]
  );
}

async function updateAuditProgress(
  auditId: string,
  tenantId: string,
  status: string,
  progressPercent: number,
  currentStage: string
): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE audits
     SET status = $1, progress_percent = $2, current_stage = $3, worker_heartbeat_at = $4
     WHERE id = $5`,
    [status, progressPercent, currentStage, new Date().toISOString(), auditId]
  );

  auditLiveEvents.emit(`audit:${auditId}`, {
    auditId,
    tenantId,
    status,
    progressPercent,
    currentStage,
    timestamp: new Date().toISOString()
  });
}

export async function executeClaimedAuditJob(auditRow: Record<string, any>): Promise<void> {
  const db = await getDb();
  const jobStartMs = Date.now();
  const auditId = String(auditRow.id);
  const tenantId = String(auditRow.tenant_id);

  // Clean any partial runs from an earlier interrupted worker attempt
  await db.execute('DELETE FROM audit_agent_runs WHERE audit_id = $1', [auditId]);
  await db.execute('DELETE FROM findings WHERE audit_id = $1', [auditId]);

  const project = await db.queryOne('SELECT * FROM projects WHERE id = $1 AND tenant_id = $2', [
    auditRow.project_id,
    tenantId
  ]);
  if (!project) {
    await db.execute(
      `UPDATE audits SET status = 'failed', error_message = $1, completed_at = $2 WHERE id = $3`,
      ['Project record no longer exists.', new Date().toISOString(), auditId]
    );
    return;
  }

  const tenant = await db.queryOne('SELECT * FROM tenants WHERE id = $1', [tenantId]);
  const spentRow = await db.queryOne<{ spent: number }>(
    'SELECT COALESCE(SUM(total_cost_usd), 0) AS spent FROM usage_ledger WHERE tenant_id = $1',
    [tenantId]
  );
  const spendingLimit = Number(tenant?.spending_limit_usd ?? 5.0);
  const spendingRemainingUsd = Math.max(0, spendingLimit - Number(spentRow?.spent ?? 0));

  // Resolve active modules
  const requestedModules: AuditModuleId[] = JSON.parse(auditRow.selected_modules_json || '[]');
  const activeModules = new Set<AuditModuleId>(
    auditRow.mode === 'complete_intelligent' || requestedModules.length === 0
      ? AUDIT_MODULES.map((m) => m.id)
      : requestedModules
  );

  // Decrypt authorized credentials from Smart Access Vault (never persisted in report)
  const credIds: string[] = JSON.parse(auditRow.access_credential_ids_json || '[]');
  const credentials: DecryptedCredentialItem[] = [];
  for (const cid of credIds) {
    const credRow = await db.queryOne(
      `SELECT * FROM access_credentials
       WHERE id = $1 AND tenant_id = $2 AND project_id = $3 AND status = 'active'`,
      [cid, tenantId, project.id]
    );
    if (credRow) {
      try {
        const plain = decryptVaultSecret({
          ciphertextHex: credRow.encrypted_payload,
          ivHex: credRow.iv_hex,
          authTagHex: credRow.auth_tag_hex
        });
        credentials.push({
          id: credRow.id,
          accessMethod: credRow.access_method,
          roleName: credRow.role_name,
          payload: JSON.parse(plain)
        });
      } catch {}
    }
  }

  const checkCancelled = async (): Promise<boolean> => {
    const cur = await db.queryOne<{ cancel_requested: any }>(
      'SELECT cancel_requested FROM audits WHERE id = $1',
      [auditId]
    );
    return Boolean(cur?.cancel_requested);
  };

  const parsedScopePlan = auditRow.scope_plan_json ? JSON.parse(auditRow.scope_plan_json) : {};

  let currentStatus = 'running';
  let currentProgress = 10;
  let currentStageVal = 'initializing';

  const ctx: AuditRuntimeContext = {
    auditId,
    tenantId,
    projectId: project.id,
    projectName: project.name,
    connectionType: project.connection_type,
    targetUrl: project.target_url,
    repoUrl: project.repo_url,
    repoBranch: project.repo_branch,
    openapiSpecJson: project.openapi_spec_json,
    archiveStoragePath: project.archive_storage_path,
    environmentType: auditRow.environment_type || project.environment_type || 'production',
    mode: auditRow.mode,
    safeNonDestructive: Boolean(auditRow.safe_non_destructive),
    activeModules,
    credentials,
    authExploration: parsedScopePlan?.authExploration || null,
    betaConfig: auditRow.beta_config_json ? JSON.parse(auditRow.beta_config_json) : null,
    baselineAuditId: auditRow.baseline_audit_id || null,
    spendingRemainingUsd,
    discovery: {
      responseHeaders: {},
      setCookies: [],
      detectedStack: [],
      discoveredLinks: [],
      discoveredFormsCount: 0,
      observedApiCalls: [],
      sourceFiles: []
    },
    executedChecks: [],
    liveCounters: {
      pagesExplored: 0,
      checksExecuted: 0,
      interactionsTested: 0,
      apiCallsObserved: 0,
      screenshotsCaptured: 0,
      findingsDetected: 0
    },
    liveEvents: [],
    emitLive: ({ agentKey, level = 'info', phase, progressPercent, targetUrl, screenshotArtifactId, message }) => {
      if (ctx.candidates.length > ctx.liveCounters.findingsDetected) {
        ctx.liveCounters.findingsDetected = ctx.candidates.length;
      }
      if (typeof progressPercent === 'number' && progressPercent > currentProgress) {
        currentProgress = Math.min(99, progressPercent);
      }
      if (phase) {
        currentStageVal = phase;
      }
      const evt: LiveTelemetryEvent = {
        id: randomId('levt'),
        timestamp: new Date().toISOString(),
        phase: currentStageVal,
        agentKey,
        level,
        progressPercent: currentProgress,
        targetUrl,
        screenshotArtifactId,
        message,
        counters: { ...ctx.liveCounters }
      };
      ctx.liveEvents.push(evt);
      if (ctx.liveEvents.length > 140) {
        ctx.liveEvents.splice(0, ctx.liveEvents.length - 140);
      }
      recordAuditHistory(auditId, ctx.liveEvents);

      auditLiveEvents.emit(`audit:${auditId}`, {
        auditId,
        tenantId,
        status: currentStatus,
        progressPercent: currentProgress,
        currentStage: currentStageVal,
        telemetryEvent: evt,
        counters: { ...ctx.liveCounters },
        timestamp: evt.timestamp
      });
    },
    candidates: [],
    untestedAreas: [],
    storageBytesAdded: 0,
    browserDurationMs: 0,
    checkCancelled
  };

  const syncProgress = async (status: string, progressPercent: number, stage: string) => {
    currentStatus = status;
    currentProgress = progressPercent;
    currentStageVal = stage;
    await updateAuditProgress(auditId, tenantId, status, progressPercent, stage);
  };

  // Disclose non-destructive production safety boundary if applicable
  if (ctx.environmentType === 'production' && ctx.safeNonDestructive) {
    ctx.untestedAreas.push(
      'Production Safe Mode active: destructive mutations, fuzzing payloads, and state-altering POST/DELETE requests were intentionally excluded.'
    );
  }

  try {
    if (await checkCancelled()) throw new Error('CANCELLED_BY_USER');

    ctx.emitLive({
      agentKey: 'supervisor',
      level: 'info',
      phase: 'project_discovery',
      progressPercent: 12,
      targetUrl: ctx.targetUrl || ctx.repoUrl || project.name,
      message: {
        en: `Supervisor initialized ${ctx.activeModules.size} audit modules for "${project.name}" (${ctx.environmentType}).`,
        fr: `Superviseur initialisé : déploiement de ${ctx.activeModules.size} modules d’audit autonomes sur « ${project.name} » (${ctx.environmentType}).`,
        de: `Supervisor initialisiert: ${ctx.activeModules.size} autonome Audit-Module für „${project.name}“ (${ctx.environmentType}) gestartet.`
      }
    });

    // Stage 1: Project Discovery (15%)
    await syncProgress('running', 15, 'project_discovery');
    const discRecord = await runDiscoveryAgent(ctx);
    await persistAgentRun(auditId, tenantId, discRecord);

    if (await checkCancelled()) throw new Error('CANCELLED_BY_USER');

    // Stage 2: Security + Code + Infrastructure in parallel (35%)
    await syncProgress('running', 35, 'security_and_code_inspection');
    const [secRecord, codeRecord, infraRecord] = await Promise.all([
      runSecurityAgent(ctx),
      runCodeAnalysisAgent(ctx),
      runInfrastructureAgent(ctx)
    ]);
    await persistAgentRun(auditId, tenantId, secRecord);
    await persistAgentRun(auditId, tenantId, codeRecord);
    await persistAgentRun(auditId, tenantId, infraRecord);

    if (await checkCancelled()) throw new Error('CANCELLED_BY_USER');

    // Stage 3: Isolated Playwright Browser Agents — Multi-Step Auth, Deep Folder Crawl, Perf, Mobile, UX/Axe, Beta (56%)
    await syncProgress('running', 56, 'playwright_browser_verification');
    const browserRecords = await runPlaywrightBrowserAgents(ctx);
    for (const br of browserRecords) {
      await persistAgentRun(auditId, tenantId, br);
    }

    if (await checkCancelled()) throw new Error('CANCELLED_BY_USER');

    // Stage 4: API & Live Network Contract Inspection (78%)
    await syncProgress('running', 78, 'api_contract_inspection');
    const apiRecord = await runApiDataAgent(ctx);
    await persistAgentRun(auditId, tenantId, apiRecord);

    if (await checkCancelled()) throw new Error('CANCELLED_BY_USER');

    // Stage 5: Verification & Fix Recommendations (84%)
    await syncProgress('verifying', 84, 'finding_verification');
    ctx.emitLive({
      agentKey: 'finding_verification',
      level: 'action',
      phase: 'finding_verification',
      progressPercent: 86,
      message: {
        en: `Cross-verifying ${ctx.candidates.length} candidate findings against real HTTP, DOM, and code evidence...`,
        fr: `Contre-vérification des ${ctx.candidates.length} constats candidats face aux preuves HTTP, DOM et captures réelles...`,
        de: `Gegenprüfung von ${ctx.candidates.length} Kandidatenbefunden anhand echter HTTP-, DOM- und Screenshot-Nachweise...`
      }
    });
    const verRecord = await runFindingVerificationAgent(ctx);
    await persistAgentRun(auditId, tenantId, verRecord);

    ctx.emitLive({
      agentKey: 'fix_recommendation',
      level: 'action',
      phase: 'finding_verification',
      progressPercent: 90,
      message: {
        en: `AI Remediation: generating unified .patch diffs & executive code fixes for verified findings...`,
        fr: `Remédiation IA : génération des patchs .patch unifiés et correctifs de code vérifiés...`,
        de: `KI-Korrektur: Erstellung einheitlicher .patch-Diffs und verifizierter Code-Fixes...`
      }
    });
    const { record: fixRecord, aiTelemetry } = await runFixRecommendationAgent(ctx);
    await persistAgentRun(auditId, tenantId, fixRecord);

    // Stage 6: Report Compilation & Regression Diff (94%)
    await syncProgress('generating_report', 94, 'report_generation');
    const reportMeta = buildReportArtifactsMetadata(ctx);
    const { record: regRecord, comparison } = await runRegressionAgent(ctx, reportMeta.scoreOverall);
    await persistAgentRun(auditId, tenantId, regRecord);
    await persistAgentRun(auditId, tenantId, reportMeta.record);

    ctx.liveCounters.checksExecuted = Math.max(ctx.liveCounters.checksExecuted, reportMeta.executedChecks.length);
    ctx.liveCounters.findingsDetected = ctx.candidates.length;
    ctx.emitLive({
      agentKey: 'report_generation',
      level: 'success',
      phase: 'report_generation',
      progressPercent: 98,
      message: {
        en: `Audit synthesis ready — Score ${reportMeta.scoreOverall}/100 (${reportMeta.executedChecks.length} checks documented, ${ctx.candidates.length} findings).`,
        fr: `Synthèse finale prête — Score global ${reportMeta.scoreOverall}/100 (${reportMeta.executedChecks.length} tests documentés, ${ctx.candidates.length} points signalés).`,
        de: `Abschlussbericht bereit — Gesamtwertung ${reportMeta.scoreOverall}/100 (${reportMeta.executedChecks.length} Prüfungen dokumentiert, ${ctx.candidates.length} Befunde).`
      }
    });

    // Persist Canonical Findings + Separated EN/FR/DE Localizations (Strict Deduplication)
    const nowIso = new Date().toISOString();
    const locales: SupportedLocale[] = ['en', 'fr', 'de'];

    const seenCandidateKeys = new Set<string>();
    const uniqueCandidates = ctx.candidates.filter((c) => {
      const key = `${c.canonicalCode}:${c.affectedTarget}`;
      if (seenCandidateKeys.has(key)) return false;
      seenCandidateKeys.add(key);
      return true;
    });

    for (const c of uniqueCandidates) {
      const findingId = randomId('fnd');
      const fp = computeFindingFingerprint(c);
      const tpl = FINDING_TEMPLATES[c.canonicalCode];

      await db.execute(
        `INSERT INTO findings
         (id, audit_id, tenant_id, project_id, canonical_code, fingerprint, module, agent_key, severity,
          verification_status, confidence_score, cwe_id, owasp_category, affected_target, file_path, line_number,
          evidence_json, reproduction_steps_json, verification_notes, patch_diff, fix_status, status, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,'open',$22)`,
        [
          findingId,
          auditId,
          tenantId,
          project.id,
          c.canonicalCode,
          fp,
          c.module,
          c.agentKey,
          c.severity,
          c.verificationStatus,
          c.confidenceScore,
          tpl?.cweId || null,
          tpl?.owaspCategory || null,
          c.affectedTarget,
          c.filePath || null,
          c.lineNumber || null,
          JSON.stringify(c.evidence),
          JSON.stringify(c.reproductionSteps),
          c.verificationNotes || '',
          c.patchDiff || null,
          c.fixStatus || 'suggested',
          nowIso
        ]
      );

      for (const loc of locales) {
        const copy = getLocalizedFindingCopy(c.canonicalCode, loc, c.contextNote);
        await db.execute(
          `INSERT INTO finding_localizations (id, finding_id, locale, title, explanation, business_impact, recommendation)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            randomId('floc'),
            findingId,
            loc,
            copy.title,
            copy.explanation,
            copy.businessImpact,
            copy.recommendation
          ]
        );
      }
    }

    // Coverage calculation
    const allRuns = await db.query<{ status: string }>(
      'SELECT status FROM audit_agent_runs WHERE audit_id = $1',
      [auditId]
    );
    const completedAgents = allRuns.filter((r) => r.status === 'completed').length;
    const failedAgents = allRuns.filter((r) => r.status === 'failed' || r.status === 'timed_out').length;
    const finalStatus = failedAgents > 0 && completedAgents > 0 ? 'partially_completed' : 'completed';

    const coverageSummary = {
      requestedModulesCount: ctx.activeModules.size,
      agentsCompleted: completedAgents,
      agentsSkipped: allRuns.filter((r) => r.status === 'skipped').length,
      agentsFailed: failedAgents,
      browserMetrics: ctx.browserTelemetry || null,
      pillarScores: reportMeta.pillarScores,
      applicationProfile: ctx.applicationProfile || null,
      executedChecks: reportMeta.executedChecks,
      liveCounters: ctx.liveCounters,
      activityTimeline: ctx.liveEvents
    };

    await db.execute(
      `UPDATE audits
       SET status = $1,
           progress_percent = 100,
           current_stage = 'completed',
           coverage_summary_json = $2,
           untested_areas_json = $3,
           executive_summary_json = $4,
           beta_readiness_json = $5,
           regression_summary_json = $6,
           score_overall = $7,
           completed_at = $8,
           worker_heartbeat_at = $8
       WHERE id = $9`,
      [
        finalStatus,
        JSON.stringify(coverageSummary),
        JSON.stringify(ctx.untestedAreas),
        JSON.stringify(reportMeta.executiveSummary),
        reportMeta.betaReadiness ? JSON.stringify(reportMeta.betaReadiness) : null,
        comparison ? JSON.stringify(comparison) : null,
        reportMeta.scoreOverall,
        nowIso,
        auditId
      ]
    );

    // Persist Cost & Usage Ledger
    const workerMs = Date.now() - jobStartMs;
    const infraComputeCost = Number(((workerMs / 1000) * 0.00015).toFixed(6));
    const totalCostUsd = Number((aiTelemetry.costUsd + infraComputeCost).toFixed(6));

    await db.execute(
      `INSERT INTO usage_ledger
       (id, tenant_id, audit_id, ai_model, prompt_tokens, completion_tokens, ai_cost_usd,
        worker_ms, browser_ms, storage_bytes, report_cost_usd, total_cost_usd, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        randomId('use'),
        tenantId,
        auditId,
        aiTelemetry.model,
        aiTelemetry.promptTokens,
        aiTelemetry.completionTokens,
        aiTelemetry.costUsd,
        workerMs,
        ctx.browserDurationMs,
        ctx.storageBytesAdded,
        0,
        totalCostUsd,
        nowIso
      ]
    );

    // Notify trigger user in their preferred locale
    if (auditRow.triggered_by) {
      const user = await db.queryOne('SELECT * FROM users WHERE id = $1', [auditRow.triggered_by]);
      if (user) {
        await sendLocalizedNotification({
          tenantId,
          userId: user.id,
          recipientEmail: user.email,
          auditId,
          locale: (user.preferred_locale as SupportedLocale) || 'en',
          severity: ctx.candidates.some((c) => c.severity === 'critical' || c.severity === 'high')
            ? 'high'
            : 'info',
          sendEmail: true,
          subjectByLocale: {
            en: `[AI Universal Auditor] Audit Completed: ${project.name} (${reportMeta.scoreOverall}/100)`,
            fr: `[AI Universal Auditor] Audit terminé : ${project.name} (${reportMeta.scoreOverall}/100)`,
            de: `[AI Universal Auditor] Audit abgeschlossen: ${project.name} (${reportMeta.scoreOverall}/100)`
          },
          bodyByLocale: reportMeta.executiveSummary
        });
      }
    }

    auditLiveEvents.emit(`audit:${auditId}`, {
      auditId,
      tenantId,
      status: finalStatus,
      progressPercent: 100,
      currentStage: 'completed',
      scoreOverall: reportMeta.scoreOverall,
      timestamp: nowIso
    });
  } catch (err: any) {
    const nowIso = new Date().toISOString();
    const isCancelled = err?.message === 'CANCELLED_BY_USER';
    const nextStatus = isCancelled ? 'cancelled' : 'failed';
    const errMsg = isCancelled ? 'Audit cancelled by user request.' : err?.message || 'Unexpected worker execution error.';

    await db.execute(
      `UPDATE audits
       SET status = $1, current_stage = $1, error_message = $2, completed_at = $3
       WHERE id = $4`,
      [nextStatus, errMsg, nowIso, auditId]
    );

    auditLiveEvents.emit(`audit:${auditId}`, {
      auditId,
      tenantId,
      status: nextStatus,
      progressPercent: auditRow.progress_percent || 0,
      currentStage: nextStatus,
      errorMessage: errMsg,
      timestamp: nowIso
    });
  }
}

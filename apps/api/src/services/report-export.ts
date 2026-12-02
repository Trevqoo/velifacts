import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import JSZip from 'jszip';
import {
  getLocalizedFindingCopy,
  normalizeLocale,
  SupportedLocale
} from '@aua/shared';
import { getDb } from '../db/adapter';

const REPORT_LABELS: Record<
  SupportedLocale,
  {
    reportTitle: string;
    execSummary: string;
    scopeAndEnv: string;
    coverageTitle: string;
    untestedTitle: string;
    findingsTitle: string;
    actionPlanTitle: string;
    confirmed: string;
    suspected: string;
    impact: string;
    remediation: string;
    reproSteps: string;
    evidence: string;
    noFindings: string;
    betaTitle: string;
    disclaimer: string;
  }
> = {
  en: {
    reportTitle: 'AI Universal Auditor — Verified Technical & Executive Audit Report',
    execSummary: '1. Executive Summary & Score',
    scopeAndEnv: '2. Project Scope & Test Environment',
    coverageTitle: '3. Agent Execution & Module Coverage',
    untestedTitle: '4. Untested Areas & Scope Limitations',
    findingsTitle: '5. Verified & Suspected Findings',
    actionPlanTitle: '6. Prioritized Remediation Action Plan',
    confirmed: 'CONFIRMED',
    suspected: 'SUSPECTED',
    impact: 'Business Impact',
    remediation: 'Recommended Fix',
    reproSteps: 'Reproduction Steps',
    evidence: 'Canonical Technical Evidence (Unmodified)',
    noFindings: 'No defects were detected within the authorized and accessible scope.',
    betaTitle: 'Beta Feature Release-Readiness Summary (Advisory)',
    disclaimer:
      'Transparency Notice: Findings reflect actual automated execution at the recorded timestamp. Inaccessible components are never claimed as tested.'
  },
  fr: {
    reportTitle: 'AI Universal Auditor — Rapport d’Audit Technique & Exécutif Vérifié',
    execSummary: '1. Synthèse Exécutive & Score',
    scopeAndEnv: '2. Périmètre du Projet & Environnement',
    coverageTitle: '3. Exécution des Agents & Couverture',
    untestedTitle: '4. Zones Non Testées & Limites de Périmètre',
    findingsTitle: '5. Constats Confirmés & Suspectés',
    actionPlanTitle: '6. Plan d’Action Priorisé',
    confirmed: 'CONFIRMÉ',
    suspected: 'SUSPECTÉ',
    impact: 'Impact Métier',
    remediation: 'Correctif Recommandé',
    reproSteps: 'Étapes de Reproduction',
    evidence: 'Preuve Technique Canonique (Intacte)',
    noFindings: 'Aucune anomalie détectée dans le périmètre accessible et autorisé.',
    betaTitle: 'Synthèse Prêt-à-Publier — Fonctionnalité Bêta (Consultatif)',
    disclaimer:
      'Avis de transparence : Ce rapport reflète uniquement les vérifications réellement exécutées. Les composants inaccessibles sont explicitement signalés.'
  },
  de: {
    reportTitle: 'AI Universal Auditor — Verifizierter Technik- & Management-Auditbericht',
    execSummary: '1. Management-Zusammenfassung & Bewertung',
    scopeAndEnv: '2. Prüfumfang & Testumgebung',
    coverageTitle: '3. Agenten-Ausführung & Modulabdeckung',
    untestedTitle: '4. Ungetestete Bereiche & Systemgrenzen',
    findingsTitle: '5. Bestätigte & Vermutete Befunde',
    actionPlanTitle: '6. Priorisierter Maßnahmenplan',
    confirmed: 'BESTÄTIGT',
    suspected: 'VERMUTET',
    impact: 'Geschäftliche Auswirkung',
    remediation: 'Empfohlene Behebung',
    reproSteps: 'Reproduktionsschritte',
    evidence: 'Kanonischer Technischer Nachweis (Unverändert)',
    noFindings: 'Im autorisierten und zugänglichen Prüfumfang wurden keine Mängel festgestellt.',
    betaTitle: 'Beta-Release-Reifegradbericht (Beratend)',
    disclaimer:
      'Transparenzhinweis: Alle Befunde basieren auf tatsächlicher Ausführung zum Prüfzeitpunkt. Nicht zugängliche Komponenten gelten ausdrücklich als ungetestet.'
  }
};

export interface HydratedAuditBundle {
  audit: Record<string, any>;
  project: Record<string, any>;
  agentRuns: Array<Record<string, any>>;
  findings: Array<Record<string, any>>;
  artifacts: Array<Record<string, any>>;
}

export async function loadHydratedAudit(
  tenantId: string,
  auditId: string,
  localeInput?: string | null
): Promise<{ bundle: HydratedAuditBundle; locale: SupportedLocale } | null> {
  const db = await getDb();
  const locale = normalizeLocale(localeInput);

  const audit = await db.queryOne(
    'SELECT * FROM audits WHERE id = $1 AND tenant_id = $2',
    [auditId, tenantId]
  );
  if (!audit) return null;

  const project = await db.queryOne(
    'SELECT * FROM projects WHERE id = $1 AND tenant_id = $2',
    [audit.project_id, tenantId]
  );
  if (!project) return null;

  const agentRuns = await db.query(
    'SELECT * FROM audit_agent_runs WHERE audit_id = $1 ORDER BY started_at ASC',
    [auditId]
  );

  const rawFindings = await db.query(
    `SELECT f.*, fl.title AS loc_title, fl.explanation AS loc_explanation,
            fl.business_impact AS loc_impact, fl.recommendation AS loc_recommendation
     FROM findings f
     LEFT JOIN finding_localizations fl ON fl.finding_id = f.id AND fl.locale = $2
     WHERE f.audit_id = $1
     ORDER BY CASE f.severity
       WHEN 'critical' THEN 1
       WHEN 'high' THEN 2
       WHEN 'medium' THEN 3
       WHEN 'low' THEN 4
       ELSE 5 END ASC, f.created_at ASC`,
    [auditId, locale]
  );

  const findings = rawFindings.map((f) => {
    const fallback = getLocalizedFindingCopy(f.canonical_code, locale, f.affected_target);
    return {
      ...f,
      localized: {
        locale,
        title: f.loc_title || fallback.title,
        explanation: f.loc_explanation || fallback.explanation,
        businessImpact: f.loc_impact || fallback.businessImpact,
        recommendation: f.loc_recommendation || fallback.recommendation
      },
      evidence: safeJsonParse(f.evidence_json, {}),
      reproductionSteps: safeJsonParse(f.reproduction_steps_json, [])
    };
  });

  const artifacts = await db.query(
    'SELECT * FROM audit_artifacts WHERE audit_id = $1 ORDER BY created_at ASC',
    [auditId]
  );

  return {
    locale,
    bundle: { audit, project, agentRuns, findings, artifacts }
  };
}

function safeJsonParse<T>(raw: any, fallback: T): T {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function buildJsonReport(bundle: HydratedAuditBundle, locale: SupportedLocale): Record<string, any> {
  const { audit, project, agentRuns, findings } = bundle;
  const execSummary = safeJsonParse<Record<string, string>>(audit.executive_summary_json, {});
  const coverage = safeJsonParse<Record<string, any>>(audit.coverage_summary_json, {});
  const untested = safeJsonParse<string[]>(audit.untested_areas_json, []);
  const betaReadiness = safeJsonParse<Record<string, any> | null>(audit.beta_readiness_json, null);
  const regression = safeJsonParse<Record<string, any> | null>(audit.regression_summary_json, null);

  const severityCounts = {
    critical: findings.filter((f) => f.severity === 'critical').length,
    high: findings.filter((f) => f.severity === 'high').length,
    medium: findings.filter((f) => f.severity === 'medium').length,
    low: findings.filter((f) => f.severity === 'low').length,
    info: findings.filter((f) => f.severity === 'info').length
  };

  return {
    schemaVersion: '1.0.0',
    generatedAt: new Date().toISOString(),
    reportLocale: locale,
    project: {
      id: project.id,
      name: project.name,
      connectionType: project.connection_type,
      targetUrl: project.target_url,
      repoUrl: project.repo_url,
      environmentType: project.environment_type,
      detectedStack: safeJsonParse(project.detected_stack_json, [])
    },
    audit: {
      id: audit.id,
      mode: audit.mode,
      status: audit.status,
      scoreOverall: audit.score_overall,
      pillarScores: coverage?.pillarScores || null,
      applicationProfile: coverage?.applicationProfile || null,
      executedChecks: coverage?.executedChecks || [],
      liveCounters: coverage?.liveCounters || null,
      safeNonDestructive: Boolean(audit.safe_non_destructive),
      selectedModules: safeJsonParse(audit.selected_modules_json, []),
      startedAt: audit.started_at,
      completedAt: audit.completed_at,
      executiveSummary: execSummary[locale] || execSummary.en || '',
      coverage,
      untestedAreas: untested,
      betaReadiness,
      regression
    },
    severityCounts,
    confirmedCount: findings.filter((f) => f.verification_status === 'confirmed').length,
    suspectedCount: findings.filter((f) => f.verification_status === 'suspected').length,
    agentExecutionLog: agentRuns.map((r) => ({
      agentKey: r.agent_key,
      agentName: r.agent_name,
      status: r.status,
      durationMs: r.duration_ms,
      summary: r.summary_text,
      metrics: safeJsonParse(r.metrics_json, {})
    })),
    findings: findings.map((f) => ({
      id: f.id,
      canonicalCode: f.canonical_code,
      fingerprint: f.fingerprint,
      module: f.module,
      agentKey: f.agent_key,
      severity: f.severity,
      verificationStatus: f.verification_status,
      confidenceScore: f.confidence_score,
      cweId: f.cwe_id,
      owaspCategory: f.owasp_category,
      affectedTarget: f.affected_target,
      filePath: f.file_path,
      lineNumber: f.line_number,
      localized: f.localized,
      canonicalEvidence: f.evidence,
      reproductionSteps: f.reproductionSteps,
      verificationNotes: f.verification_notes,
      fixStatus: f.fix_status,
      patchDiff: f.patch_diff || null
    })),
    prioritizedActionPlan: findings
      .filter((f) => f.severity !== 'info')
      .slice(0, 10)
      .map((f, index) => ({
        priorityRank: index + 1,
        findingId: f.id,
        severity: f.severity,
        target: f.affected_target,
        action: f.localized.recommendation
      }))
  };
}

export function buildSarifReport(bundle: HydratedAuditBundle, _locale: SupportedLocale): Record<string, any> {
  const { findings } = bundle;
  const uniqueRules = new Map<string, any>();

  for (const f of findings) {
    if (!uniqueRules.has(f.canonical_code)) {
      uniqueRules.set(f.canonical_code, {
        id: f.canonical_code,
        name: f.canonical_code,
        shortDescription: { text: f.localized.title },
        fullDescription: { text: f.localized.explanation },
        help: { text: f.localized.recommendation },
        properties: {
          tags: [f.module, ...(f.cwe_id ? [f.cwe_id] : [])]
        }
      });
    }
  }

  const mapLevel = (sev: string) => {
    if (sev === 'critical' || sev === 'high') return 'error';
    if (sev === 'medium') return 'warning';
    return 'note';
  };

  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'AI Universal Auditor',
            version: '1.0.0',
            informationUri: 'https://ai-universal-auditor.example',
            rules: Array.from(uniqueRules.values())
          }
        },
        results: findings.map((f) => ({
          ruleId: f.canonical_code,
          level: mapLevel(f.severity),
          message: {
            text: `[${f.verification_status.toUpperCase()}] ${f.localized.title}: ${f.localized.explanation}`
          },
          locations: [
            {
              physicalLocation: {
                artifactLocation: {
                  uri: f.file_path || f.affected_target || 'target'
                },
                region: {
                  startLine: f.line_number || 1
                }
              }
            }
          ],
          properties: {
            verificationStatus: f.verification_status,
            confidenceScore: f.confidence_score,
            businessImpact: f.localized.businessImpact
          }
        }))
      }
    ]
  };
}

export function buildUnifiedPatchBundle(bundle: HydratedAuditBundle): string {
  const patches = bundle.findings
    .filter((f) => typeof f.patch_diff === 'string' && f.patch_diff.trim().length > 0)
    .map(
      (f) =>
        `# Finding ${f.id} (${f.canonical_code}) — Fix Status: ${String(f.fix_status).toUpperCase()}\n${f.patch_diff}`
    );

  if (!patches.length) {
    return '# No source-level unified patches generated for this audit scope (e.g., URL-only audit without connected source files).\n';
  }
  return patches.join('\n\n');
}

export function buildAiRemediationPromptsMarkdown(
  bundle: HydratedAuditBundle,
  locale: SupportedLocale
): string {
  const jsonReport = buildJsonReport(bundle, locale);
  const lines: string[] = [
    `# AI Universal Auditor — Ready-to-Use AI Remediation Prompts (${locale.toUpperCase()})`,
    `Project: ${jsonReport.project.name} | Audit ID: ${jsonReport.audit.id} | Overall Score: ${jsonReport.audit.scoreOverall ?? 100}/100`,
    `Generated: ${jsonReport.generatedAt}`,
    ``
  ];

  if (!jsonReport.findings.length) {
    lines.push(`No open findings detected in this audit.`);
    return lines.join('\n');
  }

  jsonReport.findings.forEach((f: any, idx: number) => {
    lines.push(`## Prompt #${idx + 1} — ${f.canonicalCode} [${String(f.severity).toUpperCase()}]`);
    lines.push(`- **Target**: \`${f.affectedTarget}\``);
    lines.push(`- **Title**: ${f.localized.title}`);
    lines.push(`- **Problem Explanation**: ${f.localized.explanation}`);
    lines.push(`- **Required Fix**: ${f.localized.recommendation}`);
    if (f.patchDiff) {
      lines.push(`\n\`\`\`diff\n${f.patchDiff}\n\`\`\``);
    }
    lines.push(
      `\n> **Instruction for AI Coding Assistant (Cursor / Claude / Antigravity)**: Locate the responsible route or component for \`${f.affectedTarget}\`, apply the remediation above cleanly without breaking existing functionality, and verify with automated tests.\n`
    );
  });

  return lines.join('\n');
}

export async function buildPdfReportBuffer(
  bundle: HydratedAuditBundle,
  locale: SupportedLocale
): Promise<Buffer> {
  const labels = REPORT_LABELS[locale];
  const jsonReport = buildJsonReport(bundle, locale);
  const appProfile = jsonReport.audit.applicationProfile || null;
  const executedChecks: any[] = Array.isArray(jsonReport.audit.executedChecks)
    ? jsonReport.audit.executedChecks
    : [];
  const postureGrade =
    appProfile?.interactiveStats?.securityPostureGrade ||
    (Number(jsonReport.audit.pillarScores?.securityProtection ?? 100) >= 90
      ? 'A+'
      : Number(jsonReport.audit.pillarScores?.securityProtection ?? 100) >= 75
        ? 'B'
        : 'D');

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 44, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Executive Dark-Navy Banner Header
    doc.save();
    doc.rect(0, 0, doc.page.width, 96).fill('#0c1322');
    doc.fillColor('#ffffff').fontSize(16).text(labels.reportTitle, 44, 24, { width: 505 });
    doc
      .fillColor('#38bdf8')
      .fontSize(9)
      .text(
        `Audit ID: ${jsonReport.audit.id}  |  Locale: ${locale.toUpperCase()}  |  Score: ${jsonReport.audit.scoreOverall ?? 'N/A'}/100  |  Cyber-Defense Grade: ${postureGrade}`,
        44,
        52
      );
    doc
      .fillColor('#94a3b8')
      .fontSize(8)
      .text(`Generated: ${jsonReport.generatedAt} — ${labels.disclaimer}`, 44, 68, { width: 505 });
    doc.restore();

    doc.y = 114;

    // 1. Executive Summary & 3 Universal Pillars + Cyber-Defense Posture
    doc.fontSize(13).fillColor('#0f172a').text(labels.execSummary, 44);
    doc.moveDown(0.3);
    doc
      .fontSize(10)
      .fillColor('#1e293b')
      .text(
        `Overall Health Score: ${jsonReport.audit.scoreOverall ?? 'N/A'} / 100  |  Cyber-Defense Grade: ${postureGrade}  |  Status: ${jsonReport.audit.status.toUpperCase()}`
      );
    doc.text(
      `Severity Breakdown — Critical: ${jsonReport.severityCounts.critical}, High: ${jsonReport.severityCounts.high}, Medium: ${jsonReport.severityCounts.medium}, Low: ${jsonReport.severityCounts.low}, Info: ${jsonReport.severityCounts.info}`
    );
    if (jsonReport.audit.executiveSummary) {
      doc.moveDown(0.3);
      doc.fontSize(9.5).fillColor('#334155').text(jsonReport.audit.executiveSummary);
    }
    if (jsonReport.audit.pillarScores) {
      const ps = jsonReport.audit.pillarScores;
      doc.moveDown(0.25);
      doc
        .fontSize(9)
        .fillColor('#0f172a')
        .text(
          `3 Universal Pillars — 1. Journeys & Accounts: ${ps.functionalityJourneys}/100  |  2. Cyber-Defense & Data: ${ps.securityProtection}/100  |  3. Speed, Mobile & Quality: ${ps.performanceQuality}/100`
        );
    }
    if (appProfile?.interactiveStats) {
      const st = appProfile.interactiveStats;
      doc.moveDown(0.2);
      doc
        .fontSize(8.5)
        .fillColor('#0369a1')
        .text(
          `Deep Telemetry — Pages Visited: ${st.totalPagesVisited ?? 0} (Authenticated: ${st.authenticatedPagesVisited ?? 0}) | UI Actions: ${st.uiInteractionsTested ?? 0} | APIs Observed: ${st.apiEndpointsObserved ?? 0} | JS Bundles Scanned: ${st.jsBundlesInspected ?? 0} | Dot-File Probes (.env/.git): ${st.sensitivePathsProbed ?? 0}`
        );
    }
    if (appProfile?.purposeSummary?.[locale]) {
      doc.moveDown(0.25);
      doc
        .fontSize(9)
        .fillColor('#1e3a8a')
        .text(appProfile.purposeSummary[locale]);
    }
    doc.moveDown(0.7);

    // 2. Scope, Autonomous Auth & Explored Sitemap
    doc.fontSize(13).fillColor('#0f172a').text(labels.scopeAndEnv);
    doc.moveDown(0.3);
    doc
      .fontSize(9.5)
      .fillColor('#334155')
      .text(`Project: ${jsonReport.project.name} (${jsonReport.project.connectionType})`);
    if (jsonReport.project.targetUrl) {
      doc.text(`Target URL: ${jsonReport.project.targetUrl}`);
    }
    if (jsonReport.project.repoUrl) {
      doc.text(`Repository: ${jsonReport.project.repoUrl}`);
    }
    doc.text(
      `Environment: ${jsonReport.project.environmentType} | Safe Non-Destructive Mode: ${jsonReport.audit.safeNonDestructive}`
    );
    if (Array.isArray(appProfile?.crawledPages) && appProfile.crawledPages.length > 0) {
      doc.moveDown(0.3);
      for (const pg of appProfile.crawledPages.slice(0, 10)) {
        doc
          .fontSize(8.5)
          .fillColor('#475569')
          .text(
            `  • [${pg.authenticated ? 'AUTH' : 'PUBLIC'} | HTTP ${pg.httpStatus} | ${pg.loadMs || 0}ms] ${pg.url} (${pg.title || 'Page'})`
          );
      }
    }
    doc.moveDown(0.7);

    // Beta Readiness if present
    if (jsonReport.audit.betaReadiness) {
      const br = jsonReport.audit.betaReadiness;
      doc.fontSize(13).fillColor('#1448e1').text(labels.betaTitle);
      doc.moveDown(0.2);
      doc
        .fontSize(9.5)
        .fillColor('#1e293b')
        .text(
          `Feature: ${br.featureName} | Executed: ${br.executedCount}, Passed: ${br.passedCount}, Failed: ${br.failedCount}, Blocked: ${br.blockedCount}`
        );
      doc.text(`Advisory Decision: ${br.advisoryDecision} (Human Approval Required)`);
      doc.moveDown(0.7);
    }

    // 3. Complete Executed Checks Verification Matrix (14+ Checks) & Agent Coverage
    doc.fontSize(13).fillColor('#0f172a').text(labels.coverageTitle);
    doc.moveDown(0.3);
    if (executedChecks.length > 0) {
      for (const chk of executedChecks) {
        const statusTag = String(chk.status || 'passed').toUpperCase();
        const titleTxt = chk.title?.[locale] || chk.title?.en || chk.id;
        doc
          .fontSize(8.5)
          .fillColor(chk.status === 'failed' ? '#b91c1c' : chk.status === 'passed' ? '#15803d' : '#475569')
          .text(`• [${statusTag}] ${titleTxt} — ${chk.proof || ''}`);
      }
      doc.moveDown(0.4);
    }
    for (const run of jsonReport.agentExecutionLog) {
      doc
        .fontSize(8.5)
        .fillColor('#334155')
        .text(`• ${run.agentName} [${run.status.toUpperCase()}] (${run.durationMs} ms) — ${run.summary}`);
    }
    doc.moveDown(0.7);

    // 4. Untested Areas
    doc.fontSize(13).fillColor('#0f172a').text(labels.untestedTitle);
    doc.moveDown(0.3);
    if (jsonReport.audit.untestedAreas.length === 0) {
      doc.fontSize(9).fillColor('#334155').text('• All requested in-scope modules completed.');
    } else {
      for (const area of jsonReport.audit.untestedAreas) {
        doc.fontSize(9).fillColor('#475569').text(`• ${area}`);
      }
    }
    doc.moveDown(0.7);

    // 5. Findings + Embedded Unified .patch Diffs
    doc.fontSize(13).fillColor('#0f172a').text(labels.findingsTitle);
    doc.moveDown(0.4);
    if (jsonReport.findings.length === 0) {
      doc.fontSize(10).fillColor('#15803d').text(labels.noFindings);
    } else {
      jsonReport.findings.forEach((f: any, idx: number) => {
        const badge =
          f.verificationStatus === 'confirmed' ? labels.confirmed : labels.suspected;
        doc
          .fontSize(10.5)
          .fillColor('#0f172a')
          .text(
            `#${idx + 1} [${f.severity.toUpperCase()} | ${badge}] ${f.localized.title}`
          );
        doc
          .fontSize(8.5)
          .fillColor('#64748b')
          .text(
            `Code: ${f.canonicalCode} | Module: ${f.module} | Target: ${f.affectedTarget} | Confidence: ${Math.round(Number(f.confidenceScore) * 100)}%`
          );
        doc.moveDown(0.15);
        doc.fontSize(9).fillColor('#334155').text(f.localized.explanation);
        doc.fontSize(9).fillColor('#475569').text(`${labels.impact}: ${f.localized.businessImpact}`);
        doc.fontSize(9).fillColor('#1e3a8a').text(`${labels.remediation}: ${f.localized.recommendation}`);
        if (f.patchDiff) {
          doc
            .fontSize(8)
            .fillColor('#0f766e')
            .text(`Unified Patch (.patch):\n${String(f.patchDiff).slice(0, 320)}`);
        }
        const evCompact = JSON.stringify(f.canonicalEvidence).slice(0, 320);
        doc.fontSize(8).fillColor('#64748b').text(`${labels.evidence}: ${evCompact}`);
        doc.moveDown(0.55);
      });
    }

    // 6. Action Plan
    if (jsonReport.prioritizedActionPlan.length > 0) {
      doc.moveDown(0.4);
      doc.fontSize(13).fillColor('#0f172a').text(labels.actionPlanTitle);
      doc.moveDown(0.3);
      for (const item of jsonReport.prioritizedActionPlan) {
        doc
          .fontSize(9)
          .fillColor('#1e293b')
          .text(`${item.priorityRank}. [${item.severity.toUpperCase()}] ${item.target} -> ${item.action}`);
      }
    }

    doc.end();
  });
}

export async function buildEvidenceZipBuffer(
  bundle: HydratedAuditBundle,
  locale: SupportedLocale
): Promise<Buffer> {
  const zip = new JSZip();
  const jsonObj = buildJsonReport(bundle, locale);
  const sarifObj = buildSarifReport(bundle, locale);
  const pdfBuf = await buildPdfReportBuffer(bundle, locale);
  const patchText = buildUnifiedPatchBundle(bundle);
  const aiPromptsMd = buildAiRemediationPromptsMarkdown(bundle, locale);

  zip.file(`report-${locale}.json`, JSON.stringify(jsonObj, null, 2));
  zip.file(`report-${locale}.pdf`, pdfBuf);
  zip.file('report.sarif.json', JSON.stringify(sarifObj, null, 2));
  zip.file('suggested-fixes.patch', patchText);
  zip.file(`AI-REMEDIATION-PROMPTS-${locale}.md`, aiPromptsMd);

  const screenshotsFolder = zip.folder('screenshots');
  for (const art of bundle.artifacts) {
    if (art.kind === 'screenshot' && art.storage_path && fs.existsSync(art.storage_path)) {
      screenshotsFolder?.file(art.filename, fs.readFileSync(art.storage_path));
    }
  }

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

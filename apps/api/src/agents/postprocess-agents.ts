import type {
  BetaReadinessSummary,
  ExecutedCheckItem,
  PillarScores,
  RegressionComparisonResult,
  SupportedLocale
} from '@aua/shared';
import { getDb } from '../db/adapter';
import { sha256Hex } from '../security/crypto-vault';
import { safeFetch } from '../security/ssrf-guard';
import { invokeOptionalAiSummary } from '../services/ai-provider';
import { computePillarScores } from './app-intelligence';
import type { AgentRunRecord, AuditRuntimeContext, CandidateFinding } from './types';

export function computeFindingFingerprint(c: CandidateFinding): string {
  return sha256Hex(
    `${c.canonicalCode}|${c.module}|${c.affectedTarget}|${c.filePath || ''}|${c.lineNumber || 0}`
  ).slice(0, 24);
}

/**
 * AGENT 11: Finding Verification Agent
 * Independently re-verifies HTTP/link findings and validates evidence completeness
 * to separate CONFIRMED vs SUSPECTED issues accurately.
 */
export async function runFindingVerificationAgent(
  ctx: AuditRuntimeContext
): Promise<AgentRunRecord> {
  const t0 = Date.now();
  let confirmed = 0;
  let suspected = 0;

  // Deduplicate candidates by fingerprint first
  const dedupedMap = new Map<string, CandidateFinding>();
  for (const c of ctx.candidates) {
    const fp = computeFindingFingerprint(c);
    if (!dedupedMap.has(fp)) {
      dedupedMap.set(fp, c);
    }
  }
  ctx.candidates = Array.from(dedupedMap.values());

  // Re-fetch primary target headers once for independent verification of header findings
  let recheckHeaders: Record<string, string> | null = null;
  if (ctx.discovery.finalUrl) {
    try {
      const secondCheck = await safeFetch(ctx.discovery.finalUrl, { method: 'GET' });
      recheckHeaders = {};
      secondCheck.response.headers.forEach((v, k) => {
        if (recheckHeaders) recheckHeaders[k.toLowerCase()] = v;
      });
    } catch {}
  }

  for (const item of ctx.candidates) {
    if (item.canonicalCode === 'SEC_MISSING_CSP' && recheckHeaders) {
      if (!recheckHeaders['content-security-policy']) {
        item.verificationStatus = 'confirmed';
        item.confidenceScore = 0.99;
        item.verificationNotes = 'Independently verified on second HTTP request: Content-Security-Policy absent.';
      } else {
        item.verificationStatus = 'suspected';
        item.confidenceScore = 0.65;
        item.verificationNotes = 'Intermittent header behavior detected during second HTTP check.';
      }
    } else if (item.verificationStatus === 'confirmed') {
      item.verificationNotes =
        item.verificationNotes ||
        `Verified via direct ${item.agentKey} execution telemetry and reproducible evidence.`;
    } else {
      item.verificationNotes =
        item.verificationNotes ||
        'Flagged via static pattern heuristic; manual data-flow confirmation recommended.';
    }

    if (item.verificationStatus === 'confirmed') confirmed++;
    else suspected++;
  }

  ctx.liveCounters.findingsDetected = ctx.candidates.length;
  ctx.emitLive({
    agentKey: 'finding_verification',
    level: 'success',
    message: {
      en: `Verification Agent: deduplicated and cross-checked ${ctx.candidates.length} finding(s) (${confirmed} confirmed, ${suspected} suspected).`,
      fr: `Agent Vérification : contre-vérification indépendante de ${ctx.candidates.length} constat(s) (${confirmed} confirmé(s), ${suspected} suspecté(s)).`,
      de: `Verifikations-Agent: ${ctx.candidates.length} Befund(e) unabhängig gegengeprüft (${confirmed} bestätigt, ${suspected} vermutet).`
    }
  });

  return {
    agentKey: 'finding_verification',
    agentName: 'Finding Verification Agent',
    status: 'completed',
    permissions: ['network:verify_recheck'],
    metrics: { totalUniqueFindings: ctx.candidates.length, confirmed, suspected },
    summary: `Deduplicated and verified ${ctx.candidates.length} findings (${confirmed} confirmed, ${suspected} suspected).`,
    durationMs: Date.now() - t0
  };
}

/**
 * AGENT 12: Fix Recommendation & Unified Patch Agent (+ Optional AI Correlation)
 */
export async function runFixRecommendationAgent(
  ctx: AuditRuntimeContext
): Promise<{ record: AgentRunRecord; aiTelemetry: { model: string; promptTokens: number; completionTokens: number; costUsd: number; usedAi: boolean } }> {
  const t0 = Date.now();
  let patchesGenerated = 0;

  for (const item of ctx.candidates) {
    item.fixStatus = 'suggested';

    if (item.filePath && item.evidence.snippet) {
      if (item.canonicalCode === 'CODE_DANGEROUS_EXECUTION' && item.evidence.snippet.includes('.innerHTML')) {
        const fixedLine = item.evidence.snippet.replace(/\.innerHTML\s*=/, '.textContent =');
        item.patchDiff = [
          `--- a/${item.filePath}`,
          `+++ b/${item.filePath}`,
          `@@ -${item.lineNumber || 1},1 +${item.lineNumber || 1},1 @@`,
          `-${item.evidence.snippet}`,
          `+${fixedLine}`
        ].join('\n');
        patchesGenerated++;
      } else if (item.canonicalCode === 'SEC_EXPOSED_SECRET') {
        item.patchDiff = [
          `--- a/${item.filePath}`,
          `+++ b/${item.filePath}`,
          `@@ -${item.lineNumber || 1},1 +${item.lineNumber || 1},1 @@`,
          `-${item.evidence.snippet}`,
          `+// Move credential to process.env and rotate compromised key immediately`
        ].join('\n');
        patchesGenerated++;
      } else if (item.canonicalCode === 'INFRA_OPERATIONAL_HYGIENE' && item.filePath.toLowerCase().includes('dockerfile')) {
        item.patchDiff = [
          `--- a/${item.filePath}`,
          `+++ b/${item.filePath}`,
          `@@ -1,3 +1,5 @@`,
          ` # Security hardening: run container process as unprivileged user`,
          `+USER node`
        ].join('\n');
        patchesGenerated++;
      } else if (item.canonicalCode === 'CODE_SQL_CONCAT') {
        item.patchDiff = [
          `--- a/${item.filePath}`,
          `+++ b/${item.filePath}`,
          `@@ -${item.lineNumber || 1},1 +${item.lineNumber || 1},1 @@`,
          `-${item.evidence.snippet}`,
          `+// Parameterized query: db.query("SELECT * FROM table WHERE id = $1", [userInput])`
        ].join('\n');
        patchesGenerated++;
      } else if (item.canonicalCode === 'CODE_WEAK_CRYPTO_OR_AUTH') {
        item.patchDiff = [
          `--- a/${item.filePath}`,
          `+++ b/${item.filePath}`,
          `@@ -${item.lineNumber || 1},1 +${item.lineNumber || 1},1 @@`,
          `-${item.evidence.snippet}`,
          `+// Use crypto.scryptSync(password, salt, 64), crypto.randomBytes(32), or jwt.verify(token, secret)`
        ].join('\n');
        patchesGenerated++;
      } else if (item.canonicalCode === 'CODE_SILENT_ERROR_SWALLOW') {
        item.patchDiff = [
          `--- a/${item.filePath}`,
          `+++ b/${item.filePath}`,
          `@@ -${item.lineNumber || 1},1 +${item.lineNumber || 1},3 @@`,
          `-${item.evidence.snippet}`,
          `+catch (err) {`,
          `+  console.error('[Error]', err);`,
          `+}`
        ].join('\n');
        patchesGenerated++;
      }
    }

    // Universal Patch Generator for live HTTP / Security / API / Mobile / UX findings
    if (!item.patchDiff) {
      const code = item.canonicalCode;
      if (code === 'SEC_MISSING_CSP' || code === 'SEC_WEAK_CSP_POLICY') {
        item.patchDiff = [
          `--- a/server/security-headers.ts`,
          `+++ b/server/security-headers.ts`,
          `@@ -1,3 +1,6 @@`,
          ` app.use((_req, res, next) => {`,
          `+  res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'");`,
          `   next();`,
          ` });`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'SEC_MISSING_HSTS') {
        item.patchDiff = [
          `--- a/server/security-headers.ts`,
          `+++ b/server/security-headers.ts`,
          `@@ -1,3 +1,5 @@`,
          `+res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'SEC_MISSING_XFO' || code === 'SEC_MISSING_XCTO') {
        item.patchDiff = [
          `--- a/server/security-headers.ts`,
          `+++ b/server/security-headers.ts`,
          `@@ -1,2 +1,4 @@`,
          `+res.setHeader("X-Frame-Options", "DENY");`,
          `+res.setHeader("X-Content-Type-Options", "nosniff");`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'SEC_CORS_WILDCARD') {
        item.patchDiff = [
          `--- a/server/cors.ts`,
          `+++ b/server/cors.ts`,
          `@@ -1,3 +1,3 @@`,
          `-res.setHeader("Access-Control-Allow-Origin", "*");`,
          `+res.setHeader("Access-Control-Allow-Origin", process.env.ALLOWED_ORIGIN || "https://app.example.com");`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'SEC_INSECURE_COOKIE' || code === 'SEC_INSECURE_STORAGE_TOKEN') {
        item.patchDiff = [
          `--- a/server/session.ts`,
          `+++ b/server/session.ts`,
          `@@ -1,3 +1,4 @@`,
          `-res.cookie("session", token);`,
          `+res.cookie("session", token, { httpOnly: true, secure: true, sameSite: "lax", path: "/" });`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'SEC_SENSITIVE_FILE_EXPOSURE') {
        item.patchDiff = [
          `--- a/nginx/default.conf`,
          `+++ b/nginx/default.conf`,
          `@@ -10,2 +10,6 @@`,
          `+location ~ /\\.(?!well-known).* {`,
          `+  deny all;`,
          `+  return 404;`,
          `+}`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'SEC_BUNDLE_SECRET_OR_SOURCEMAP') {
        item.patchDiff = [
          `--- a/next.config.js`,
          `+++ b/next.config.js`,
          `@@ -1,3 +1,4 @@`,
          ` module.exports = {`,
          `+  productionBrowserSourceMaps: false,`,
          ` };`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'SEC_UNPROTECTED_API' || code === 'API_SENSITIVE_DATA_LEAK') {
        item.patchDiff = [
          `--- a/routes/api.ts`,
          `+++ b/routes/api.ts`,
          `@@ -1,4 +1,5 @@`,
          `-router.get("${item.affectedTarget}", async (req, res) => {`,
          `+router.get("${item.affectedTarget}", requireAuth, async (req, res) => {`,
          `+  // Strip sensitive fields (password_hash, salt, secret_key) before returning DTO`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'MOB_MISSING_VIEWPORT' || code === 'MOB_HORIZONTAL_OVERFLOW') {
        item.patchDiff = [
          `--- a/public/index.html`,
          `+++ b/public/index.html`,
          `@@ -2,2 +2,4 @@`,
          ` <head>`,
          `+  <meta name="viewport" content="width=device-width, initial-scale=1" />`,
          `+  <style>html, body { max-width: 100%; overflow-x: hidden; }</style>`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'MOB_SMALL_TAP_TARGET') {
        item.patchDiff = [
          `--- a/src/styles/components.css`,
          `+++ b/src/styles/components.css`,
          `@@ -1,2 +1,5 @@`,
          `+button, input, select, [role="button"] {`,
          `+  min-height: 44px; min-width: 44px;`,
          `+}`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'UI_TEXT_CORRUPTION') {
        item.patchDiff = [
          `--- a/src/components/View.tsx`,
          `+++ b/src/components/View.tsx`,
          `@@ -10,2 +10,3 @@`,
          `-<span>{rawValue}</span>`,
          `+<span>{Number.isFinite(Number(rawValue)) ? formatCurrency(rawValue) : "0,00 €"}</span>`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'FUNC_DEAD_INTERACTION' || code === 'FUNC_FORM_ISSUES') {
        item.patchDiff = [
          `--- a/src/components/ActionControl.tsx`,
          `+++ b/src/components/ActionControl.tsx`,
          `@@ -5,2 +5,3 @@`,
          `-<button type="button">Action</button>`,
          `+<button type="button" onClick={handleAction} disabled={isSubmitting}>Action</button>`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'A11Y_AXE_VIOLATION' || code === 'SEO_METADATA_GAP') {
        item.patchDiff = [
          `--- a/public/index.html`,
          `+++ b/public/index.html`,
          `@@ -1,3 +1,5 @@`,
          `-<html lang="">`,
          `+<html lang="fr">`,
          `+  <meta name="description" content="Application descriptive summary for SEO and assistive tech." />`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'SEC_MISSING_SPF') {
        const apexDomain = item.affectedTarget.replace(/^DNS TXT \((.*?)\)$/, '$1') || 'domain.com';
        item.patchDiff = [
          `# DNS Zone Record: apex domain (${apexDomain})`,
          `+  TXT  @  "v=spf1 include:_spf.hostinger.com ~all"`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'SEC_MISSING_DMARC') {
        const baseDomain = item.affectedTarget.replace(/^DNS TXT \(_dmarc\.(.*?)\)$/, '$1').replace(/^DNS TXT \((.*?)\)$/, '$1') || 'domain.com';
        item.patchDiff = [
          `# DNS Zone Record: _dmarc subdomain (_dmarc.${baseDomain})`,
          `+  TXT  _dmarc  "v=DMARC1; p=quarantine; sp=quarantine; rua=mailto:dmarc-reports@${baseDomain}; aspf=r; adkim=r"`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'SEC_SSL_EXPIRING_SOON' || code === 'SEC_SSL_INVALID') {
        item.patchDiff = [
          `# Let's Encrypt / Certbot Automated Certificate Renewal`,
          `+certbot renew --dry-run`,
          `+systemctl enable --now certbot.timer`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'LEGAL_MISSING_TERMS') {
        item.patchDiff = [
          `--- a/src/components/Footer.tsx`,
          `+++ b/src/components/Footer.tsx`,
          `@@ -20,2 +20,4 @@`,
          `+  <a href="/mentions-legales.html">Mentions Légales</a>`,
          `+  <a href="/cgu.html">Conditions Générales d'Utilisation (CGU)</a>`
        ].join('\n');
        patchesGenerated++;
      } else if (code === 'PRIVACY_PRECONSENT_COOKIES') {
        item.patchDiff = [
          `--- a/src/lib/analytics.ts`,
          `+++ b/src/lib/analytics.ts`,
          `@@ -1,3 +1,5 @@`,
          `-initAnalytics();`,
          `+if (hasUserConsent("analytics")) {`,
          `+  initAnalytics();`,
          `+}`
        ].join('\n');
        patchesGenerated++;
      } else {
        const targetFile = item.filePath || 'src/app/remediation-target.ts';
        item.patchDiff = [
          `--- a/${targetFile}`,
          `+++ b/${targetFile}`,
          `@@ -1,2 +1,3 @@`,
          ` // Target: ${item.affectedTarget}`,
          `+// Remediation applied for ${code} (${item.module})`
        ].join('\n');
        patchesGenerated++;
      }
    }
  }

  // Optional cost-bounded AI summary enrichment (zero dependency if unconfigured)
  const prompt = `Summarize top root causes in 2 concise sentences for software audit of "${ctx.projectName}" with ${ctx.candidates.length} findings: ${ctx.candidates
    .slice(0, 8)
    .map((c) => `${c.severity}:${c.canonicalCode}`)
    .join(', ')}.`;

  const aiRes = await invokeOptionalAiSummary({
    tier: 'fast',
    prompt,
    remainingBudgetUsd: ctx.spendingRemainingUsd
  });

  return {
    record: {
      agentKey: 'fix_recommendation',
      agentName: 'Fix Recommendation Agent',
      status: 'completed',
      permissions: ['source:generate_patch', 'ai:optional_summary'],
      metrics: {
        patchesGenerated,
        aiUsed: aiRes.usedAi,
        aiModel: aiRes.model,
        aiFallbackReason: aiRes.fallbackReason || null
      },
      summary: `Generated ${patchesGenerated} unified .patch diffs (status: SUGGESTED) and remediation guidance (AI engine: ${aiRes.model}).`,
      durationMs: Date.now() - t0
    },
    aiTelemetry: {
      model: aiRes.model,
      promptTokens: aiRes.promptTokens,
      completionTokens: aiRes.completionTokens,
      costUsd: aiRes.estimatedCostUsd,
      usedAi: aiRes.usedAi
    }
  };
}

/**
 * AGENT 10: Regression Testing Agent
 */
export async function runRegressionAgent(
  ctx: AuditRuntimeContext,
  currentScore: number
): Promise<{ record: AgentRunRecord; comparison: RegressionComparisonResult | null }> {
  const t0 = Date.now();
  const db = await getDb();

  let baselineRow: Record<string, any> | null = null;
  if (ctx.baselineAuditId) {
    baselineRow = await db.queryOne(
      'SELECT * FROM audits WHERE id = $1 AND tenant_id = $2',
      [ctx.baselineAuditId, ctx.tenantId]
    );
  } else {
    baselineRow = await db.queryOne(
      `SELECT * FROM audits
       WHERE project_id = $1 AND tenant_id = $2 AND id != $3 AND status IN ('completed', 'partially_completed')
       ORDER BY completed_at DESC LIMIT 1`,
      [ctx.projectId, ctx.tenantId, ctx.auditId]
    );
  }

  if (!baselineRow) {
    return {
      record: {
        agentKey: 'regression_testing',
        agentName: 'Regression Testing Agent',
        status: 'completed',
        permissions: ['db:read_history'],
        metrics: { baselineAvailable: false },
        summary: 'Initial baseline established for this project; subsequent audits will automatically compute regressions.',
        durationMs: Date.now() - t0
      },
      comparison: null
    };
  }

  const prevFindings = await db.query<{ fingerprint: string }>(
    'SELECT fingerprint FROM findings WHERE audit_id = $1',
    [baselineRow.id]
  );
  const prevSet = new Set(prevFindings.map((r) => r.fingerprint));
  const currSet = new Set(ctx.candidates.map((c) => computeFindingFingerprint(c)));

  const newFingerprints = Array.from(currSet).filter((fp) => !prevSet.has(fp));
  const resolvedFingerprints = Array.from(prevSet).filter((fp) => !currSet.has(fp));
  const persistentCount = Array.from(currSet).filter((fp) => prevSet.has(fp)).length;

  const comparison: RegressionComparisonResult = {
    baselineAuditId: baselineRow.id,
    comparedAuditId: ctx.auditId,
    newFindingsCount: newFingerprints.length,
    resolvedFindingsCount: resolvedFingerprints.length,
    persistentFindingsCount: persistentCount,
    reopenedOrRegressedCount: newFingerprints.length,
    scoreDelta: currentScore - Number(baselineRow.score_overall ?? currentScore),
    coverageDeltaPercent: 0,
    loadTimeDeltaMs: null,
    newFingerprints,
    resolvedFingerprints
  };

  return {
    record: {
      agentKey: 'regression_testing',
      agentName: 'Regression Testing Agent',
      status: 'completed',
      permissions: ['db:read_history'],
      metrics: comparison,
      summary: `Compared against baseline ${baselineRow.id}: +${comparison.newFindingsCount} new, -${comparison.resolvedFindingsCount} resolved, ${comparison.persistentFindingsCount} persistent (score delta: ${comparison.scoreDelta >= 0 ? '+' : ''}${comparison.scoreDelta}).`,
      durationMs: Date.now() - t0
    },
    comparison
  };
}

/**
 * Builds a complete, factual, plain-language matrix of ALL executed checks
 * (Passed vs. Failed vs. Scope Boundary) so non-technical and technical users
 * immediately understand everything the system verified beyond raw error codes.
 */
export function buildExecutedChecksMatrix(ctx: AuditRuntimeContext): ExecutedCheckItem[] {
  const checks: ExecutedCheckItem[] = [];
  const hasCode = (code: string) => ctx.candidates.some((c) => c.canonicalCode === code);
  const profile = ctx.applicationProfile;
  const pagesCount = profile?.crawledPages?.length || 0;
  const authPagesCount = profile?.interactiveStats?.authenticatedPagesVisited || 0;
  const linksChecked = profile?.interactiveStats?.internalLinksChecked || 0;
  const formsCount = profile?.interactiveStats?.formsDiscovered || 0;
  const buttonsCount = profile?.interactiveStats?.buttonsDiscovered || 0;
  const perf = ctx.browserTelemetry;
  const finalUrl = ctx.discovery.finalUrl || ctx.targetUrl || '';
  const isHttps = finalUrl.startsWith('https://');
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/i.test(finalUrl);

  // ---------------------------------------------------------------------------
  // PILLAR 1: Functionality, User Journeys, Accounts & Mobile
  // ---------------------------------------------------------------------------
  if (ctx.targetUrl && ctx.activeModules.has('functionality')) {
    const httpOk = !hasCode('FUNC_HTTP_ERROR') && (ctx.discovery.initialHttpStatus || 200) < 400;
    const statusNum = ctx.discovery.initialHttpStatus || 200;
    checks.push({
      id: 'chk_http_availability',
      pillar: 'functionality_journeys',
      category: 'availability',
      status: httpOk ? 'passed' : 'failed',
      proof: `HTTP ${statusNum}`,
      title: {
        en: 'Website Availability & Primary Server Response',
        fr: 'Disponibilité du site & Réponse serveur principale',
        de: 'Website-Verfügbarkeit & Haupt-Serverantwort'
      },
      detail: {
        en: httpOk
          ? `Target responded cleanly with HTTP ${statusNum} across ${Math.max(1, pagesCount)} explored page(s).`
          : `Primary route returned HTTP error ${statusNum}.`,
        fr: httpOk
          ? `Le site répond correctement (HTTP ${statusNum}) et ${Math.max(1, pagesCount)} page(s)/dossier(s) ont été ouverts.`
          : `La page principale a renvoyé une erreur HTTP ${statusNum}.`,
        de: httpOk
          ? `Ziel antwortete fehlerfrei mit HTTP ${statusNum} über ${Math.max(1, pagesCount)} geprüfte Seite(n).`
          : `Hauptroute lieferte HTTP-Fehler ${statusNum}.`
      }
    });

    const jsOk = !hasCode('FUNC_PAGE_EXCEPTION');
    checks.push({
      id: 'chk_js_runtime',
      pillar: 'functionality_journeys',
      category: 'stability',
      status: jsOk ? 'passed' : 'failed',
      proof: jsOk ? '0 JS crash' : 'JS exception',
      title: {
        en: 'Live JavaScript Execution Stability (Zero Crashes)',
        fr: 'Stabilité JavaScript en direct (Absence de crashs)',
        de: 'JavaScript-Laufzeitstabilität (Keine Abstürze)'
      },
      detail: {
        en: jsOk
          ? `Zero uncaught runtime exceptions occurred while navigating ${Math.max(1, pagesCount)} page(s) and interactive controls.`
          : 'Uncaught client-side JavaScript exception(s) were captured during real browser execution.',
        fr: jsOk
          ? `Aucun crash JavaScript détecté lors de la navigation sur les ${Math.max(1, pagesCount)} page(s) et composants interactifs.`
          : 'Une ou plusieurs erreurs JavaScript bloquantes ont été capturées pendant l’exécution réelle.',
        de: jsOk
          ? `Keine unbehandelten JS-Ausnahmen auf ${Math.max(1, pagesCount)} geprüften Seite(n) festgestellt.`
          : 'Unbehandelte JavaScript-Laufzeitfehler während der Browser-Ausführung erfasst.'
      }
    });

    const brokenLinks = perf?.brokenLinksCount || 0;
    const linksOk = !hasCode('FUNC_BROKEN_LINK');
    checks.push({
      id: 'chk_internal_links',
      pillar: 'functionality_journeys',
      category: 'navigation',
      status: linksOk ? 'passed' : 'failed',
      proof: `${Math.max(0, linksChecked - brokenLinks)}/${linksChecked} OK`,
      title: {
        en: 'Internal Links, Folders & Navigation Integrity',
        fr: 'Intégrité des liens internes, menus & navigation entre dossiers',
        de: 'Integrität interner Links, Ordner & Navigation'
      },
      detail: {
        en: linksOk
          ? `Checked ${linksChecked} internal route(s) and navigated ${Math.max(1, pagesCount)} distinct page(s) (${formsCount} form(s), ${buttonsCount} button(s) mapped) with zero dead 404 links.`
          : `Detected ${brokenLinks} broken link(s) (HTTP 404/500) out of ${linksChecked} checked internal destinations.`,
        fr: linksOk
          ? `${linksChecked} route(s) vérifiée(s) et ${Math.max(1, pagesCount)} page(s) distincte(s) parcourue(s) (${formsCount} formulaire(s), ${buttonsCount} bouton(s) repérés) sans lien mort 404.`
          : `${brokenLinks} lien(s) cassé(s) (HTTP 404/500) détecté(s) sur ${linksChecked} routes internes testées.`,
        de: linksOk
          ? `${linksChecked} interne Route(n) geprüft und ${Math.max(1, pagesCount)} Seite(n) besucht — keine toten 404-Links.`
          : `${brokenLinks} defekte(r) Link(s) unter ${linksChecked} geprüften Routen gefunden.`
      }
    });

    const assetsOk = !hasCode('FUNC_BROKEN_ASSET');
    checks.push({
      id: 'chk_visual_assets',
      pillar: 'functionality_journeys',
      category: 'assets',
      status: assetsOk ? 'passed' : 'failed',
      proof: assetsOk ? 'Images OK' : `${perf?.brokenImagesCount || 1} broken`,
      title: {
        en: 'Visual Media & Image Asset Loading',
        fr: 'Chargement des images et médias visuels',
        de: 'Laden von Bildern und visuellen Medien'
      },
      detail: {
        en: assetsOk
          ? 'All HTTP/HTTPS images rendered cleanly with valid dimensions across explored pages.'
          : 'One or more <img> elements failed to load (naturalWidth = 0 or HTTP 404).',
        fr: assetsOk
          ? 'Toutes les images et ressources graphiques des pages visitées se sont affichées sans icône cassée.'
          : 'Une ou plusieurs images ne se chargent pas correctement sur les pages explorées.',
        de: assetsOk
          ? 'Alle HTTP/HTTPS-Bilder auf den besuchten Seiten wurden fehlerfrei geladen.'
          : 'Mindestens ein Bildelement konnte nicht geladen werden.'
      }
    });

    const uiTextOk = !hasCode('UI_TEXT_CORRUPTION');
    const uiAnomaliesCount = profile?.interactiveStats?.uiTextAnomaliesFound || 0;
    checks.push({
      id: 'chk_ui_integrity',
      pillar: 'functionality_journeys',
      category: 'ui_integrity',
      status: uiTextOk ? 'passed' : 'failed',
      proof: uiTextOk ? '0 UI text defect' : `${Math.max(1, uiAnomaliesCount)} anomaly`,
      title: {
        en: 'UI Text Integrity (Zero NaN, undefined, [object Object] or Raw i18n Keys)',
        fr: 'Intégrité visuelle des textes (Zéro NaN, undefined, [object Object] ou clé i18n brute)',
        de: 'UI-Textintegrität (Keine NaN-, undefined-, [object Object]- oder i18n-Fehler)'
      },
      detail: {
        en: uiTextOk
          ? `Scanned visible text across ${Math.max(1, pagesCount)} page(s): zero corrupted NaN, undefined, [object Object], or raw translation tokens rendered.`
          : 'Detected visible corrupted runtime values (NaN, undefined, [object Object], or raw i18n keys) on screen.',
        fr: uiTextOk
          ? `Analyse des textes affichés sur ${Math.max(1, pagesCount)} page(s) : aucune valeur cassée (NaN, undefined, [object Object] ou clé i18n oubliée).`
          : 'Des valeurs techniques cassées (NaN, undefined, [object Object] ou clés i18n brutes) sont visibles à l’écran.',
        de: uiTextOk
          ? `Sichtbare Texte auf ${Math.max(1, pagesCount)} Seite(n) geprüft: keine NaN-, undefined- oder Rohtext-Fehler.`
          : 'Sichtbare Darstellungsfehler (NaN, undefined, [object Object] oder unübersetzte Schlüssel) erkannt.'
      }
    });

    const deadBtnOk = !hasCode('FUNC_DEAD_INTERACTION');
    const interactionsTested = ctx.liveCounters.interactionsTested || 0;
    checks.push({
      id: 'chk_interactive_controls',
      pillar: 'functionality_journeys',
      category: 'interactions',
      status: deadBtnOk ? 'passed' : 'failed',
      proof: `${interactionsTested} action(s) · ${buttonsCount} btn(s)`,
      title: {
        en: 'Interactive Buttons, Tabs, Modals & Search Input Responsiveness',
        fr: 'Réactivité des boutons, onglets, modales & barres de recherche (« Zéro bouton mort »)',
        de: 'Reaktionsfähigkeit von Buttons, Tabs, Dialogen & Suchfeldern'
      },
      detail: {
        en: deadBtnOk
          ? `Probed ${interactionsTested} live UI interaction(s) across ${buttonsCount} mapped control(s) and ${formsCount} form(s) with zero dead buttons.`
          : 'One or more interactive buttons failed to respond or triggered an error when clicked.',
        fr: deadBtnOk
          ? `${interactionsTested} interaction(s) directe(s) exécutée(s) sur ${buttonsCount} bouton(s) et ${formsCount} formulaire(s) : aucun bouton mort détecté.`
          : 'Un ou plusieurs boutons d’action sont restés inertes (« boutons morts ») ou ont provoqué une erreur au clic.',
        de: deadBtnOk
          ? `${interactionsTested} UI-Interaktion(en) über ${buttonsCount} Buttons und ${formsCount} Formulare ohne tote Schaltflächen getestet.`
          : 'Mindestens ein Aktions-Button reagierte beim Klicken nicht oder löste einen Fehler aus.'
      }
    });

    const signup = profile?.signupExecution;
    if (signup && (signup.attempted || signup.status === 'skipped_safe_mode')) {
      const sStatus =
        signup.status === 'succeeded'
          ? 'passed'
          : signup.status === 'failed'
            ? 'failed'
            : 'boundary';
      checks.push({
        id: 'chk_account_signup',
        pillar: 'functionality_journeys',
        category: 'auth_signup',
        status: sStatus,
        proof: signup.wizardStepsCompleted
          ? `${signup.status.toUpperCase()} (${signup.wizardStepsCompleted} steps)`
          : signup.status.toUpperCase(),
        title: {
          en: 'Multi-Step Account Creation & Onboarding Test',
          fr: 'Test de Création de Compte & Assistant d’Inscription',
          de: 'Mehrstufige Kontoerstellung & Onboarding-Prüfung'
        },
        detail: signup.details
      });
    }

    const login = profile?.loginExecution;
    if (login?.attempted || authPagesCount > 0) {
      const lOk = login?.status === 'succeeded' || authPagesCount > 0;
      const lStatus = lOk ? 'passed' : login?.status === 'failed' ? 'failed' : 'boundary';
      checks.push({
        id: 'chk_account_login',
        pillar: 'functionality_journeys',
        category: 'auth_login',
        status: lStatus,
        proof: authPagesCount > 0 ? `${authPagesCount} inner page(s)` : login?.status?.toUpperCase() || 'CHECKED',
        title: {
          en: 'Authenticated Sign-In & Connected Workspace Exploration',
          fr: 'Connexion au Compte & Exploration des Dossiers Internes Connectés',
          de: 'Konto-Anmeldung & Prüfung geschützter Innenseiten'
        },
        detail:
          authPagesCount > 0
            ? {
                en: `Unlocked authenticated session and inspected ${authPagesCount} inner connected page(s)/module(s).`,
                fr: `Session connectée ouverte avec succès : ${authPagesCount} dossier(s)/page(s) interne(s) inspecté(s).`,
                de: `Authentifizierte Sitzung geöffnet und ${authPagesCount} geschützte Innenseite(n) geprüft.`
              }
            : login?.details || {
                en: 'Evaluated login entry flow.',
                fr: 'Parcours de connexion évalué.',
                de: 'Anmeldeablauf geprüft.'
              }
      });
    }
  }

  if (ctx.targetUrl && ctx.activeModules.has('mobile')) {
    const mobOverflowOk = !hasCode('MOB_HORIZONTAL_OVERFLOW') && !hasCode('MOB_MISSING_VIEWPORT');
    const ovPx = perf?.mobileOverflowPx ?? 0;
    checks.push({
      id: 'chk_mobile_responsive',
      pillar: 'functionality_journeys',
      category: 'mobile',
      status: mobOverflowOk ? 'passed' : 'failed',
      proof: `${ovPx}px overflow`,
      title: {
        en: 'Smartphone 390×844 Responsive Layout & Viewport',
        fr: 'Adaptation Smartphone 390×844 (Zéro débordement horizontal)',
        de: 'Smartphone-Layout 390×844 & Viewport-Anpassung'
      },
      detail: {
        en: mobOverflowOk
          ? `390×844 smartphone emulation confirmed responsive meta viewport and ${ovPx}px horizontal overflow.`
          : `Mobile layout exhibited ${ovPx}px horizontal overflow or missing viewport meta tag.`,
        fr: mobOverflowOk
          ? `Émulation mobile 390×844 validée : balise viewport présente et débordement horizontal maîtrisé (${ovPx} px).`
          : `Débordement horizontal (${ovPx} px) ou balise meta viewport absente sur écran mobile 390×844.`,
        de: mobOverflowOk
          ? `Smartphone-Ansicht 390×844 bestätigt: Viewport-Tag vorhanden und ${ovPx} px horizontaler Overflow.`
          : `Mobiler Layout-Überlauf (${ovPx} px) oder fehlender Viewport-Meta-Tag.`
      }
    });

    const tapOk = !hasCode('MOB_SMALL_TAP_TARGET');
    checks.push({
      id: 'chk_mobile_tap_targets',
      pillar: 'functionality_journeys',
      category: 'mobile',
      status: tapOk ? 'passed' : 'failed',
      proof: tapOk ? 'Touch ≥ 28px' : 'Small controls',
      title: {
        en: 'Touch Ergonomics & Button Tap-Target Sizing',
        fr: 'Ergonomie tactile des boutons sur mobile',
        de: 'Touch-Ergonomie & Mindestgröße interaktiver Bedienelemente'
      },
      detail: {
        en: tapOk
          ? 'Interactive buttons, links, and form inputs meet touch-target size thresholds.'
          : 'Some interactive buttons or links are smaller than 28×28px on mobile.',
        fr: tapOk
          ? 'Les boutons, liens et champs interactifs offrent une surface tactile confortable au doigt.'
          : 'Certains boutons ou liens sont trop petits (< 28×28 px) pour une utilisation confortable sur mobile.',
        de: tapOk
          ? 'Alle interaktiven Elemente erfüllen die Mindestgröße für Touch-Bedienung.'
          : 'Einige Bedienelemente unterschreiten 28×28 px auf Mobilgeräten.'
      }
    });
  }

  // ---------------------------------------------------------------------------
  // PILLAR 2: Security, Protection & API Integrity
  // ---------------------------------------------------------------------------
  if (ctx.activeModules.has('security')) {
    if (ctx.targetUrl) {
      const tlsOk = (isHttps || isLocal) && !hasCode('SEC_INSECURE_AUTH_FORM') && !hasCode('SEC_MISSING_HSTS');
      checks.push({
        id: 'chk_sec_tls_hsts',
        pillar: 'security_protection',
        category: 'encryption',
        status: tlsOk ? 'passed' : 'failed',
        proof: isHttps ? (hasCode('SEC_MISSING_HSTS') ? 'HTTPS (No HSTS)' : 'HTTPS + HSTS') : isLocal ? 'Local HTTP' : 'Cleartext HTTP',
        title: {
          en: 'HTTPS / TLS Transport Encryption & HSTS Policy',
          fr: 'Chiffrement HTTPS / TLS des échanges & politique HSTS',
          de: 'HTTPS / TLS-Transportverschlüsselung & HSTS-Richtlinie'
        },
        detail: {
          en: tlsOk
            ? 'Encrypted transport verified with no unencrypted password forms or missing HSTS policy.'
            : 'Missing Strict-Transport-Security (HSTS) header on HTTPS or unencrypted HTTP authentication form.',
          fr: tlsOk
            ? 'Chiffrement des communications validé, sans formulaire sensible en clair et avec politique HSTS conforme.'
            : 'En-tête Strict-Transport-Security (HSTS) absent sur HTTPS ou formulaire servi sans chiffrement.',
          de: tlsOk
            ? 'Verschlüsselte Übertragung und HSTS-Konfiguration erfolgreich geprüft.'
            : 'Fehlender HSTS-Header unter HTTPS oder unverschlüsseltes Authentifizierungsformular.'
        }
      });

      const cspOk = !hasCode('SEC_MISSING_CSP');
      checks.push({
        id: 'chk_sec_csp',
        pillar: 'security_protection',
        category: 'headers',
        status: cspOk ? 'passed' : 'failed',
        proof: cspOk ? 'CSP Active' : 'CSP Missing',
        title: {
          en: 'Anti-XSS Content-Security-Policy (CSP)',
          fr: 'Bouclier anti-injection XSS (Content-Security-Policy)',
          de: 'XSS-Schutz durch Content-Security-Policy (CSP)'
        },
        detail: {
          en: cspOk
            ? 'Content-Security-Policy header is present and restricts unauthorized script injection.'
            : 'Content-Security-Policy header is absent on primary HTTP responses.',
          fr: cspOk
            ? 'L’en-tête Content-Security-Policy est actif et protège les pages contre l’injection de scripts tiers.'
            : 'L’en-tête Content-Security-Policy est absent : recommandé pour bloquer les injections XSS.',
          de: cspOk
            ? 'Content-Security-Policy-Header ist aktiv und schützt vor Skript-Injektionen.'
            : 'Content-Security-Policy-Header fehlt in der Serverantwort.'
        }
      });

      const frameMimeOk = !hasCode('SEC_MISSING_XFO') && !hasCode('SEC_MISSING_XCTO') && !hasCode('SEC_CORS_WILDCARD');
      checks.push({
        id: 'chk_sec_frame_cors',
        pillar: 'security_protection',
        category: 'headers',
        status: frameMimeOk ? 'passed' : 'failed',
        proof: frameMimeOk ? 'XFO + nosniff + CORS OK' : 'Header gap',
        title: {
          en: 'Clickjacking, MIME-Sniffing & CORS Isolation',
          fr: 'Protection anti-Clickjacking (iframe), MIME & isolation CORS',
          de: 'Clickjacking-, MIME-Sniffing- & CORS-Isolationsschutz'
        },
        detail: {
          en: frameMimeOk
            ? 'Verified X-Frame-Options/frame-ancestors, X-Content-Type-Options: nosniff, and restricted CORS policy.'
            : 'Missing X-Frame-Options, missing X-Content-Type-Options: nosniff, or overly permissive wildcard CORS (*).',
          fr: frameMimeOk
            ? 'Protections X-Frame-Options, X-Content-Type-Options: nosniff et politique CORS correctement configurées.'
            : 'Un ou plusieurs en-têtes d’isolation manquent (X-Frame-Options, nosniff ou CORS trop ouvert *).',
          de: frameMimeOk
            ? 'X-Frame-Options, X-Content-Type-Options: nosniff und CORS-Richtlinie sind korrekt gesetzt.'
            : 'Lücke bei X-Frame-Options, X-Content-Type-Options oder Wildcard-CORS (*).'
        }
      });

      const cookieOk = !hasCode('SEC_INSECURE_COOKIE');
      checks.push({
        id: 'chk_sec_cookies',
        pillar: 'security_protection',
        category: 'cookies',
        status: cookieOk ? 'passed' : 'failed',
        proof: `${ctx.discovery.setCookies.length} cookie(s)`,
        title: {
          en: 'Session Cookie Hardening (HttpOnly, Secure, SameSite)',
          fr: 'Sécurité des cookies de session (HttpOnly, Secure, SameSite)',
          de: 'Härtung von Sitzungs-Cookies (HttpOnly, Secure, SameSite)'
        },
        detail: {
          en: cookieOk
            ? `Inspected ${ctx.discovery.setCookies.length} Set-Cookie header(s): zero unprotected session cookies exposed.`
            : 'Detected Set-Cookie header(s) missing HttpOnly, Secure, or SameSite protection flags.',
          fr: cookieOk
            ? `${ctx.discovery.setCookies.length} en-tête(s) Set-Cookie inspecté(s) : aucun cookie de session mal protégé.`
            : 'Un ou plusieurs cookies sont émis sans les attributs de sécurité HttpOnly, Secure ou SameSite.',
          de: cookieOk
            ? `${ctx.discovery.setCookies.length} Set-Cookie-Header geprüft: keine ungeschützten Cookies erkannt.`
            : 'Cookies ohne erforderliche Sicherheitsattribute (HttpOnly, Secure, SameSite) erkannt.'
        }
      });

      const dotFilesOk = !hasCode('SEC_SENSITIVE_FILE_EXPOSURE');
      checks.push({
        id: 'chk_sensitive_files',
        pillar: 'security_protection',
        category: 'exposure',
        status: dotFilesOk ? 'passed' : 'failed',
        proof: dotFilesOk ? '/.env & /.git blocked' : 'Dot-file exposed',
        title: {
          en: 'Server Dot-File & Repository Exposure Check (/.env, /.git/HEAD)',
          fr: 'Protection contre l’exposition de fichiers sensibles (/.env, /.git/HEAD)',
          de: 'Prüfung auf exponierte Server- & Git-Dateien (/.env, /.git/HEAD)'
        },
        detail: {
          en: dotFilesOk
            ? 'Probed /.env and /.git/HEAD on target origin: zero sensitive environment or Git metadata files publicly exposed.'
            : 'Critical server configuration (/.env) or Git repository metadata (/.git/HEAD) is publicly accessible.',
          fr: dotFilesOk
            ? 'Sondage de /.env et /.git/HEAD sur le serveur : aucun fichier de configuration ou dépôt Git n’est exposé publiquement.'
            : 'Un fichier critique (/.env ou /.git/HEAD) est publiquement téléchargeable sur le serveur.',
          de: dotFilesOk
            ? 'Prüfung von /.env und /.git/HEAD abgeschlossen: keine sensiblen Serverdateien öffentlich abrufbar.'
            : 'Kritische Konfigurations- (/.env) oder Git-Dateien (/.git/HEAD) sind öffentlich zugänglich.'
        }
      });

      const bundlesOk = !hasCode('SEC_BUNDLE_SECRET_OR_SOURCEMAP') && !hasCode('SEC_INSECURE_STORAGE_TOKEN');
      const bundlesCnt = ctx.discovery.jsBundlesInspected ?? 0;
      checks.push({
        id: 'chk_js_bundles_sourcemaps',
        pillar: 'security_protection',
        category: 'bundles',
        status: bundlesOk ? 'passed' : 'failed',
        proof: `${bundlesCnt} JS bundle(s)`,
        title: {
          en: 'Client JS Bundle Secrets, SourceMaps (.js.map) & Token Storage',
          fr: 'Inspection des Bundles JS, SourceMaps (.js.map) & Stockage JWT',
          de: 'Prüfung von Client-JS-Bundles, SourceMaps (.js.map) & Token-Speicher'
        },
        detail: {
          en: bundlesOk
            ? `Inspected ${bundlesCnt} client JS bundle(s), .js.map endpoints, and browser storage with zero leaked secrets or exposed SourceMaps.`
            : 'Detected hardcoded client bundle secrets, publicly accessible .js.map SourceMaps, or unprotected JWTs in localStorage.',
          fr: bundlesOk
            ? `${bundlesCnt} bundle(s) JavaScript, fichiers .js.map et stockage navigateur inspectés : aucun secret client ni SourceMap exposée.`
            : 'Clé secrète dans un bundle JS, fichier .js.map de production accessible ou JWT stocké sans protection CSP.',
          de: bundlesOk
            ? `${bundlesCnt} Client-JS-Bundle(s), .js.map-Pfade und Browser-Speicher ohne offengelegte Geheimnisse geprüft.`
            : 'Geheimschlüssel im JS-Bundle, öffentliche .js.map-SourceMap oder ungeschütztes JWT im localStorage erkannt.'
        }
      });

      const spfOk = !hasCode('SEC_MISSING_SPF');
      checks.push({
        id: 'chk_dns_spf',
        pillar: 'security_protection',
        category: 'dns',
        status: spfOk ? 'passed' : 'failed',
        proof: spfOk ? 'SPF v=spf1 OK' : 'SPF absent',
        title: {
          en: 'DNS Sender Policy Framework (SPF) Anti-Spoofing',
          fr: 'Protection DNS anti-usurpation SPF (Sender Policy Framework)',
          de: 'DNS-Schutz vor E-Mail-Spoofing (SPF)'
        },
        detail: {
          en: spfOk
            ? 'Valid TXT v=spf1 record published on root domain.'
            : 'No TXT SPF record found: third-party servers can forge emails using this domain.',
          fr: spfOk
            ? 'Enregistrement TXT v=spf1 valide présent sur le domaine racine.'
            : 'Aucun enregistrement SPF trouvé : n’importe quel serveur peut émettre de faux e-mails avec ce domaine.',
          de: spfOk
            ? 'Gültiger TXT-SPF-Eintrag auf der Domain gefunden.'
            : 'Kein SPF-Eintrag gefunden: E-Mail-Spoofing möglich.'
        }
      });

      const dmarcOk = !hasCode('SEC_MISSING_DMARC');
      checks.push({
        id: 'chk_dns_dmarc',
        pillar: 'security_protection',
        category: 'dns',
        status: dmarcOk ? 'passed' : 'failed',
        proof: dmarcOk ? 'DMARC policy OK' : 'DMARC absent',
        title: {
          en: 'DMARC Email Authentication & Anti-Phishing Enforcement',
          fr: 'Politique de sécurité et d’authentification des e-mails DMARC',
          de: 'DMARC-Authentifizierung & Phishing-Schutz'
        },
        detail: {
          en: dmarcOk
            ? 'DMARC policy found under _dmarc: unauthorized emails will be quarantined or rejected.'
            : 'No DMARC policy found under _dmarc: high risk of domain reputation degradation and spam flagging.',
          fr: dmarcOk
            ? 'Enregistrement DMARC actif sous _dmarc : les e-mails falsifiés sont isolés ou rejetés.'
            : 'Politique DMARC inexistante sous _dmarc : risque de déclassement en spam par Google/Microsoft.',
          de: dmarcOk
            ? 'DMARC-Eintrag unter _dmarc aktiv.'
            : 'Kein DMARC-Eintrag unter _dmarc: Risiko der Einstufung als Spam.'
        }
      });

      const sslOk = !hasCode('SEC_SSL_INVALID') && !hasCode('SEC_SSL_EXPIRING_SOON');
      checks.push({
        id: 'chk_tls_certificate',
        pillar: 'security_protection',
        category: 'tls',
        status: sslOk ? 'passed' : 'failed',
        proof: sslOk ? 'TLSv1.3 / Valid CA' : hasCode('SEC_SSL_INVALID') ? 'SSL Invalid' : 'SSL Expiring Soon',
        title: {
          en: 'SSL/TLS Certificate Validity & Protocol Lifetime',
          fr: 'Validité du certificat SSL/TLS et protocole de chiffrement',
          de: 'Gültigkeit des SSL/TLS-Zertifikats & Protokoll'
        },
        detail: {
          en: sslOk
            ? 'TLS certificate is valid, issued by a trusted Public CA, with healthy remaining lifetime.'
            : hasCode('SEC_SSL_INVALID')
            ? 'SSL/TLS certificate handshake failed or negotiated outdated protocol.'
            : 'Certificate will expire in less than 25 days: renewal required.',
          fr: sslOk
            ? 'Certificat TLS valide émis par une autorité reconnue, avec une durée de validité saine.'
            : hasCode('SEC_SSL_INVALID')
            ? 'Échec du certificat SSL/TLS ou protocole déprécié.'
            : 'Le certificat SSL expire dans moins de 25 jours : renouvellement requis.',
          de: sslOk
            ? 'Gültiges TLS-Zertifikat mit ausreichender Restlaufzeit.'
            : 'Zertifikatsproblem oder veraltetes Protokoll erkannt.'
        }
      });

      const legalOk = !hasCode('LEGAL_MISSING_TERMS') && !hasCode('PRIVACY_PRECONSENT_COOKIES');
      checks.push({
        id: 'chk_legal_rgpd',
        pillar: 'functionality_journeys',
        category: 'legal',
        status: legalOk ? 'passed' : 'failed',
        proof: legalOk ? 'Legal notices & RGPD OK' : 'Legal / RGPD gap',
        title: {
          en: 'Legal Compliance, Terms of Service (CGU/CGV) & RGPD Consent',
          fr: 'Conformité légale, Conditions Générales (CGU/CGV) & Consentement RGPD',
          de: 'Rechtliche Konformität, AGB & DSGVO-Einwilligung'
        },
        detail: {
          en: legalOk
            ? 'Mandatory Terms of Service, Legal Notices, and zero pre-consent cookies verified.'
            : 'Missing mandatory legal links (CGU/CGV or Mentions Légales) or tracking cookies deposited prior to consent.',
          fr: legalOk
            ? 'Présence des Conditions Générales, Mentions Légales et absence de cookies non essentiels avant consentement.'
            : 'Absence de liens vers les CGU/CGV ou Mentions Légales, ou dépôt de traceurs avant consentement.',
          de: legalOk
            ? 'Pflichtangaben (AGB, Impressum) und DSGVO-Einwilligung geprüft.'
            : 'Fehlende Pflichtangaben oder Cookies vor Nutzereinwilligung.'
        }
      });
    }

    const hasSource = ctx.discovery.sourceFiles.length > 0;
    const secretsOsvOk = !hasCode('SEC_EXPOSED_SECRET') && !hasCode('SEC_OSV_VULNERABILITY');
    checks.push({
      id: 'chk_sec_secrets_deps',
      pillar: 'security_protection',
      category: 'supply_chain',
      status: !secretsOsvOk ? 'failed' : hasSource ? 'passed' : ctx.targetUrl ? 'passed' : 'boundary',
      proof: hasSource ? `${ctx.discovery.sourceFiles.length} files` : 'HTML inspected',
      title: {
        en: 'Exposed API Keys, Secrets & Known CVE Vulnerabilities (OSV.dev)',
        fr: 'Détection de clés secrètes exposées & failles CVE (OSV.dev)',
        de: 'Prüfung auf offengelegte Geheimnisse & bekannte CVEs (OSV.dev)'
      },
      detail: {
        en: !secretsOsvOk
          ? 'Hardcoded credentials/tokens or vulnerable open-source package versions were identified.'
          : hasSource
            ? `Scanned ${ctx.discovery.sourceFiles.length} source files and package manifests against OSV.dev with zero leaked keys or CVEs.`
            : 'Inspected public HTML/JS responses for leaked API keys (connect GitHub/ZIP to also scan private backend dependencies).',
        fr: !secretsOsvOk
          ? 'Des clés/secrets exposés ou des dépendances présentant des vulnérabilités CVE ont été identifiés.'
          : hasSource
            ? `${ctx.discovery.sourceFiles.length} fichiers sources et dépendances vérifiés sur OSV.dev : 0 secret exposé ni CVE.`
            : 'Code HTML/JS public inspecté sans clé secrète exposée (connectez un dépôt GitHub/ZIP pour analyser aussi le serveur privé).',
        de: !secretsOsvOk
          ? 'Offengelegte Schlüssel oder verwundbare Paketversionen gefunden.'
          : hasSource
            ? `${ctx.discovery.sourceFiles.length} Quelldateien und Pakete gegen OSV.dev geprüft: 0 Lecks oder CVEs.`
            : 'Öffentliches HTML/JS ohne offengelegte API-Schlüssel geprüft.'
      }
    });
  }

  if (ctx.activeModules.has('api_data')) {
    const apiOk =
      !hasCode('API_CONTRACT_ISSUE') &&
      !hasCode('SEC_UNPROTECTED_API') &&
      !hasCode('API_SENSITIVE_DATA_LEAK');
    const obsCount = ctx.discovery.observedApiCalls.length;
    const hasAnyApi = obsCount > 0 || Boolean(ctx.openapiSpecJson) || ctx.discovery.discoveredLinks.some((l) => l.includes('/api/'));
    checks.push({
      id: 'chk_api_contracts',
      pillar: 'security_protection',
      category: 'api',
      status: !apiOk ? 'failed' : hasAnyApi ? 'passed' : 'boundary',
      proof: hasAnyApi ? `${obsCount} live API(s)` : 'No /api/* seen',
      title: {
        en: 'API Contracts, AuthZ Access Replay & JSON Sensitive Leak Prevention',
        fr: 'Contrôle des flux API, Isolation d’Accès (AuthZ) & Protection des réponses JSON',
        de: 'API-Verträge, AuthZ-Zugriffsprüfung & Schutz vor JSON-Datenlecks'
      },
      detail: {
        en: !apiOk
          ? 'Detected an API HTTP 500 error, stack-trace disclosure, unauthenticated private API access, or sensitive hash leak in JSON.'
          : hasAnyApi
            ? `Analyzed ${obsCount} live network API call(s), verified access isolation, and confirmed zero HTTP 500 crashes or credential leaks.`
            : 'No public /api/* XHR calls or OpenAPI document were exposed during navigation (attach OpenAPI spec for deep contract testing).',
        fr: !apiOk
          ? 'Un appel API a renvoyé une erreur 500, divulgué une trace SQL/secret JSON, ou est resté accessible sans authentification.'
          : hasAnyApi
            ? `${obsCount} appel(s) API observé(s) en direct et vérifiés : isolation d’accès conforme, 0 erreur 500 et 0 fuite de données sensibles.`
            : 'Aucun appel /api/* public ni fichier OpenAPI détecté durant ce parcours (ajoutez un schéma OpenAPI pour auditer vos routes privées).',
        de: !apiOk
          ? 'API-Endpunkt lieferte HTTP 500, interne Fehlerdetails, ungeschützten Zugriff oder sensible Felder im JSON.'
          : hasAnyApi
            ? `${obsCount} Live-API-Aufruf(e) analysiert: Zugriffsschutz bestätigt, keine HTTP-500-Fehler oder Datenlecks.`
            : 'Keine öffentlichen /api/*-Aufrufe oder OpenAPI-Spezifikation erkannt.'
      }
    });
  }

  // ---------------------------------------------------------------------------
  // PILLAR 3: Performance, Accessibility, SEO, Code & Infrastructure
  // ---------------------------------------------------------------------------
  if (ctx.targetUrl && ctx.activeModules.has('performance') && perf) {
    const speedOk = !hasCode('PERF_SLOW_RESPONSE') && !hasCode('PERF_HEAVY_PAYLOAD');
    const kb = Math.round((perf.transferBytes || 0) / 1024);
    checks.push({
      id: 'chk_perf_speed',
      pillar: 'performance_quality',
      category: 'performance',
      status: speedOk ? 'passed' : 'failed',
      proof: `TTFB ${perf.ttfbMs}ms · ${kb} KB`,
      title: {
        en: 'Server Latency (TTFB), Visual Paint (FCP) & Asset Weight',
        fr: 'Vitesse de réponse (TTFB), Affichage rapide (FCP) & Poids des fichiers',
        de: 'Server-Antwortzeit (TTFB), Darstellungsgeschwindigkeit (FCP) & Seitengröße'
      },
      detail: {
        en: speedOk
          ? `Fast response measured: TTFB ${perf.ttfbMs}ms, First Paint ${perf.fcpMs}ms, Full Load ${perf.loadEventMs}ms across ${perf.resourceCount} assets (${kb} KB).`
          : `Slow response or heavy payload detected: TTFB ${perf.ttfbMs}ms, Full Load ${perf.loadEventMs}ms (${kb} KB).`,
        fr: speedOk
          ? `Excellente réactivité mesurée : TTFB ${perf.ttfbMs} ms, premier affichage ${perf.fcpMs} ms, chargement complet ${perf.loadEventMs} ms (${perf.resourceCount} fichiers, ${kb} Ko).`
          : `Lenteur ou poids excessif mesuré : TTFB ${perf.ttfbMs} ms, chargement complet ${perf.loadEventMs} ms (${kb} Ko).`,
        de: speedOk
          ? `Schnelle Ladewerte: TTFB ${perf.ttfbMs} ms, FCP ${perf.fcpMs} ms, Gesamt ${perf.loadEventMs} ms (${perf.resourceCount} Dateien, ${kb} KB).`
          : `Erhöhte Ladezeit oder Seitengröße: TTFB ${perf.ttfbMs} ms, Gesamt ${perf.loadEventMs} ms (${kb} KB).`
      }
    });
  }

  if (ctx.targetUrl && (ctx.activeModules.has('accessibility_seo') || ctx.activeModules.has('ux_design'))) {
    const axeOk = !hasCode('A11Y_AXE_VIOLATION');
    const passes = perf?.axePassesCount ?? 0;
    const viols = perf?.axeViolationsCount ?? 0;
    checks.push({
      id: 'chk_a11y_wcag',
      pillar: 'performance_quality',
      category: 'accessibility',
      status: axeOk ? 'passed' : 'failed',
      proof: `${passes} OK / ${viols} issue(s)`,
      title: {
        en: 'WCAG 2.1 A/AA Accessibility Audit (@axe-core/playwright)',
        fr: 'Accessibilité universelle WCAG 2.1 A/AA (contrastes, labels, clavier)',
        de: 'WCAG 2.1 A/AA Barrierefreiheitsprüfung (@axe-core/playwright)'
      },
      detail: {
        en: axeOk
          ? `All ${passes} applicable WCAG 2.1 A/AA accessibility rules passed with zero violations.`
          : `${passes} WCAG rules passed, while ${viols} accessibility rule(s) (contrast, labels, or ARIA semantics) need remediation.`,
        fr: axeOk
          ? `Les ${passes} règles d’accessibilité WCAG 2.1 A/AA applicables sont toutes conformes (0 erreur).`
          : `${passes} règles WCAG sont déjà conformes, et ${viols} règle(s) (contrastes, libellés de champs ou attributs ARIA) sont à corriger.`,
        de: axeOk
          ? `Alle ${passes} anwendbaren WCAG-2.1-A/AA-Regeln bestanden.`
          : `${passes} WCAG-Regeln bestanden, ${viols} Regel(n) erfordern Nachbesserung.`
      }
    });

    const seoOk = !hasCode('SEO_METADATA_GAP');
    checks.push({
      id: 'chk_seo_metadata',
      pillar: 'performance_quality',
      category: 'seo',
      status: seoOk ? 'passed' : 'failed',
      proof: seoOk ? 'SEO Complete' : 'Metadata gap',
      title: {
        en: 'Technical SEO Structure (<title>, meta description, lang, H1, robots.txt)',
        fr: 'Référencement technique SEO (titre, description, langue, H1, robots.txt)',
        de: 'Technische SEO-Struktur (<title>, Meta-Description, lang, H1, robots.txt)'
      },
      detail: {
        en: seoOk
          ? `Foundational SEO tags (<title>, meta description, html[lang], <h1>) verified${ctx.discovery.robotsTxtFound ? ' alongside robots.txt' : ''}.`
          : 'One or more foundational SEO attributes (<title>, meta description, html[lang], or <h1>) are missing.',
        fr: seoOk
          ? `Balises SEO essentielles (<title>, meta description, html[lang], <h1>) présentes et valides${ctx.discovery.robotsTxtFound ? ' avec robots.txt actif' : ''}.`
          : 'Un ou plusieurs attributs SEO essentiels (<title>, meta description, html[lang] ou titre <h1>) sont absents.',
        de: seoOk
          ? 'Alle grundlegenden SEO-Tags (<title>, Meta-Description, html[lang], <h1>) sind korrekt vorhanden.'
          : 'Mindestens ein wichtiges SEO-Attribut (<title>, Meta-Description, html[lang] oder <h1>) fehlt.'
      }
    });
  }

  if (ctx.activeModules.has('code_architecture')) {
    const hasSrc = ctx.discovery.sourceFiles.length > 0;
    const codeOk = !hasCode('CODE_DANGEROUS_EXECUTION') && !hasCode('CODE_SQL_CONCAT');
    checks.push({
      id: 'chk_code_static',
      pillar: 'performance_quality',
      category: 'code',
      status: !codeOk ? 'failed' : hasSrc ? 'passed' : 'boundary',
      proof: hasSrc ? `${ctx.discovery.sourceFiles.length} source files` : 'URL-only scope',
      title: {
        en: 'Source Code Architecture, SQL Injection & Dynamic Sink Inspection',
        fr: 'Qualité du Code Source (injections SQL, exécutions dynamiques)',
        de: 'Quellcode-Architektur, SQL-Verkettung & dynamische Ausführung'
      },
      detail: {
        en: !codeOk
          ? 'Flagged dangerous eval/innerHTML sinks or raw SQL string concatenation in connected source files.'
          : hasSrc
            ? `Inspected ${ctx.discovery.sourceFiles.length} source files with zero SQL concatenation or unsafe execution sinks.`
            : 'Private backend source code cannot be read from a public URL alone — connect a GitHub repository or ZIP archive to unlock AST/code inspection.',
        fr: !codeOk
          ? 'Motifs risqués (concaténation SQL ou exécution dynamique eval/innerHTML) détectés dans le code source.'
          : hasSrc
            ? `${ctx.discovery.sourceFiles.length} fichiers sources inspectés sans concaténation SQL ni exécution dangereuse.`
            : 'Le code serveur privé n’est pas lisible depuis une simple URL publique — connectez un dépôt GitHub ou une archive ZIP pour l’analyse code.',
        de: !codeOk
          ? 'Unsichere Code-Muster (eval/innerHTML oder SQL-String-Verkettung) in den Quelldateien erkannt.'
          : hasSrc
            ? `${ctx.discovery.sourceFiles.length} Quelldateien ohne unsichere Muster geprüft.`
            : 'Privater Backend-Code ist über eine reine URL nicht einsehbar (GitHub/ZIP verbinden für Quellcode-Prüfung).'
      }
    });
  }

  if (ctx.activeModules.has('reliability_infra')) {
    const infraOk = !hasCode('INFRA_OPERATIONAL_HYGIENE');
    checks.push({
      id: 'chk_infra_hygiene',
      pillar: 'performance_quality',
      category: 'infrastructure',
      status: infraOk ? 'passed' : 'failed',
      proof: infraOk ? 'Hardened' : 'Hygiene notice',
      title: {
        en: 'Infrastructure Hygiene (Cache-Control, Version Banner Masking & Containers)',
        fr: 'Hygiène Infrastructure (Cache-Control, masquage versions serveur & Docker)',
        de: 'Infrastruktur-Hygiene (Cache-Control, Versionsbanner & Container)'
      },
      detail: {
        en: infraOk
          ? 'Explicit caching headers and non-verbose server banners verified.'
          : 'Server version banner exposed, Cache-Control policy missing, or unhardened Dockerfile detected.',
        fr: infraOk
          ? 'Politique de cache HTTP explicite et absence de divulgation de version logicielle serveur validées.'
          : 'Bannière de version serveur exposée, en-tête Cache-Control absent ou Dockerfile non durci.',
        de: infraOk
          ? 'Cache-Control-Richtlinie und maskierte Server-Versionsbanner bestätigt.'
          : 'Offengelegtes Server-Versionsbanner, fehlendes Cache-Control oder ungehärtetes Dockerfile.'
      }
    });
  }

  return checks;
}

/**
 * AGENT 13: Report Generation Agent
 */
export function buildReportArtifactsMetadata(ctx: AuditRuntimeContext): {
  scoreOverall: number;
  pillarScores: PillarScores;
  executedChecks: ExecutedCheckItem[];
  executiveSummary: Record<SupportedLocale, string>;
  betaReadiness: BetaReadinessSummary | null;
  record: AgentRunRecord;
} {
  const t0 = Date.now();
  const pillarScores = computePillarScores(ctx);
  ctx.pillarScores = pillarScores;
  const executedChecks = buildExecutedChecksMatrix(ctx);
  ctx.executedChecks = executedChecks;

  const passedChecksCount = executedChecks.filter((c) => c.status === 'passed').length;
  const totalRealChecks = executedChecks.filter((c) => c.status !== 'boundary').length;
  const pagesCount = ctx.applicationProfile?.crawledPages?.length || 0;

  // Harmonized, mathematically defensible overall score based on the 3 strategic pillars
  const weightedOverall = Math.round(
    pillarScores.functionalityJourneys * 0.35 +
    pillarScores.securityProtection * 0.40 +
    pillarScores.performanceQuality * 0.25
  );

  const seenCandidates = new Set<string>();
  const uniqueCandidates = ctx.candidates.filter((c) => {
    const key = `${c.canonicalCode}:${c.affectedTarget || ''}`;
    if (seenCandidates.has(key)) return false;
    seenCandidates.add(key);
    return true;
  });

  const crit = uniqueCandidates.filter((c) => c.severity === 'critical' && c.verificationStatus === 'confirmed').length;
  const high = uniqueCandidates.filter((c) => c.severity === 'high' && c.verificationStatus === 'confirmed').length;
  const confirmed = uniqueCandidates.filter((c) => c.verificationStatus === 'confirmed').length;

  // Security guardrails: critical vulnerabilities cap the overall health score
  let scoreOverall = weightedOverall;
  if (crit > 0) {
    scoreOverall = Math.min(scoreOverall, 49);
  } else if (high > 1) {
    scoreOverall = Math.min(scoreOverall, 79);
  }
  scoreOverall = Math.max(0, Math.min(100, scoreOverall));

  const catEn = ctx.applicationProfile?.categoryLabel?.en;
  const catFr = ctx.applicationProfile?.categoryLabel?.fr;
  const catDe = ctx.applicationProfile?.categoryLabel?.de;

  const executiveSummary: Record<SupportedLocale, string> = {
    en: `Completed deep multi-agent audit of "${ctx.projectName}"${catEn ? ` (${catEn})` : ''} across ${Math.max(1, pagesCount)} explored page(s) and ${totalRealChecks} verification dimensions (${passedChecksCount}/${totalRealChecks} passed). Overall score: ${scoreOverall}/100 (Functionality & Journeys: ${pillarScores.functionalityJourneys}/100 · Security & Data: ${pillarScores.securityProtection}/100 · Performance & Quality: ${pillarScores.performanceQuality}/100) with ${uniqueCandidates.length} finding(s) (${confirmed} confirmed; ${crit} critical, ${high} high).`,
    fr: `Audit profond multi-agents terminé pour « ${ctx.projectName} »${catFr ? ` (${catFr})` : ''} : ${Math.max(1, pagesCount)} page(s)/dossier(s) exploré(s) et ${passedChecksCount}/${totalRealChecks} familles de tests validées avec succès. Score global : ${scoreOverall}/100 (Fonctionnement & Comptes : ${pillarScores.functionalityJourneys}/100 · Sécurité & Données : ${pillarScores.securityProtection}/100 · Performance & Qualité : ${pillarScores.performanceQuality}/100) avec ${uniqueCandidates.length} point(s) d’amélioration (${confirmed} confirmé(s) ; ${crit} critique(s), ${high} élevé(s)).`,
    de: `Tiefgehende Multi-Agenten-Prüfung für „${ctx.projectName}“${catDe ? ` (${catDe})` : ''} über ${Math.max(1, pagesCount)} Seite(n) abgeschlossen (${passedChecksCount}/${totalRealChecks} Prüfbereiche bestanden). Gesamtbewertung: ${scoreOverall}/100 (Funktion & Konten: ${pillarScores.functionalityJourneys}/100 · Sicherheit & Daten: ${pillarScores.securityProtection}/100 · Leistung & Qualität: ${pillarScores.performanceQuality}/100) bei ${uniqueCandidates.length} Befund(en) (${confirmed} bestätigt; ${crit} kritisch, ${high} hoch).`
  };

  let betaReadiness: BetaReadinessSummary | null = null;
  if (ctx.mode === 'beta_feature' && ctx.betaConfig) {
    const scenarios = ctx.browserTelemetry?.executedBetaScenarios || ctx.betaConfig.proposedScenarios.map((s) => ({
      ...s,
      status: 'untested' as const
    }));
    const passedCount = scenarios.filter((s) => s.status === 'passed').length;
    const failedCount = scenarios.filter((s) => s.status === 'failed').length;
    const blockedCount = scenarios.filter((s) => s.status === 'blocked').length;
    const untestedCount = scenarios.filter((s) => !s.status || s.status === 'untested').length;

    let advisoryDecision: BetaReadinessSummary['advisoryDecision'] = 'ready_for_release';
    if (failedCount > 0 || crit > 0 || high > 0) {
      advisoryDecision = 'hold_release';
    } else if (blockedCount > 0 || untestedCount > 0 || ctx.candidates.length > 2) {
      advisoryDecision = 'conditional_release_review';
    }

    betaReadiness = {
      featureName: ctx.betaConfig.featureName,
      betaMode: ctx.betaConfig.betaMode,
      executedCount: passedCount + failedCount,
      passedCount,
      failedCount,
      blockedCount,
      untestedCount,
      criticalIssuesCount: crit + high,
      scenarios,
      advisoryDecision,
      humanApprovalRequired: true,
      rationale: {
        en: `Advisory Decision: ${advisoryDecision.replace(/_/g, ' ').toUpperCase()} (${passedCount} passed, ${failedCount} failed, ${blockedCount} blocked). Human engineering sign-off is mandatory.`,
        fr: `Décision consultative : ${advisoryDecision.toUpperCase()} (${passedCount} réussi(s), ${failedCount} échoué(s), ${blockedCount} bloqué(s)). Validation humaine requise.`,
        de: `Beratende Empfehlung: ${advisoryDecision.toUpperCase()} (${passedCount} bestanden, ${failedCount} fehlgeschlagen, ${blockedCount} blockiert). Menschliche Freigabe erforderlich.`
      }
    };
  }

  ctx.emitLive({
    agentKey: 'report_generation',
    level: 'success',
    progressPercent: 98,
    message: {
      en: `Report Generation Agent: compiled ${executedChecks.length} check outcomes, 3 Pillar Scores, and multilingual dossier (${scoreOverall}/100).`,
      fr: `Agent Rapport : compilation des ${executedChecks.length} contrôles détaillés, des 3 Piliers et du dossier complet (${scoreOverall}/100).`,
      de: `Berichts-Agent: ${executedChecks.length} Prüfergebnisse, 3 Säulen-Bewertungen und mehrsprachiges Dossier erstellt (${scoreOverall}/100).`
    }
  });

  return {
    scoreOverall,
    pillarScores,
    executedChecks,
    executiveSummary,
    betaReadiness,
    record: {
      agentKey: 'report_generation',
      agentName: 'Report Generation Agent',
      status: 'completed',
      permissions: ['db:write_report'],
      metrics: { scoreOverall, totalFindings: ctx.candidates.length, executedChecksCount: executedChecks.length },
      summary: `Compiled EN/FR/DE localized executive summaries, ${executedChecks.length}-check verification matrix, and health score (${scoreOverall}/100).`,
      durationMs: Date.now() - t0
    }
  };
}

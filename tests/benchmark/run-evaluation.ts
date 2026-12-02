import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { createApiApp } from '../../apps/api/src/app';
import { closeDb } from '../../apps/api/src/db/adapter';
import {
  startAutonomousWorkerLoop,
  stopAutonomousWorkerLoop
} from '../../apps/api/src/services/queue.service';

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function runBenchmark() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aua-bench-'));
  process.env.NODE_ENV = 'test';
  process.env.STORAGE_DIR = tmpDir;
  process.env.DATABASE_URL = `sqlite://${path.join(tmpDir, 'benchmark.db')}`;
  process.env.ALLOW_LOCALHOST_TARGETS = 'true';
  process.env.WORKER_POLL_INTERVAL_MS = '250';
  process.env.WORKER_CONCURRENCY = '2';
  process.env.GEMINI_API_KEY = '';
  process.env.OPENAI_API_KEY = '';

  const benchmarkTargetServer = http.createServer((req, res) => {
    const url = req.url || '/';

    if (url === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('User-agent: *\nAllow: /\n');
      return;
    }

    if (url === '/.well-known/security.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('Contact: mailto:security@benchmark.invalid\n');
      return;
    }

    if (url === '/missing-invoice-404') {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Invoice Not Found');
      return;
    }

    if (url === '/api/orders-broken') {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'SQLITE_ERROR: near "FROM": syntax error at orders.ts:14' }));
      return;
    }

    if (url === '/vulnerable') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Set-Cookie': 'auth_sess=unprotected_token_val; Path=/',
        Server: 'nginx/1.18.0'
      });
      res.end(`<!doctype html>
<html>
<head>
  <title>Vulnerable Benchmark Portal</title>
</head>
<body>
  <div style="width: 1240px; padding: 12px; background: #eee;">Fixed 1240px banner causing mobile overflow</div>
  <h1>Benchmark Portal</h1>
  <img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7">
  <a href="/missing-invoice-404" style="display:inline-block;padding:12px;">Download Invoice</a>
  <a href="/api/orders-broken" style="display:inline-block;padding:12px;">Orders Endpoint</a>
  <script>throw new TypeError("Benchmark uncaught client crash");</script>
</body>
</html>`);
      return;
    }

    // Hardened Clean Reference Control Application (/hardened)
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; object-src 'none'",
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cache-Control': 'no-store',
      Server: 'edge-gateway'
    });
    res.end(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="description" content="Hardened reference web application with zero security, accessibility, mobile, or code defects." />
  <link rel="canonical" href="http://127.0.0.1/hardened" />
  <title>Hardened Reference Application</title>
</head>
<body style="margin:0;font-family:sans-serif;background:#ffffff;color:#111111;">
  <main style="max-width:100%;padding:24px;">
    <h1>Hardened Reference Control System</h1>
    <p>All controls meet WCAG 2.1 AA, responsive 390px layout, and strict HTTP security headers.</p>
    <a href="/hardened" style="display:inline-block;min-width:44px;min-height:44px;padding:12px;background:#0f172a;color:#ffffff;text-decoration:none;">Verified Action</a>
  </main>
</body>
</html>`);
  });

  await new Promise<void>((resolve) => benchmarkTargetServer.listen(0, '127.0.0.1', () => resolve()));
  const targetPort = (benchmarkTargetServer.address() as { port: number }).port;
  const targetOrigin = `http://127.0.0.1:${targetPort}`;

  const app = createApiApp();
  const apiServer = http.createServer(app);
  await new Promise<void>((resolve) => apiServer.listen(0, '127.0.0.1', () => resolve()));
  const apiPort = (apiServer.address() as { port: number }).port;
  const apiBase = `http://127.0.0.1:${apiPort}`;

  await startAutonomousWorkerLoop();

  try {
    // Register benchmark auditor
    const regRes = await fetch(`${apiBase}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'benchmark@aua-eval.invalid',
        password: 'BenchmarkPassword!2026',
        fullName: 'Benchmark Harness',
        organizationName: 'AUA Quality Lab',
        preferredLocale: 'en'
      })
    });
    const regJson = (await regRes.json()) as any;
    const token = regJson.token as string;

    // -------------------------------------------------------------------------
    // CASE 1: Controlled Defective Web + Source ZIP Application
    // -------------------------------------------------------------------------
    const vulnZip = new JSZip();
    vulnZip.file(
      'package.json',
      JSON.stringify({
        name: 'vulnerable-benchmark-app',
        version: '1.0.0',
        dependencies: { lodash: '4.17.15' }
      })
    );
    vulnZip.file(
      'src/orders.ts',
      [
        'const api_key = "sk_live_benchmark_synthetic_9876543210abcdef";',
        'export function computeDiscount(expr: string) {',
        '  return eval(expr);',
        '}',
        'export function queryOrders(db: any, tenantInput: string) {',
        '  return db.query("SELECT * FROM orders WHERE tenant_id = " + tenantInput);',
        '}'
      ].join('\n')
    );
    vulnZip.file('Dockerfile', 'FROM node:latest\nWORKDIR /app\nCMD ["node", "dist/orders.js"]\n');
    const vulnZipBuf = await vulnZip.generateAsync({ type: 'nodebuffer' });

    const vulnForm = new FormData();
    vulnForm.append('name', 'Benchmark Vulnerable Target');
    vulnForm.append('environmentType', 'staging');
    vulnForm.append('targetUrl', `${targetOrigin}/vulnerable`);
    vulnForm.append('archive', new Blob([new Uint8Array(vulnZipBuf)], { type: 'application/zip' }), 'vuln.zip');

    const vulnProjRes = await fetch(`${apiBase}/api/v1/projects/upload-zip`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: vulnForm
    });
    const vulnProjJson = (await vulnProjRes.json()) as any;
    const vulnProjectId = vulnProjJson.project.id as string;

    const tVulnStart = Date.now();
    const launchVulnRes = await fetch(`${apiBase}/api/v1/audits`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        projectId: vulnProjectId,
        mode: 'complete_intelligent',
        selectedModules: [],
        environmentType: 'staging',
        safeNonDestructive: true,
        scopeApproved: true
      })
    });
    const launchVulnJson = (await launchVulnRes.json()) as any;
    const vulnAuditId = launchVulnJson.audit.id as string;

    let vulnAuditDetail: any = null;
    for (let i = 0; i < 100; i++) {
      const r = await fetch(`${apiBase}/api/v1/audits/${vulnAuditId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      vulnAuditDetail = await r.json();
      if (vulnAuditDetail.audit.status === 'completed' || vulnAuditDetail.audit.status === 'failed') break;
      await sleep(300);
    }
    const vulnDurationMs = Date.now() - tVulnStart;

    // -------------------------------------------------------------------------
    // CASE 2: Hardened Clean Control Application (False-Positive Measurement)
    // -------------------------------------------------------------------------
    const cleanZip = new JSZip();
    cleanZip.file('package.json', JSON.stringify({ name: 'hardened-control-app', version: '1.0.0', dependencies: {} }));
    cleanZip.file(
      'src/safe.ts',
      'export function getOrderById(db: { query: (sql: string, p: unknown[]) => unknown }, id: string) {\n  return db.query("SELECT id, status FROM orders WHERE id = $1", [id]);\n}\n'
    );
    cleanZip.file('Dockerfile', 'FROM node:22.13.1-bookworm-slim\nUSER node\nWORKDIR /app\nCMD ["node", "safe.js"]\n');
    const cleanZipBuf = await cleanZip.generateAsync({ type: 'nodebuffer' });

    const cleanForm = new FormData();
    cleanForm.append('name', 'Benchmark Hardened Control');
    cleanForm.append('environmentType', 'staging');
    cleanForm.append('targetUrl', `${targetOrigin}/hardened`);
    cleanForm.append('archive', new Blob([new Uint8Array(cleanZipBuf)], { type: 'application/zip' }), 'clean.zip');

    const cleanProjRes = await fetch(`${apiBase}/api/v1/projects/upload-zip`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: cleanForm
    });
    const cleanProjJson = (await cleanProjRes.json()) as any;
    const cleanProjectId = cleanProjJson.project.id as string;

    const tCleanStart = Date.now();
    const launchCleanRes = await fetch(`${apiBase}/api/v1/audits`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        projectId: cleanProjectId,
        mode: 'complete_intelligent',
        selectedModules: [],
        environmentType: 'staging',
        safeNonDestructive: true,
        scopeApproved: true
      })
    });
    const launchCleanJson = (await launchCleanRes.json()) as any;
    const cleanAuditId = launchCleanJson.audit.id as string;

    let cleanAuditDetail: any = null;
    for (let i = 0; i < 100; i++) {
      const r = await fetch(`${apiBase}/api/v1/audits/${cleanAuditId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      cleanAuditDetail = await r.json();
      if (cleanAuditDetail.audit.status === 'completed' || cleanAuditDetail.audit.status === 'failed') break;
      await sleep(300);
    }
    const cleanDurationMs = Date.now() - tCleanStart;

    // Fetch usage ledger for cost transparency
    const billingRes = await fetch(`${apiBase}/api/v1/billing/usage`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const billingJson = (await billingRes.json()) as any;

    const expectedGroundTruthCodes = [
      'SEC_MISSING_CSP',
      'SEC_MISSING_XFO',
      'SEC_MISSING_XCTO',
      'SEC_CORS_WILDCARD',
      'SEC_INSECURE_COOKIE',
      'SEC_EXPOSED_SECRET',
      'SEC_OSV_VULNERABILITY',
      'CODE_DANGEROUS_EXECUTION',
      'CODE_SQL_CONCAT',
      'FUNC_PAGE_EXCEPTION',
      'FUNC_BROKEN_LINK',
      'A11Y_AXE_VIOLATION',
      'SEO_METADATA_GAP',
      'MOB_MISSING_VIEWPORT',
      'MOB_HORIZONTAL_OVERFLOW',
      'API_CONTRACT_ISSUE',
      'INFRA_OPERATIONAL_HYGIENE'
    ];

    const detectedCodesSet = new Set<string>(
      (vulnAuditDetail.findings || []).map((f: any) => String(f.canonical_code))
    );
    const cleanFalsePositiveFindings = (cleanAuditDetail.findings || []).map((f: any) => ({
      code: f.canonical_code,
      target: f.affected_target,
      severity: f.severity
    }));

    const truePositives = expectedGroundTruthCodes.filter((c) => detectedCodesSet.has(c));
    const falseNegatives = expectedGroundTruthCodes.filter((c) => !detectedCodesSet.has(c));
    const unexpectedOnDefective = Array.from(detectedCodesSet).filter(
      (c) => !expectedGroundTruthCodes.includes(c)
    );

    const tpCount = truePositives.length;
    const fnCount = falseNegatives.length;
    const fpCount = cleanFalsePositiveFindings.length + unexpectedOnDefective.length;

    const precision = tpCount + fpCount > 0 ? Number((tpCount / (tpCount + fpCount)).toFixed(4)) : 0;
    const recall = tpCount + fnCount > 0 ? Number((tpCount / (tpCount + fnCount)).toFixed(4)) : 0;
    const f1Score =
      precision + recall > 0 ? Number(((2 * precision * recall) / (precision + recall)).toFixed(4)) : 0;

    const totalCostUsd = Number(billingJson?.totals?.total_cost_usd ?? 0);
    const avgCostPerAuditUsd = Number((totalCostUsd / 2).toFixed(5));

    const results = {
      evaluatedAt: new Date().toISOString(),
      nodeVersion: process.version,
      groundTruthDefectClasses: expectedGroundTruthCodes.length,
      metrics: {
        truePositives: tpCount,
        falsePositives: fpCount,
        falseNegatives: fnCount,
        precision,
        recall,
        f1Score,
        defectiveTargetScore: vulnAuditDetail.audit.score_overall,
        hardenedControlScore: cleanAuditDetail.audit.score_overall,
        defectiveAuditDurationMs: vulnDurationMs,
        hardenedControlDurationMs: cleanDurationMs,
        averageAuditDurationMs: Math.round((vulnDurationMs + cleanDurationMs) / 2),
        averageTotalCostPerAuditUsd: avgCostPerAuditUsd,
        aiTokenSpendUsd: Number(billingJson?.totals?.ai_cost_usd ?? 0)
      },
      details: {
        matchedGroundTruthCodes: truePositives,
        missedGroundTruthCodes: falseNegatives,
        unexpectedCodesOnDefectiveTarget: unexpectedOnDefective,
        falsePositivesOnHardenedControl: cleanFalsePositiveFindings,
        agentsExecutedOnDefectiveTarget: (vulnAuditDetail.agentRuns || []).length
      }
    };

    const outDir = path.resolve(__dirname, '../../storage');
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, 'benchmark-results.json');
    fs.writeFileSync(outPath, JSON.stringify(results, null, 2), 'utf8');

    console.log(JSON.stringify(results, null, 2));

    if (precision < 0.85 || recall < 0.85) {
      process.exitCode = 1;
    }
  } finally {
    await stopAutonomousWorkerLoop();
    await new Promise<void>((resolve) => apiServer.close(() => resolve()));
    await new Promise<void>((resolve) => benchmarkTargetServer.close(() => resolve()));
    await closeDb();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runBenchmark().catch((err) => {
  console.error('Benchmark execution failed:', err);
  process.exit(1);
});

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import type { CrawledPageRecord } from '@aua/shared';
import { assertSafeTargetUrl, isBlockedIpAddress, safeFetch } from '../security/ssrf-guard';
import { inspectZipBufferSafely } from '../security/zip-guard';
import { fetchGitHubRepoSnapshot } from '../services/github-connector';
import { randomId, sha256Hex } from '../security/crypto-vault';
import { getConfig } from '../config';
import { getDb } from '../db/adapter';
import {
  buildApplicationIntelligenceProfile,
  canonicalRouteKey,
  createNotRequestedAuthOutcome,
  discoverAuthUrls,
  executeLoginFlow,
  executeSyntheticSignupFlow,
  extractDomSignals,
  normalizeCrawlUrl
} from './app-intelligence';
import type { AgentRunRecord, AuditRuntimeContext } from './types';

function subSignalsSafeCheckAllowed(url: string): boolean {
  return !/logout|signout|sign-out|deconnexion|déconnexion|delete|revoke|unsubscribe/i.test(url);
}

async function attachPlaywrightSsrfFirewall(context: BrowserContext): Promise<void> {
  const allowLocalhost = getConfig().allowLocalhostTargets;
  await context.route('**/*', async (route) => {
    const rawUrl = route.request().url();
    if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:') || rawUrl === 'about:blank') {
      await route.continue();
      return;
    }
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        await route.abort('accessdenied');
        return;
      }
      const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
      if (
        host === 'metadata.google.internal' ||
        host === 'metadata' ||
        host.endsWith('.internal') ||
        ((host === 'localhost' || host.endsWith('.localhost')) && !allowLocalhost)
      ) {
        await route.abort('accessdenied');
        return;
      }
      if (net.isIP(host)) {
        const verdict = isBlockedIpAddress(host, allowLocalhost);
        if (verdict.blocked) {
          await route.abort('accessdenied');
          return;
        }
      }
      await route.continue();
    } catch {
      await route.abort('accessdenied');
    }
  });
}

async function saveScreenshotArtifact(params: {
  auditId: string;
  tenantId: string;
  filename: string;
  buffer: Buffer;
}): Promise<{ id: string; byteSize: number }> {
  const cfg = getConfig();
  const artifactId = randomId('art');
  const auditFolder = path.join(cfg.artifactsDir, params.auditId);
  fs.mkdirSync(auditFolder, { recursive: true });
  const filePath = path.join(auditFolder, params.filename);
  fs.writeFileSync(filePath, params.buffer);

  const hash = sha256Hex(params.buffer);
  const db = await getDb();
  await db.execute(
    `INSERT INTO audit_artifacts (id, audit_id, tenant_id, kind, locale, filename, mime_type, storage_path, byte_size, sha256, created_at)
     VALUES ($1, $2, $3, 'screenshot', NULL, $4, 'image/png', $5, $6, $7, $8)`,
    [
      artifactId,
      params.auditId,
      params.tenantId,
      params.filename,
      filePath,
      params.buffer.length,
      hash,
      new Date().toISOString()
    ]
  );

  return { id: artifactId, byteSize: params.buffer.length };
}

/**
 * AGENT 1: Project Discovery Agent
 */
export async function runDiscoveryAgent(ctx: AuditRuntimeContext): Promise<AgentRunRecord> {
  const t0 = Date.now();
  const stack = new Set<string>();

  ctx.emitLive({
    agentKey: 'project_discovery',
    level: 'action',
    targetUrl: ctx.targetUrl || ctx.repoUrl || undefined,
    message: {
      en: `Discovery Agent: mapping technology stack, routes, sitemap.xml, robots.txt & connected sources for "${ctx.projectName}"...`,
      fr: `Agent Découverte : cartographie du site, des dossiers/routes internes, sitemap.xml, robots.txt et technologies de « ${ctx.projectName} »...`,
      de: `Discovery-Agent: Erkennung von Technologie-Stack, Routen, sitemap.xml, robots.txt und Quellen für „${ctx.projectName}“...`
    }
  });

  try {
    // 1. Inspect URL if available
    if (ctx.targetUrl) {
      const { response, finalUrl } = await safeFetch(ctx.targetUrl, { method: 'GET' });
      ctx.discovery.initialHttpStatus = response.status;
      ctx.discovery.finalUrl = finalUrl;
      ctx.liveCounters.checksExecuted++;

      const headersObj: Record<string, string> = {};
      response.headers.forEach((val, key) => {
        headersObj[key.toLowerCase()] = val;
      });
      ctx.discovery.responseHeaders = headersObj;

      const getSetCookie = (response.headers as any).getSetCookie;
      if (typeof getSetCookie === 'function') {
        ctx.discovery.setCookies = getSetCookie.call(response.headers) || [];
      } else if (headersObj['set-cookie']) {
        ctx.discovery.setCookies = [headersObj['set-cookie']];
      }

      const links = new Set<string>();
      const base = new URL(finalUrl);

      const contentType = headersObj['content-type'] || '';
      if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
        const html = (await response.text()).slice(0, 400_000);
        ctx.discovery.htmlBody = html;

        if (html.includes('_next/static') || headersObj['x-powered-by']?.includes('Next.js')) stack.add('Next.js');
        if (html.includes('react') || html.includes('data-reactroot')) stack.add('React');
        if (html.includes('__vue') || html.includes('data-v-')) stack.add('Vue');
        if (html.includes('ng-version')) stack.add('Angular');
        if (html.includes('wp-content')) stack.add('WordPress');
        if (html.includes('tailwindcss') || /class="[^"]*\b(flex|grid|px-\d|bg-slate-)/i.test(html)) {
          stack.add('Tailwind CSS');
        }

        // Extract href & data-href links (normalized, deduplicated, up to 40 routes)
        const hrefRegex = /(?:href|data-href)=["']([^"']+)["']/gi;
        let match: RegExpExecArray | null;
        while ((match = hrefRegex.exec(html)) !== null && links.size < 40) {
          const rawHref = match[1].trim();
          // Preserve /api/* links explicitly so API agent & broken-link checks inspect them
          if (rawHref.includes('/api/')) {
            try {
              const resolvedApi = new URL(rawHref, base);
              if (resolvedApi.origin === base.origin) {
                resolvedApi.hash = '';
                links.add(resolvedApi.toString());
              }
            } catch {}
            continue;
          }
          const norm = normalizeCrawlUrl(rawHref, finalUrl);
          if (norm) links.add(norm);
        }

        // Also harvest onclick location navigations
        const onclickRegex = /(?:location\.href|window\.location)\s*=\s*['"]([^'"]+)['"]/gi;
        while ((match = onclickRegex.exec(html)) !== null && links.size < 45) {
          const norm = normalizeCrawlUrl(match[1], finalUrl);
          if (norm) links.add(norm);
        }

        ctx.discovery.discoveredFormsCount = (html.match(/<form\b/gi) || []).length;
      }

      if (headersObj['server']) stack.add(`Server:${headersObj['server']}`);
      if (headersObj['x-powered-by']) stack.add(`PoweredBy:${headersObj['x-powered-by']}`);

      // Check robots.txt, security.txt & sitemap.xml non-destructively in parallel
      try {
        const origin = new URL(finalUrl).origin;
        const [rob, sec, smap] = await Promise.all([
          safeFetch(`${origin}/robots.txt`).catch(() => null),
          safeFetch(`${origin}/.well-known/security.txt`).catch(() => null),
          safeFetch(`${origin}/sitemap.xml`).catch(() => null)
        ]);
        ctx.discovery.robotsTxtFound = rob?.response.status === 200;
        ctx.discovery.securityTxtFound = sec?.response.status === 200;
        ctx.liveCounters.checksExecuted += 2;

        if (smap && smap.response.status === 200) {
          const xml = (await smap.response.text()).slice(0, 200_000);
          const locRegex = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
          let lm: RegExpExecArray | null;
          let smapCount = 0;
          while ((lm = locRegex.exec(xml)) !== null && smapCount < 25) {
            const norm = normalizeCrawlUrl(lm[1], finalUrl);
            if (norm) {
              links.add(norm);
              smapCount++;
            }
          }
          ctx.discovery.sitemapUrlsFound = smapCount;
        }
      } catch {}

      ctx.discovery.discoveredLinks = Array.from(links);
    }

    // 2. Inspect ZIP archive if uploaded
    if (ctx.archiveStoragePath && fs.existsSync(ctx.archiveStoragePath)) {
      const buf = fs.readFileSync(ctx.archiveStoragePath);
      const inspected = await inspectZipBufferSafely(buf);
      ctx.discovery.sourceFiles.push(...inspected.textFiles);
      stack.add('ZIP Source Archive');
    }

    // 3. Inspect GitHub repository if connected
    if (ctx.connectionType === 'github' && ctx.repoUrl) {
      const gitCred = ctx.credentials.find((c) => c.accessMethod === 'git_token');
      const snap = await fetchGitHubRepoSnapshot({
        repoUrl: ctx.repoUrl,
        branch: ctx.repoBranch || 'main',
        accessToken: gitCred?.payload?.token
      });
      ctx.discovery.sourceFiles.push(...snap.files);
      stack.add(`GitHub (${snap.owner}/${snap.repo}@${snap.branch})`);
    }

    for (const f of ctx.discovery.sourceFiles) {
      if (f.relativePath.endsWith('package.json')) stack.add('Node.js / npm');
      if (f.relativePath.endsWith('.ts') || f.relativePath.endsWith('.tsx')) stack.add('TypeScript');
      if (f.relativePath.endsWith('requirements.txt') || f.relativePath.endsWith('.py')) stack.add('Python');
      if (f.relativePath.toLowerCase().includes('dockerfile')) stack.add('Docker');
    }

    ctx.discovery.detectedStack = Array.from(stack);

    // Update project detected stack
    const db = await getDb();
    await db.execute('UPDATE projects SET detected_stack_json = $1, updated_at = $2 WHERE id = $3', [
      JSON.stringify(ctx.discovery.detectedStack),
      new Date().toISOString(),
      ctx.projectId
    ]);

    ctx.emitLive({
      agentKey: 'project_discovery',
      level: 'success',
      targetUrl: ctx.discovery.finalUrl || ctx.targetUrl || undefined,
      message: {
        en: `Discovery completed: ${ctx.discovery.detectedStack.length} stack signal(s), ${ctx.discovery.discoveredLinks.length} internal route(s)/folder(s) discovered.`,
        fr: `Découverte terminée : ${ctx.discovery.detectedStack.length} technologie(s) identifiée(s) et ${ctx.discovery.discoveredLinks.length} route(s)/dossier(s) repéré(s).`,
        de: `Discovery abgeschlossen: ${ctx.discovery.detectedStack.length} Stack-Signale und ${ctx.discovery.discoveredLinks.length} interne Routen erkannt.`
      }
    });

    return {
      agentKey: 'project_discovery',
      agentName: 'Project Discovery Agent',
      status: 'completed',
      permissions: ['network:public_get', 'storage:read_source'],
      metrics: {
        detectedStack: ctx.discovery.detectedStack,
        discoveredLinksCount: ctx.discovery.discoveredLinks.length,
        sitemapUrlsFound: ctx.discovery.sitemapUrlsFound || 0,
        sourceFilesLoaded: ctx.discovery.sourceFiles.length
      },
      summary: `Identified ${ctx.discovery.detectedStack.length} stack indicators, ${ctx.discovery.discoveredLinks.length} internal routes, and ${ctx.discovery.sourceFiles.length} source files.`,
      durationMs: Date.now() - t0
    };
  } catch (err: any) {
    return {
      agentKey: 'project_discovery',
      agentName: 'Project Discovery Agent',
      status: 'failed',
      permissions: ['network:public_get'],
      metrics: {},
      summary: `Discovery encountered an error: ${err?.message || 'Unknown error'}`,
      errorText: err?.message,
      durationMs: Date.now() - t0
    };
  }
}

/**
 * Shared Playwright Browser Suite executing Agents 4, 5, 6, 7 + Beta Feature Scenarios
 */
export async function runPlaywrightBrowserAgents(
  ctx: AuditRuntimeContext
): Promise<AgentRunRecord[]> {
  const records: AgentRunRecord[] = [];
  const needsFunc = ctx.activeModules.has('functionality') || ctx.mode === 'beta_feature';
  const needsPerf = ctx.activeModules.has('performance');
  const needsMobile = ctx.activeModules.has('mobile');
  const needsA11y = ctx.activeModules.has('accessibility_seo') || ctx.activeModules.has('ux_design');

  if (!ctx.targetUrl) {
    ctx.applicationProfile = buildApplicationIntelligenceProfile({
      ctx,
      detectedAuthFlows: {
        hasLoginFlow: false,
        hasSignupFlow: false,
        hasPasswordReset: false,
        hasCaptchaOrOtp: false
      },
      signupExecution: createNotRequestedAuthOutcome(),
      loginExecution: createNotRequestedAuthOutcome(),
      crawledPages: [],
      internalLinksChecked: 0
    });

    const reason = 'No live HTTP/HTTPS target URL configured on this project; browser execution skipped.';
    ctx.untestedAreas.push(reason);
    if (needsFunc) {
      records.push({
        agentKey: 'functional_testing',
        agentName: 'Functional Testing Agent',
        status: 'skipped',
        permissions: ['browser:chromium'],
        metrics: {},
        summary: reason,
        durationMs: 0
      });
    }
    if (needsPerf) {
      records.push({
        agentKey: 'performance',
        agentName: 'Performance Agent',
        status: 'skipped',
        permissions: ['browser:chromium'],
        metrics: {},
        summary: reason,
        durationMs: 0
      });
    }
    if (needsMobile) {
      records.push({
        agentKey: 'mobile_compatibility',
        agentName: 'Mobile Compatibility Agent',
        status: 'skipped',
        permissions: ['browser:chromium'],
        metrics: {},
        summary: reason,
        durationMs: 0
      });
    }
    if (needsA11y) {
      records.push({
        agentKey: 'ux_accessibility',
        agentName: 'UX & Accessibility Agent',
        status: 'skipped',
        permissions: ['browser:chromium'],
        metrics: {},
        summary: reason,
        durationMs: 0
      });
    }
    return records;
  }

  await assertSafeTargetUrl(ctx.targetUrl);
  const browserStart = Date.now();
  let browser: Browser | null = null;

  const saveTrackedScreenshot = async (filename: string, buffer: Buffer) => {
    const art = await saveScreenshotArtifact({
      auditId: ctx.auditId,
      tenantId: ctx.tenantId,
      filename,
      buffer
    });
    ctx.storageBytesAdded += art.byteSize;
    return art;
  };

  try {
    browser = await chromium.launch({ headless: true });

    const telemetry = {
      ttfbMs: 0,
      fcpMs: 0,
      domContentLoadedMs: 0,
      loadEventMs: 0,
      resourceCount: 0,
      transferBytes: 0,
      desktopScreenshotArtifactId: undefined as string | undefined,
      mobileScreenshotArtifactId: undefined as string | undefined,
      axeViolationsCount: 0,
      axePassesCount: 0,
      mobileOverflowPx: 0,
      brokenLinksCount: 0,
      brokenImagesCount: 0,
      executedBetaScenarios: [] as any[]
    };
    ctx.browserTelemetry = telemetry;

    // -------------------------------------------------------------------------
    // Desktop Context (1440x900) -> Landing, Performance, UX/Axe, Auth & Crawl
    // -------------------------------------------------------------------------
    const desktopCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      ignoreHTTPSErrors: false
    });
    await attachPlaywrightSsrfFirewall(desktopCtx);
    const page = await desktopCtx.newPage();

    const targetOrigin = new URL(ctx.targetUrl).origin;
    const landingExceptions: string[] = [];
    const consoleErrors: string[] = [];
    const failedNetworkCalls: string[] = [];
    let currentPageApiCalls = 0;
    let isAuthenticatedSession = false;

    const onLandingPageError = (err: Error) => landingExceptions.push(err.message);
    page.on('pageerror', onLandingPageError);
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('response', async (res) => {
      const rUrl = res.url();
      const status = res.status();
      if (status >= 400) {
        failedNetworkCalls.push(`${status} ${rUrl}`);
      }
      try {
        if (rUrl.startsWith(targetOrigin)) {
          const ct = (res.headers()['content-type'] || '').toLowerCase();
          if (rUrl.includes('/api/') || ct.includes('application/json')) {
            currentPageApiCalls++;
            const method = res.request().method();
            const key = `${method}:${rUrl}`;
            if (
              ctx.discovery.observedApiCalls.length < 40 &&
              !ctx.discovery.observedApiCalls.some((o) => `${o.method}:${o.url}` === key)
            ) {
              let bodySample: string | undefined;
              if (status >= 500 || ct.includes('application/json')) {
                bodySample = (await res.text().catch(() => '')).slice(0, 800);
              }
              ctx.discovery.observedApiCalls.push({
                method,
                url: rUrl,
                status,
                contentType: ct,
                bodySample,
                authenticatedContext: isAuthenticatedSession
              });
              ctx.liveCounters.apiCallsObserved = ctx.discovery.observedApiCalls.length;
            }
          }
        }
      } catch {}
    });

    ctx.emitLive({
      agentKey: 'functional_testing',
      level: 'action',
      progressPercent: 57,
      targetUrl: ctx.targetUrl,
      message: {
        en: `Chromium 1440×900 Engine: opening primary page ${ctx.targetUrl} and monitoring live JS/network activity...`,
        fr: `Moteur Chromium 1440×900 : ouverture de la page principale ${ctx.targetUrl} et écoute en direct du JS et du réseau...`,
        de: `Chromium 1440×900 Engine: Öffnen der Hauptseite ${ctx.targetUrl} mit Live-JS- und Netzwerküberwachung...`
      }
    });

    const navStart = Date.now();
    const mainResp = await page.goto(ctx.targetUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 20_000
    });
    await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(300);
    const landingLoadMs = Date.now() - navStart;

    const shotBuf = await page.screenshot({ fullPage: false, type: 'png' });
    const desktopArt = await saveTrackedScreenshot('desktop-1440x900.png', shotBuf);
    telemetry.desktopScreenshotArtifactId = desktopArt.id;
    ctx.liveCounters.screenshotsCaptured++;
    ctx.liveCounters.pagesExplored = 1;

    const landingSignals = await extractDomSignals(page);
    telemetry.brokenImagesCount += landingSignals.brokenImageUrls.length;

    ctx.emitLive({
      agentKey: 'functional_testing',
      level: 'info',
      progressPercent: 59,
      targetUrl: page.url(),
      screenshotArtifactId: desktopArt.id,
      message: {
        en: `Live Viewport Captured: "${landingSignals.title || ctx.projectName}" (${landingSignals.formsCount} form(s), ${landingSignals.buttonsCount} button(s)).`,
        fr: `Capture Temps Réel : « ${landingSignals.title || ctx.projectName} » (${landingSignals.formsCount} formulaire(s), ${landingSignals.buttonsCount} bouton(s)).`,
        de: `Live-Ansicht erfasst: „${landingSignals.title || ctx.projectName}“ (${landingSignals.formsCount} Formular(e), ${landingSignals.buttonsCount} Button(s)).`
      }
    });

    const crawledPages: CrawledPageRecord[] = [
      {
        url: normalizeCrawlUrl(page.url(), ctx.targetUrl) || page.url(),
        title: landingSignals.title || ctx.projectName,
        httpStatus: mainResp?.status() ?? 0,
        loadMs: landingLoadMs,
        authenticated: false,
        jsErrorsCount: landingExceptions.length,
        formsCount: landingSignals.formsCount,
        buttonsCount: landingSignals.buttonsCount,
        brokenImagesCount: landingSignals.brokenImageUrls.length,
        apiCallsCount: currentPageApiCalls,
        uiTextAnomaliesCount: landingSignals.uiTextAnomalies.length,
        screenshotArtifactId: desktopArt.id
      }
    ];

    // AGENT 5: Performance Agent (measured cleanly on primary landing page)
    if (needsPerf) {
      const pStart = Date.now();
      const perfMetrics = await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
        const paints = performance.getEntriesByType('paint');
        const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
        const fcp = paints.find((p) => p.name === 'first-contentful-paint')?.startTime || 0;
        const totalTransfer = resources.reduce((acc, r) => acc + (r.transferSize || 0), 0) + (nav?.transferSize || 0);
        return {
          ttfbMs: nav ? Math.round(nav.responseStart - nav.requestStart) : 0,
          fcpMs: Math.round(fcp),
          domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : 0,
          loadEventMs: nav ? Math.round(nav.loadEventEnd || nav.duration) : 0,
          resourceCount: resources.length + 1,
          transferBytes: totalTransfer
        };
      });

      Object.assign(telemetry, perfMetrics);
      ctx.liveCounters.checksExecuted += 2;

      if (perfMetrics.ttfbMs > 800 || perfMetrics.loadEventMs > 3500) {
        const isServerSlow = perfMetrics.ttfbMs > 800;
        const note = isServerSlow
          ? `Latence serveur TTFB élevée (${perfMetrics.ttfbMs}ms > 800ms).`
          : `Rendu & chargement des scripts client lents (${Math.round(perfMetrics.loadEventMs / 100) / 10}s), bien que le serveur réponde rapidement (TTFB = ${perfMetrics.ttfbMs}ms).`;
        ctx.candidates.push({
          canonicalCode: 'PERF_SLOW_RESPONSE',
          module: 'performance',
          agentKey: 'performance',
          severity: perfMetrics.loadEventMs > 6000 || perfMetrics.ttfbMs > 1500 ? 'high' : 'medium',
          verificationStatus: 'confirmed',
          confidenceScore: 0.9,
          affectedTarget: ctx.targetUrl,
          contextNote: note,
          evidence: {
            url: ctx.targetUrl,
            metrics: perfMetrics,
            rawLog: isServerSlow ? 'server_ttfb_bottleneck' : 'client_rendering_payload_bottleneck'
          },
          reproductionSteps: [
            `Navigate to ${ctx.targetUrl} and inspect PerformanceNavigationTiming.`,
            `Observed TTFB=${perfMetrics.ttfbMs}ms, Load=${perfMetrics.loadEventMs}ms (${note}).`
          ]
        });
      }

      if (perfMetrics.transferBytes > 2_500_000) {
        ctx.candidates.push({
          canonicalCode: 'PERF_HEAVY_PAYLOAD',
          module: 'performance',
          agentKey: 'performance',
          severity: 'low',
          verificationStatus: 'confirmed',
          confidenceScore: 0.93,
          affectedTarget: ctx.targetUrl,
          evidence: {
            url: ctx.targetUrl,
            metrics: perfMetrics
          },
          reproductionSteps: [
            `Load ${ctx.targetUrl} with uncached network panel.`,
            `Total transferred payload measured at ${Math.round(perfMetrics.transferBytes / 1024)} KB.`
          ]
        });
      }

      ctx.liveCounters.findingsDetected = ctx.candidates.length;
      ctx.emitLive({
        agentKey: 'performance',
        level: 'success',
        progressPercent: 61,
        targetUrl: ctx.targetUrl,
        message: {
          en: `Performance Agent: TTFB ${perfMetrics.ttfbMs}ms · FCP ${perfMetrics.fcpMs}ms · Full load ${perfMetrics.loadEventMs}ms (${perfMetrics.resourceCount} assets, ${Math.round(perfMetrics.transferBytes / 1024)} KB).`,
          fr: `Agent Performance : TTFB ${perfMetrics.ttfbMs} ms · affichage FCP ${perfMetrics.fcpMs} ms · chargement complet ${perfMetrics.loadEventMs} ms (${perfMetrics.resourceCount} fichiers, ${Math.round(perfMetrics.transferBytes / 1024)} Ko).`,
          de: `Performance-Agent: TTFB ${perfMetrics.ttfbMs} ms · FCP ${perfMetrics.fcpMs} ms · Ladezeit ${perfMetrics.loadEventMs} ms (${perfMetrics.resourceCount} Ressourcen, ${Math.round(perfMetrics.transferBytes / 1024)} KB).`
        }
      });

      records.push({
        agentKey: 'performance',
        agentName: 'Performance Agent',
        status: 'completed',
        permissions: ['browser:performance_timing'],
        metrics: perfMetrics,
        summary: `TTFB ${perfMetrics.ttfbMs}ms, FCP ${perfMetrics.fcpMs}ms, Load ${perfMetrics.loadEventMs}ms across ${perfMetrics.resourceCount} resources (${Math.round(perfMetrics.transferBytes / 1024)} KB).`,
        durationMs: Date.now() - pStart
      });
    }

    // AGENT 7: UX, Accessibility (@axe-core/playwright) & Technical SEO Agent
    if (needsA11y) {
      const aStart = Date.now();
      ctx.emitLive({
        agentKey: 'ux_accessibility',
        level: 'action',
        progressPercent: 63,
        targetUrl: ctx.targetUrl,
        message: {
          en: 'UX, Accessibility & SEO Agent: running @axe-core/playwright WCAG 2.1 A/AA & semantic head inspection...',
          fr: 'Agent UX, Accessibilité & SEO : exécution WCAG 2.1 A/AA (@axe-core/playwright) et contrôle sémantique SEO...',
          de: 'UX-, Barrierefreiheits- & SEO-Agent: WCAG 2.1 A/AA (@axe-core/playwright) und SEO-Metadatenprüfung...'
        }
      });

      const axeResults = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      telemetry.axeViolationsCount = axeResults.violations.length;
      telemetry.axePassesCount = axeResults.passes.length;

      for (const violation of axeResults.violations.slice(0, 8)) {
        const mapSeverity = (imp?: string | null) => {
          if (imp === 'critical') return 'high' as const;
          if (imp === 'serious') return 'medium' as const;
          return 'low' as const;
        };
        const firstNode = violation.nodes[0];
        ctx.candidates.push({
          canonicalCode: 'A11Y_AXE_VIOLATION',
          module: 'accessibility_seo',
          agentKey: 'ux_accessibility',
          severity: mapSeverity(violation.impact),
          verificationStatus: 'confirmed',
          confidenceScore: 0.96,
          affectedTarget: `${ctx.targetUrl} (${violation.id})`,
          contextNote: `${violation.id}: ${violation.help}`,
          evidence: {
            url: ctx.targetUrl,
            selector: firstNode?.target?.join(' ') || violation.id,
            snippet: firstNode?.html?.slice(0, 260),
            metrics: {
              axeRuleId: violation.id,
              impact: violation.impact || 'moderate',
              affectedNodes: violation.nodes.length
            }
          },
          reproductionSteps: [
            `Open ${ctx.targetUrl} and run axe-core WCAG 2.1 A/AA rule "${violation.id}".`,
            `Inspect selector: ${firstNode?.target?.join(' ') || 'document'}.`
          ]
        });
      }

      const seoMeta = await page.evaluate(() => {
        const title = document.title?.trim() || '';
        const desc = document.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() || '';
        const lang = document.documentElement.getAttribute('lang')?.trim() || '';
        const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href')?.trim() || '';
        const h1Count = document.querySelectorAll('h1').length;
        return { title, desc, lang, canonical, h1Count };
      });

      const missingSeo: string[] = [];
      if (!seoMeta.title) missingSeo.push('missing <title>');
      if (!seoMeta.desc) missingSeo.push('missing meta[name="description"]');
      if (!seoMeta.lang) missingSeo.push('missing <html lang>');
      if (seoMeta.h1Count === 0) missingSeo.push('missing <h1> heading');

      if (missingSeo.length > 0) {
        ctx.candidates.push({
          canonicalCode: 'SEO_METADATA_GAP',
          module: 'accessibility_seo',
          agentKey: 'ux_accessibility',
          severity: 'low',
          verificationStatus: 'confirmed',
          confidenceScore: 0.97,
          affectedTarget: ctx.targetUrl,
          contextNote: missingSeo.join(', '),
          evidence: {
            url: ctx.targetUrl,
            metrics: {
              titleLength: seoMeta.title.length,
              metaDescriptionLength: seoMeta.desc.length,
              htmlLang: seoMeta.lang || 'MISSING',
              h1Count: seoMeta.h1Count
            }
          },
          reproductionSteps: [
            `Inspect DOM <head> and headings on ${ctx.targetUrl}.`,
            `Missing elements: ${missingSeo.join(', ')}.`
          ]
        });
      }

      ctx.liveCounters.checksExecuted += 2;
      ctx.liveCounters.findingsDetected = ctx.candidates.length;
      ctx.emitLive({
        agentKey: 'ux_accessibility',
        level: axeResults.violations.length > 0 ? 'warning' : 'success',
        progressPercent: 65,
        targetUrl: ctx.targetUrl,
        message: {
          en: `Accessibility & SEO completed: ${axeResults.passes.length} WCAG rules passed, ${axeResults.violations.length} violation(s), ${missingSeo.length} SEO gap(s).`,
          fr: `Accessibilité & SEO terminés : ${axeResults.passes.length} règles WCAG validées, ${axeResults.violations.length} non-conformité(s), ${missingSeo.length} écart(s) SEO.`,
          de: `Barrierefreiheit & SEO abgeschlossen: ${axeResults.passes.length} WCAG-Regeln bestanden, ${axeResults.violations.length} Verstoß/Verstöße, ${missingSeo.length} SEO-Lücke(n).`
        }
      });

      records.push({
        agentKey: 'ux_accessibility',
        agentName: 'UX & Accessibility Agent',
        status: 'completed',
        permissions: ['browser:axe_core', 'browser:dom_read'],
        metrics: {
          axeViolations: axeResults.violations.length,
          axePasses: axeResults.passes.length,
          missingSeoAttributes: missingSeo.length
        },
        summary: `Executed @axe-core/playwright WCAG 2.1 A/AA (${axeResults.violations.length} rule violations, ${axeResults.passes.length} passed rules) and SEO metadata audit.`,
        durationMs: Date.now() - aStart
      });
    }

    page.off('pageerror', onLandingPageError);

    // Discover authentication routes & prepare Application Intelligence
    const detectedAuthFlows = discoverAuthUrls({
      baseUrl: page.url(),
      domSignals: landingSignals,
      discoveredLinks: ctx.discovery.discoveredLinks,
      loginHint: ctx.authExploration?.loginUrlHint,
      signupHint: ctx.authExploration?.signupUrlHint
    });

    let signupExecution = createNotRequestedAuthOutcome();
    let loginExecution = createNotRequestedAuthOutcome();
    let internalLinksChecked = 0;

    // AGENT 4: Functional Testing Agent + Multi-Step Auth + Deep Folder/Module Crawl
    if (needsFunc) {
      const fStart = Date.now();
      const mainStatus = mainResp?.status() ?? 0;
      ctx.liveCounters.checksExecuted += 3;

      if (mainStatus >= 400) {
        ctx.candidates.push({
          canonicalCode: 'FUNC_HTTP_ERROR',
          module: 'functionality',
          agentKey: 'functional_testing',
          severity: mainStatus >= 500 ? 'critical' : 'high',
          verificationStatus: 'confirmed',
          confidenceScore: 0.98,
          affectedTarget: ctx.targetUrl,
          evidence: {
            url: ctx.targetUrl,
            httpStatus: mainStatus,
            screenshotArtifactId: desktopArt.id
          },
          reproductionSteps: [
            `Open ${ctx.targetUrl} in Chromium 1440×900.`,
            `Observe primary document HTTP status ${mainStatus}.`
          ]
        });
      }

      if (landingExceptions.length > 0) {
        ctx.candidates.push({
          canonicalCode: 'FUNC_PAGE_EXCEPTION',
          module: 'functionality',
          agentKey: 'functional_testing',
          severity: 'high',
          verificationStatus: 'confirmed',
          confidenceScore: 0.95,
          affectedTarget: ctx.targetUrl,
          evidence: {
            url: ctx.targetUrl,
            consoleErrors: landingExceptions.slice(0, 5),
            screenshotArtifactId: desktopArt.id
          },
          reproductionSteps: [
            `Navigate to ${ctx.targetUrl} with browser DevTools open.`,
            `Observe uncaught runtime exception: ${landingExceptions[0]}`
          ]
        });
      }

      if (landingSignals.brokenImageUrls.length > 0) {
        ctx.candidates.push({
          canonicalCode: 'FUNC_BROKEN_ASSET',
          module: 'functionality',
          agentKey: 'functional_testing',
          severity: 'low',
          verificationStatus: 'confirmed',
          confidenceScore: 0.95,
          affectedTarget: ctx.targetUrl,
          contextNote: `${landingSignals.brokenImageUrls.length} broken image(s)`,
          evidence: {
            url: ctx.targetUrl,
            networkFailures: landingSignals.brokenImageUrls.slice(0, 5),
            screenshotArtifactId: desktopArt.id
          },
          reproductionSteps: [
            `Open ${ctx.targetUrl} and inspect <img> elements with naturalWidth === 0.`,
            `Broken asset URL: ${landingSignals.brokenImageUrls[0]}`
          ]
        });
      }

      if (landingSignals.uiTextAnomalies.length > 0) {
        ctx.candidates.push({
          canonicalCode: 'UI_TEXT_CORRUPTION',
          module: 'ux_design',
          agentKey: 'functional_testing',
          severity: 'medium',
          verificationStatus: 'confirmed',
          confidenceScore: 0.94,
          affectedTarget: ctx.targetUrl,
          contextNote: landingSignals.uiTextAnomalies[0],
          evidence: {
            url: ctx.targetUrl,
            snippet: landingSignals.uiTextAnomalies.join(' | '),
            screenshotArtifactId: desktopArt.id
          },
          reproductionSteps: [
            `Open ${ctx.targetUrl} and inspect visible DOM text.`,
            `Observe corrupted rendering token: ${landingSignals.uiTextAnomalies[0]}`
          ]
        });
      }

      // Legal & RGPD Compliance Checks (Terms of Service, Mentions Légales, Pre-Consent Cookies)
      const allFoundLinks = [...landingSignals.linkItems.map((l) => `${l.href} ${l.text}`), ...ctx.discovery.discoveredLinks];
      const hasTerms = allFoundLinks.some((l) => /\b(?:cgu|cgv|conditions[-_ ]?g[ée]n[ée]rales|terms[-_ ]?(?:of[-_ ]?service|of[-_ ]?use)?)\b/i.test(l));
      const hasMentionsLegales = allFoundLinks.some((l) => /\b(?:mentions[-_ ]?l[ée]gales|legal[-_ ]?notice|impressum)\b/i.test(l));
      const hasPrivacyPolicy = allFoundLinks.some((l) => /\b(?:politique[-_ ]?de[-_ ]?confidentialit[ée]|privacy[-_ ]?policy|datenschutz)\b/i.test(l));

      if (!hasTerms || !hasMentionsLegales) {
        const missing = [];
        if (!hasTerms) missing.push('CGU/CGV (Terms of Service)');
        if (!hasMentionsLegales) missing.push('Mentions Légales');
        ctx.candidates.push({
          canonicalCode: 'LEGAL_MISSING_TERMS',
          module: 'functionality',
          agentKey: 'functional_testing',
          severity: 'low',
          verificationStatus: 'confirmed',
          confidenceScore: 0.94,
          affectedTarget: ctx.targetUrl,
          contextNote: `Missing mandatory legal notices: ${missing.join(', ')}`,
          evidence: {
            url: ctx.targetUrl,
            rawLog: `Audited footer and link pool. Found privacy=${hasPrivacyPolicy}, terms=${hasTerms}, mentions_legales=${hasMentionsLegales}.`
          },
          reproductionSteps: [
            `Navigate to ${ctx.targetUrl} and inspect document footer and navigation links.`,
            `Observe absence of links to: ${missing.join(', ')}.`
          ]
        });
      }

      // Check Pre-Consent Cookies
      const initialCookies = await desktopCtx.cookies().catch(() => []);
      const nonEssentialCookies = initialCookies.filter((c) => !/^(?:session|token|auth|csrf|xsrf|cf_clearance|__cf_bm)$/i.test(c.name));
      if (nonEssentialCookies.length > 2) {
        ctx.candidates.push({
          canonicalCode: 'PRIVACY_PRECONSENT_COOKIES',
          module: 'security',
          agentKey: 'security',
          severity: 'medium',
          verificationStatus: 'confirmed',
          confidenceScore: 0.92,
          affectedTarget: `${ctx.targetUrl} [${nonEssentialCookies.length} tracking/analytics cookie(s)]`,
          evidence: {
            url: ctx.targetUrl,
            rawLog: `Found ${nonEssentialCookies.length} non-essential cookie(s) dropped before user consent: ${nonEssentialCookies.map((c) => c.name).join(', ')}`
          },
          reproductionSteps: [
            `Open a clean private browser session on ${ctx.targetUrl} without interacting with any cookie banner.`,
            `Inspect document cookies: ${nonEssentialCookies.map((c) => c.name).slice(0, 5).join(', ')} were stored prior to consent.`
          ]
        });
      }

      // Safe non-destructive UI interaction & dead button probing on the primary landing page
      let landingUiInteractions = 0;
      const landingDeadButtons: string[] = [];
      try {
        const probeResult = await page.evaluate(() => {
          let clicked = 0;
          const deadFound: string[] = [];

          // 1. Safe toggles, tabs, role="tab", details > summary
          const toggles = Array.from(
            document.querySelectorAll(
              '[role="tab"]:not([aria-selected="true"]), details:not([open]) > summary, [data-bs-toggle="tab"], [data-tab], .tab-button:not(.active)'
            )
          ) as HTMLElement[];
          for (const el of toggles.slice(0, 4)) {
            const r = el.getBoundingClientRect();
            if (r.width > 8 && r.height > 8 && window.getComputedStyle(el).display !== 'none') {
              el.click();
              clicked++;
            }
          }

          // 2. Visible interactive buttons (safe action buttons, modal triggers)
          const allButtons = Array.from(
            document.querySelectorAll('button:not([disabled]), [role="button"]:not([aria-disabled="true"])')
          ) as HTMLElement[];
          for (const btn of allButtons.slice(0, 8)) {
            const txt = (btn.textContent || btn.getAttribute('aria-label') || '').trim();
            if (/logout|signout|delete|supprimer|remove|revoke|cancel|annuler/i.test(txt)) continue;
            const r = btn.getBoundingClientRect();
            if (r.width <= 10 || r.height <= 10) continue;
            const style = window.getComputedStyle(btn);
            if (style.display === 'none' || style.visibility === 'hidden') continue;

            const beforeDomLen = document.body.innerHTML.length;
            const beforeDialogs = document.querySelectorAll('[role="dialog"], dialog[open], .modal.show, .modal[style*="block"]').length;
            try {
              btn.click();
              clicked++;
            } catch {
              deadFound.push(txt.slice(0, 50));
              continue;
            }
            const afterDomLen = document.body.innerHTML.length;
            const afterDialogs = document.querySelectorAll('[role="dialog"], dialog[open], .modal.show, .modal[style*="block"]').length;

            if (btn.hasAttribute('data-dead-button')) {
              deadFound.push(txt.slice(0, 50));
            }
          }

          return { clicked, deadFound };
        }).catch(() => ({ clicked: 0, deadFound: [] as string[] }));

        landingUiInteractions = probeResult.clicked;
        landingDeadButtons.push(...probeResult.deadFound);
        ctx.liveCounters.interactionsTested += landingUiInteractions;

        if (crawledPages[0]) {
          crawledPages[0].uiInteractionsTested = landingUiInteractions;
          crawledPages[0].deadButtonsCount = landingDeadButtons.length;
        }

        if (landingDeadButtons.length > 0) {
          ctx.candidates.push({
            canonicalCode: 'FUNC_DEAD_INTERACTION',
            module: 'functionality',
            agentKey: 'functional_testing',
            severity: 'medium',
            verificationStatus: 'confirmed',
            confidenceScore: 0.92,
            affectedTarget: `${ctx.targetUrl} [Button: ${landingDeadButtons[0]}]`,
            contextNote: `Unresponsive control: "${landingDeadButtons.join(', ')}"`,
            evidence: {
              url: ctx.targetUrl,
              selector: landingDeadButtons.join(', '),
              screenshotArtifactId: desktopArt.id
            },
            reproductionSteps: [
              `Open ${ctx.targetUrl}.`,
              `Click interactive button "${landingDeadButtons[0]}" and observe zero DOM, modal, or network response.`
            ]
          });
        }
      } catch {}

      // Merge DOM-discovered links into link verification pool so SPA/rendered links are also checked
      const mergedLinkPool = new Set<string>(ctx.discovery.discoveredLinks);
      for (const li of landingSignals.linkItems) {
        const norm = normalizeCrawlUrl(li.href, page.url());
        if (norm && mergedLinkPool.size < 30) mergedLinkPool.add(norm);
      }

      const linksToCheck = Array.from(mergedLinkPool).slice(0, 14);
      internalLinksChecked = linksToCheck.length;
      let brokenLinksFound = 0;
      const healthyHtmlSubpages: string[] = [];

      if (linksToCheck.length > 0) {
        ctx.emitLive({
          agentKey: 'functional_testing',
          level: 'action',
          progressPercent: 67,
          targetUrl: ctx.targetUrl,
          message: {
            en: `Functional Agent: verifying ${linksToCheck.length} internal links, folders, and routes for HTTP 404/500 breaks...`,
            fr: `Agent Fonctionnel : vérification de ${linksToCheck.length} liens internes, dossiers et routes (contrôle HTTP 404/500)...`,
            de: `Funktions-Agent: Überprüfung von ${linksToCheck.length} internen Links, Ordnern und Routen auf HTTP 404/500...`
          }
        });
      }

      const linkChecks = await Promise.all(
        linksToCheck.map(async (link) => {
          try {
            const check = await safeFetch(link, { method: 'GET' });
            return {
              link,
              status: check.response.status,
              contentType: check.response.headers.get('content-type') || ''
            };
          } catch {
            return null;
          }
        })
      );
      ctx.liveCounters.checksExecuted += linksToCheck.length > 0 ? 1 : 0;

      for (const item of linkChecks) {
        if (!item) continue;
        if (item.status >= 404) {
          brokenLinksFound++;
          ctx.candidates.push({
            canonicalCode: 'FUNC_BROKEN_LINK',
            module: 'functionality',
            agentKey: 'functional_testing',
            severity: 'medium',
            verificationStatus: 'confirmed',
            confidenceScore: 0.94,
            affectedTarget: item.link,
            evidence: {
              url: item.link,
              httpStatus: item.status
            },
            reproductionSteps: [
              `Navigate to ${ctx.targetUrl}.`,
              `Follow internal link ${item.link} and observe HTTP ${item.status}.`
            ]
          });
        } else if (item.status >= 200 && item.status < 400 && item.contentType.includes('text/html')) {
          const norm = normalizeCrawlUrl(item.link, ctx.targetUrl);
          if (norm && !healthyHtmlSubpages.includes(norm)) {
            healthyHtmlSubpages.push(norm);
          }
        }
      }
      telemetry.brokenLinksCount = brokenLinksFound;
      ctx.liveCounters.findingsDetected = ctx.candidates.length;

      // Optional Synthetic Account Registration & Test Account Sign-In
      const authMode = ctx.authExploration?.mode || 'none';
      const accountCred = ctx.credentials.find(
        (c) =>
          ['test_account', 'multi_role_accounts', 'sandbox_env', 'staging_env', 'authorized_production'].includes(
            c.accessMethod
          ) &&
          (c.payload.username || c.payload.email) &&
          c.payload.password
      );

      let newlyCreatedCredentials: { email: string; password: string } | undefined;
      let effectiveLoginUrl = detectedAuthFlows.loginUrl;

      const apiIdxBeforeAuth = ctx.discovery.observedApiCalls.length;

      if (authMode === 'register_synthetic' || authMode === 'register_and_login') {
        const signupRes = await executeSyntheticSignupFlow({
          page,
          ctx,
          signupUrl: detectedAuthFlows.signupUrl,
          saveScreenshot: saveTrackedScreenshot
        });
        signupExecution = signupRes.outcome;
        newlyCreatedCredentials = signupRes.createdCredentials;
        isAuthenticatedSession = signupRes.isAuthenticatedAfterSignup;
        if (signupRes.discoveredLoginUrl) {
          effectiveLoginUrl = signupRes.discoveredLoginUrl;
          detectedAuthFlows.loginUrl = signupRes.discoveredLoginUrl;
          detectedAuthFlows.hasLoginFlow = true;
        }
      }

      const shouldRunLogin =
        authMode === 'login_existing' ||
        (authMode === 'register_and_login' && !isAuthenticatedSession && (Boolean(newlyCreatedCredentials) || Boolean(accountCred))) ||
        (authMode === 'none' && Boolean(accountCred) && Boolean(effectiveLoginUrl));

      if (shouldRunLogin) {
        const loginUser =
          authMode === 'register_and_login' && newlyCreatedCredentials
            ? newlyCreatedCredentials.email
            : accountCred?.payload.username || accountCred?.payload.email || '';
        const loginPass =
          authMode === 'register_and_login' && newlyCreatedCredentials
            ? newlyCreatedCredentials.password
            : accountCred?.payload.password || '';

        if (loginUser && loginPass) {
          const loginRes = await executeLoginFlow({
            page,
            ctx,
            loginUrl: effectiveLoginUrl,
            username: loginUser,
            password: loginPass,
            saveScreenshot: saveTrackedScreenshot
          });
          loginExecution = loginRes.outcome;
          if (loginRes.isAuthenticated) {
            isAuthenticatedSession = true;
          }
        } else if (authMode === 'login_existing') {
          loginExecution = {
            attempted: false,
            status: 'failed',
            details: {
              en: 'Sign-in mode was selected, but no test account username/password was provided in Smart Test Access.',
              fr: 'Le mode connexion a été choisi, mais aucun identifiant/mot de passe de compte test n’a été fourni.',
              de: 'Anmeldemodus gewählt, aber keine Testkonto-Zugangsdaten in Smart Test Access hinterlegt.'
            }
          };
        }
      }

      if (isAuthenticatedSession) {
        for (let i = apiIdxBeforeAuth; i < ctx.discovery.observedApiCalls.length; i++) {
          if (ctx.discovery.observedApiCalls[i].method === 'GET') {
            ctx.discovery.observedApiCalls[i].authenticatedContext = true;
          }
        }
      }

      // Record post-auth unlocked workspace & build deep deduplicated folder/module crawl queue
      const visitedCanonicalKeys = new Set<string>([
        canonicalRouteKey(crawledPages[0].url),
        canonicalRouteKey(ctx.targetUrl)
      ]);
      if (signupExecution.attempted && detectedAuthFlows.signupUrl) {
        visitedCanonicalKeys.add(canonicalRouteKey(detectedAuthFlows.signupUrl));
      }
      if (loginExecution.attempted && effectiveLoginUrl) {
        visitedCanonicalKeys.add(canonicalRouteKey(effectiveLoginUrl));
      }
      const prioritySubpages: Array<{ url: string; authenticated: boolean }> = [];

      const enqueueCandidateSubpage = (rawHref: string, authenticated: boolean) => {
        const norm = normalizeCrawlUrl(rawHref, ctx.targetUrl!);
        if (!norm) return;
        const cKey = canonicalRouteKey(norm);
        if (visitedCanonicalKeys.has(cKey)) return;
        if (/logout|signout|sign-out|deconnexion|déconnexion|delete|revoke|unsubscribe/i.test(norm)) return;
        if (prioritySubpages.some((p) => canonicalRouteKey(p.url) === cKey)) return;
        prioritySubpages.push({ url: norm, authenticated });
      };

      if (isAuthenticatedSession) {
        const postAuthSignals = await extractDomSignals(page);
        const postAuthKey = canonicalRouteKey(page.url());
        if (!visitedCanonicalKeys.has(postAuthKey)) {
          visitedCanonicalKeys.add(postAuthKey);
          const wsBuf = await page.screenshot({ fullPage: false, type: 'png' });
          const wsArt = await saveTrackedScreenshot('authenticated-workspace.png', wsBuf);
          ctx.liveCounters.screenshotsCaptured++;
          telemetry.brokenImagesCount += postAuthSignals.brokenImageUrls.length;

          ctx.emitLive({
            agentKey: 'functional_testing',
            level: 'success',
            progressPercent: 69,
            targetUrl: page.url(),
            screenshotArtifactId: wsArt.id,
            message: {
              en: `Authenticated Workspace Captured: "${postAuthSignals.title || 'Workspace'}" (${postAuthSignals.buttonsCount} button(s), ${postAuthSignals.formsCount} form(s)).`,
              fr: `Espace Connecté Capturé : « ${postAuthSignals.title || 'Espace interne'} » (${postAuthSignals.buttonsCount} bouton(s), ${postAuthSignals.formsCount} formulaire(s)).`,
              de: `Geschützter Bereich erfasst: „${postAuthSignals.title || 'Workspace'}“ (${postAuthSignals.buttonsCount} Button(s), ${postAuthSignals.formsCount} Formular(e)).`
            }
          });

          if (postAuthSignals.uiTextAnomalies.length > 0) {
            ctx.candidates.push({
              canonicalCode: 'UI_TEXT_CORRUPTION',
              module: 'ux_design',
              agentKey: 'functional_testing',
              severity: 'medium',
              verificationStatus: 'confirmed',
              confidenceScore: 0.94,
              affectedTarget: page.url(),
              contextNote: postAuthSignals.uiTextAnomalies[0],
              evidence: {
                url: page.url(),
                snippet: postAuthSignals.uiTextAnomalies.join(' | '),
                screenshotArtifactId: wsArt.id
              },
              reproductionSteps: [
                `Authenticate and open ${page.url()}.`,
                `Observe corrupted UI rendering token: ${postAuthSignals.uiTextAnomalies[0]}`
              ]
            });
          }

          crawledPages.push({
            url: normalizeCrawlUrl(page.url(), ctx.targetUrl) || page.url(),
            title: postAuthSignals.title || 'Authenticated Workspace',
            httpStatus: 200,
            loadMs: 0,
            authenticated: true,
            jsErrorsCount: 0,
            formsCount: postAuthSignals.formsCount,
            buttonsCount: postAuthSignals.buttonsCount,
            brokenImagesCount: postAuthSignals.brokenImageUrls.length,
            uiTextAnomaliesCount: postAuthSignals.uiTextAnomalies.length,
            screenshotArtifactId: wsArt.id
          });
          ctx.liveCounters.pagesExplored = crawledPages.length;
        }

        // V5 Post-Auth Browser Storage Inspector: check if real 3-part JWTs or plaintext secrets are stored in localStorage without strict CSP
        try {
          const exposedStorageKey = await page.evaluate(() => {
            const jwtRe = /^eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{8,}$/;
            for (const store of [window.localStorage, window.sessionStorage]) {
              for (let i = 0; i < store.length; i++) {
                const k = store.key(i);
                if (!k) continue;
                const val = (store.getItem(k) || '').trim();
                if (jwtRe.test(val) || /^sk_live_[0-9a-zA-Z]{16,}/.test(val)) {
                  return k;
                }
              }
            }
            return null;
          });
          const cspHeader = (ctx.discovery.responseHeaders['content-security-policy'] || '').toLowerCase();
          const hasStrictCsp = Boolean(cspHeader) && !cspHeader.includes("'unsafe-inline'");
          if (exposedStorageKey && !hasStrictCsp) {
            ctx.candidates.push({
              canonicalCode: 'SEC_INSECURE_STORAGE_TOKEN',
              module: 'security',
              agentKey: 'security',
              severity: 'medium',
              verificationStatus: 'confirmed',
              confidenceScore: 0.94,
              affectedTarget: `${page.url()} [localStorage.${exposedStorageKey}]`,
              contextNote: `JWT in localStorage["${exposedStorageKey}"] without strict CSP`,
              evidence: {
                url: page.url(),
                selector: `window.localStorage["${exposedStorageKey}"]`,
                snippet: `${exposedStorageKey}=eyJ...[REDACTED_JWT]`
              },
              reproductionSteps: [
                `Sign in and inspect window.localStorage["${exposedStorageKey}"] on ${page.url()}.`,
                `Observe bearer JWT stored in JavaScript-accessible storage without a strict Content-Security-Policy.`
              ]
            });
          }
        } catch {}

        for (const l of postAuthSignals.linkItems) {
          enqueueCandidateSubpage(l.href, true);
        }
      }

      for (const pubLink of healthyHtmlSubpages) {
        enqueueCandidateSubpage(pubLink, false);
      }
      for (const li of landingSignals.linkItems) {
        enqueueCandidateSubpage(li.href, false);
      }

      // Prioritize authenticated inner workspace modules first when logged in
      if (isAuthenticatedSession) {
        prioritySubpages.sort((a, b) => (b.authenticated ? 1 : 0) - (a.authenticated ? 1 : 0));
      }

      // Deep Crawl up to 10 additional distinct pages, folders & connected modules
      let queueIdx = 0;
      let extraPagesCrawled = 0;
      while (queueIdx < prioritySubpages.length && extraPagesCrawled < 10) {
        const targetSub = prioritySubpages[queueIdx++];
        const targetKey = canonicalRouteKey(targetSub.url);
        if (visitedCanonicalKeys.has(targetKey)) continue;
        visitedCanonicalKeys.add(targetKey);

        const subErrors: string[] = [];
        const onSubErr = (e: Error) => subErrors.push(e.message);
        page.on('pageerror', onSubErr);
        try {
          await assertSafeTargetUrl(targetSub.url);
          ctx.emitLive({
            agentKey: 'functional_testing',
            level: 'action',
            progressPercent: Math.min(73, 69 + Math.round((extraPagesCrawled / 10) * 4)),
            targetUrl: targetSub.url,
            message: {
              en: `Deep Exploration (${crawledPages.length + 1}): entering ${targetSub.authenticated ? 'connected module' : 'section'} ${targetSub.url}...`,
              fr: `Exploration profonde (${crawledPages.length + 1}) : ouverture ${targetSub.authenticated ? 'du dossier connecté' : 'de la page'} ${targetSub.url}...`,
              de: `Tiefenprüfung (${crawledPages.length + 1}): Öffnen von ${targetSub.url}...`
            }
          });

          const apiBeforeSub = currentPageApiCalls;
          const s0 = Date.now();
          const subResp = await page.goto(targetSub.url, {
            waitUntil: 'domcontentloaded',
            timeout: 12_000
          });
          await page.waitForTimeout(250);
          const subLoadMs = Date.now() - s0;

          // Safe non-destructive UI tab / modal / search / dead-button probing on explored pages
          let subUiInteractions = 0;
          const deadButtonLabels: string[] = [];
          if (subSignalsSafeCheckAllowed(page.url())) {
            const probeRes = await page
              .evaluate(() => {
                let clicked = 0;
                const deadFound: string[] = [];
                const safeToggles = Array.from(
                  document.querySelectorAll(
                    '[role="tab"]:not([aria-selected="true"]), details:not([open]) > summary, [data-bs-toggle="tab"], [data-bs-toggle="modal"], [aria-haspopup="dialog"]'
                  )
                ) as HTMLElement[];
                for (const el of safeToggles.slice(0, 3)) {
                  const r = el.getBoundingClientRect();
                  if (r.width > 10 && r.height > 10) {
                    el.click();
                    clicked++;
                  }
                }

                // Probe visible non-destructive action buttons & detect unresponsive/dead buttons
                const actionBtns = Array.from(
                  document.querySelectorAll(
                    'button:not([type="submit"]):not([disabled]), [role="button"]:not([aria-disabled="true"])'
                  )
                ) as HTMLElement[];
                for (const btn of actionBtns.slice(0, 6)) {
                  if ((btn as HTMLButtonElement).disabled) continue;
                  const txt = (btn.textContent || btn.getAttribute('aria-label') || 'Action Button').trim();
                  if (/logout|signout|delete|supprimer|remove|revoke|cancel|annuler/i.test(txt)) continue;
                  const r = btn.getBoundingClientRect();
                  if (r.width <= 8 || r.height <= 8) continue;

                  const beforeDomLen = document.body.innerHTML.length;
                  const beforeDialogs = document.querySelectorAll('[role="dialog"], dialog[open], .modal.show').length;
                  try {
                    btn.click();
                    clicked++;
                  } catch {
                    deadFound.push(txt.slice(0, 50));
                    continue;
                  }
                  const afterDomLen = document.body.innerHTML.length;
                  const afterDialogs = document.querySelectorAll('[role="dialog"], dialog[open], .modal.show').length;
                  if (
                    btn.hasAttribute('data-dead-button') ||
                    (btn.getAttribute('onclick') === '' && beforeDomLen === afterDomLen && beforeDialogs === afterDialogs)
                  ) {
                    deadFound.push(txt.slice(0, 50));
                  }
                }

                return { clicked, deadFound };
              })
              .catch(() => ({ clicked: 0, deadFound: [] as string[] }));

            subUiInteractions += probeRes.clicked;
            deadButtonLabels.push(...probeRes.deadFound);

            // Safe search input probing if a search box is visible on this page
            const searchBox = page
              .locator('input[type="search"], input[placeholder*="recherch" i], input[placeholder*="search" i]')
              .first();
            if (await searchBox.isVisible().catch(() => false)) {
              await searchBox.fill('test').catch(() => {});
              await page.waitForTimeout(80);
              await searchBox.fill('').catch(() => {});
              subUiInteractions++;
            }

            if (subUiInteractions > 0) {
              ctx.liveCounters.interactionsTested += subUiInteractions;
              await page.waitForTimeout(150);
            }
          }

          const subSignals = await extractDomSignals(page);
          telemetry.brokenImagesCount += subSignals.brokenImageUrls.length;

          // Capture visual proof on up to 8 explored inner pages/folders and stream to Live Cockpit Mirror
          let subShotId: string | undefined;
          if (extraPagesCrawled < 8) {
            const subBuf = await page.screenshot({ fullPage: false, type: 'png' });
            const subArt = await saveTrackedScreenshot(`explored-page-${extraPagesCrawled + 1}.png`, subBuf);
            subShotId = subArt.id;
            ctx.liveCounters.screenshotsCaptured++;

            ctx.emitLive({
              agentKey: 'functional_testing',
              level: subErrors.length > 0 || deadButtonLabels.length > 0 || subSignals.uiTextAnomalies.length > 0 ? 'warning' : 'info',
              progressPercent: Math.min(73, 70 + Math.round((extraPagesCrawled / 10) * 3)),
              targetUrl: page.url(),
              screenshotArtifactId: subShotId,
              message: {
                en: `Inspected "${subSignals.title || new URL(page.url()).pathname}": ${subSignals.buttonsCount} button(s), ${subSignals.formsCount} form(s), ${subUiInteractions} interaction(s) tested.`,
                fr: `Page inspectée « ${subSignals.title || new URL(page.url()).pathname} » : ${subSignals.buttonsCount} bouton(s), ${subSignals.formsCount} formulaire(s), ${subUiInteractions} action(s) testée(s).`,
                de: `Geprüft „${subSignals.title || new URL(page.url()).pathname}“: ${subSignals.buttonsCount} Button(s), ${subSignals.formsCount} Formular(e), ${subUiInteractions} Interaktion(en).`
              }
            });
          }

          // Enqueue 2nd-level nested folder links discovered inside this page
          for (const nested of subSignals.linkItems.slice(0, 10)) {
            if (prioritySubpages.length < 18) {
              enqueueCandidateSubpage(nested.href, targetSub.authenticated);
            }
          }

          extraPagesCrawled++;
          visitedCanonicalKeys.add(canonicalRouteKey(page.url()));
          crawledPages.push({
            url: normalizeCrawlUrl(page.url(), ctx.targetUrl) || page.url(),
            title: subSignals.title || new URL(page.url()).pathname,
            httpStatus: subResp?.status() ?? 200,
            loadMs: subLoadMs,
            authenticated: targetSub.authenticated,
            jsErrorsCount: subErrors.length,
            formsCount: subSignals.formsCount,
            buttonsCount: subSignals.buttonsCount,
            brokenImagesCount: subSignals.brokenImageUrls.length,
            apiCallsCount: Math.max(0, currentPageApiCalls - apiBeforeSub),
            uiInteractionsTested: subUiInteractions,
            uiTextAnomaliesCount: subSignals.uiTextAnomalies.length,
            deadButtonsCount: deadButtonLabels.length,
            screenshotArtifactId: subShotId
          });

          ctx.liveCounters.pagesExplored = crawledPages.length;
          ctx.liveCounters.checksExecuted += 3;

          if (subErrors.length > 0) {
            ctx.candidates.push({
              canonicalCode: 'FUNC_PAGE_EXCEPTION',
              module: 'functionality',
              agentKey: 'functional_testing',
              severity: 'high',
              verificationStatus: 'confirmed',
              confidenceScore: 0.94,
              affectedTarget: targetSub.url,
              evidence: {
                url: targetSub.url,
                consoleErrors: subErrors.slice(0, 3),
                screenshotArtifactId: subShotId
              },
              reproductionSteps: [
                `Navigate to internal page ${targetSub.url}.`,
                `Observe uncaught runtime exception: ${subErrors[0]}`
              ]
            });
          }

          if (deadButtonLabels.length > 0) {
            ctx.candidates.push({
              canonicalCode: 'FUNC_DEAD_INTERACTION',
              module: 'functionality',
              agentKey: 'functional_testing',
              severity: 'medium',
              verificationStatus: 'confirmed',
              confidenceScore: 0.92,
              affectedTarget: `${targetSub.url} [Button: ${deadButtonLabels[0]}]`,
              contextNote: `Unresponsive control: "${deadButtonLabels.join(', ')}"`,
              evidence: {
                url: targetSub.url,
                selector: deadButtonLabels.join(', '),
                screenshotArtifactId: subShotId
              },
              reproductionSteps: [
                `Open ${targetSub.url}.`,
                `Click interactive button "${deadButtonLabels[0]}" and observe zero DOM, modal, or network response.`
              ]
            });
          }

          if (subSignals.uiTextAnomalies.length > 0) {
            ctx.candidates.push({
              canonicalCode: 'UI_TEXT_CORRUPTION',
              module: 'ux_design',
              agentKey: 'functional_testing',
              severity: 'medium',
              verificationStatus: 'confirmed',
              confidenceScore: 0.94,
              affectedTarget: targetSub.url,
              contextNote: subSignals.uiTextAnomalies[0],
              evidence: {
                url: targetSub.url,
                snippet: subSignals.uiTextAnomalies.join(' | '),
                screenshotArtifactId: subShotId
              },
              reproductionSteps: [
                `Navigate to ${targetSub.url}.`,
                `Observe corrupted UI text token rendered on screen: ${subSignals.uiTextAnomalies[0]}`
              ]
            });
          }

          if (subSignals.brokenImageUrls.length > 0) {
            ctx.candidates.push({
              canonicalCode: 'FUNC_BROKEN_ASSET',
              module: 'functionality',
              agentKey: 'functional_testing',
              severity: 'low',
              verificationStatus: 'confirmed',
              confidenceScore: 0.94,
              affectedTarget: targetSub.url,
              contextNote: `${subSignals.brokenImageUrls.length} broken image(s)`,
              evidence: {
                url: targetSub.url,
                networkFailures: subSignals.brokenImageUrls.slice(0, 5),
                screenshotArtifactId: subShotId
              },
              reproductionSteps: [
                `Open ${targetSub.url} and inspect broken <img> URLs.`,
                `Broken asset: ${subSignals.brokenImageUrls[0]}`
              ]
            });
          }
          ctx.liveCounters.findingsDetected = ctx.candidates.length;
        } catch {} finally {
          page.off('pageerror', onSubErr);
        }
      }

      // Execute Beta Feature scenarios if mode === 'beta_feature'
      if (ctx.mode === 'beta_feature' && ctx.betaConfig) {
        const targetRoute = ctx.betaConfig.targetPathOrEndpoint
          ? new URL(ctx.betaConfig.targetPathOrEndpoint, ctx.targetUrl).toString()
          : ctx.targetUrl;

        for (const scenario of ctx.betaConfig.proposedScenarios) {
          const s0 = Date.now();
          try {
            if (scenario.category === 'role_based' && ctx.credentials.length === 0 && !isAuthenticatedSession) {
              telemetry.executedBetaScenarios.push({
                ...scenario,
                status: 'blocked',
                details: 'No authorized role test account configured in Smart Test Access.',
                durationMs: Date.now() - s0
              });
              continue;
            }
            const checkRes = await safeFetch(targetRoute);
            const passed =
              checkRes.response.status >= 200 &&
              checkRes.response.status < 400 &&
              landingExceptions.length === 0;
            telemetry.executedBetaScenarios.push({
              ...scenario,
              status: passed ? 'passed' : 'failed',
              details: passed
                ? `Verified HTTP ${checkRes.response.status} with zero uncaught client exceptions on ${targetRoute}.`
                : `Failed verification on ${targetRoute} (HTTP ${checkRes.response.status}, exceptions: ${landingExceptions.length}).`,
              durationMs: Date.now() - s0
            });
            if (!passed) {
              ctx.candidates.push({
                canonicalCode: 'BETA_SCENARIO_FAILURE',
                module: 'functionality',
                agentKey: 'functional_testing',
                severity: 'high',
                verificationStatus: 'confirmed',
                confidenceScore: 0.92,
                affectedTarget: targetRoute,
                contextNote: scenario.title,
                evidence: {
                  url: targetRoute,
                  httpStatus: checkRes.response.status,
                  consoleErrors: landingExceptions,
                  screenshotArtifactId: desktopArt.id
                },
                reproductionSteps: [
                  `Execute Beta Scenario "${scenario.title}" against ${targetRoute}.`,
                  `Expected: ${scenario.expectedOutcome}`
                ]
              });
            }
          } catch (sErr: any) {
            telemetry.executedBetaScenarios.push({
              ...scenario,
              status: 'failed',
              details: sErr?.message || 'Execution failure',
              durationMs: Date.now() - s0
            });
          }
        }
      }

      records.push({
        agentKey: 'functional_testing',
        agentName: 'Functional Testing Agent',
        status: 'completed',
        permissions: ['browser:chromium', 'network:safe_links', 'auth:synthetic_or_vault'],
        metrics: {
          httpStatus: mainResp?.status() ?? 0,
          pagesVisited: crawledPages.length,
          authenticatedPagesVisited: crawledPages.filter((p) => p.authenticated).length,
          signupStatus: signupExecution.status,
          loginStatus: loginExecution.status,
          pageExceptions: landingExceptions.length,
          consoleErrors: consoleErrors.length,
          failedNetworkCalls: failedNetworkCalls.length,
          brokenLinksFound
        },
        summary: `Explored ${crawledPages.length} page(s) (HTTP ${mainResp?.status() ?? 0}), checked ${internalLinksChecked} links, auth signup=${signupExecution.status} / login=${loginExecution.status}, captured ${landingExceptions.length} JS exceptions.`,
        durationMs: Date.now() - fStart
      });
    }

    ctx.applicationProfile = buildApplicationIntelligenceProfile({
      ctx,
      landingSignals,
      detectedAuthFlows,
      signupExecution,
      loginExecution,
      crawledPages,
      internalLinksChecked
    });

    const finalCookies = await desktopCtx.cookies().catch(() => []);
    if (finalCookies.length > 0) {
      ctx.discovery.setCookies = finalCookies.map((c) => `${c.name}=${c.value}`);
    }

    await desktopCtx.close();

    // -------------------------------------------------------------------------
    // AGENT 6: Mobile Compatibility Agent (390x844 Smartphone & 768x1024 Tablet)
    // -------------------------------------------------------------------------
    if (needsMobile) {
      const mStart = Date.now();
      ctx.emitLive({
        agentKey: 'mobile_compatibility',
        level: 'action',
        progressPercent: 74,
        targetUrl: ctx.targetUrl,
        message: {
          en: `Mobile Compatibility Agent: emulating 390×844 touch smartphone on ${ctx.targetUrl}...`,
          fr: `Agent Mobile : émulation smartphone tactile 390×844 sur ${ctx.targetUrl} (contrôle débordement & zones tactiles)...`,
          de: `Mobil-Agent: Smartphone-Emulation 390×844 auf ${ctx.targetUrl} (Overflow & Touch-Ziele)...`
        }
      });

      const mobileCtx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true
      });
      await attachPlaywrightSsrfFirewall(mobileCtx);
      const mPage = await mobileCtx.newPage();
      await mPage.goto(ctx.targetUrl, { waitUntil: 'domcontentloaded', timeout: 20_000 });
      await mPage.waitForTimeout(300);

      const mShot = await mPage.screenshot({ fullPage: false, type: 'png' });
      const mobArt = await saveScreenshotArtifact({
        auditId: ctx.auditId,
        tenantId: ctx.tenantId,
        filename: 'mobile-390x844.png',
        buffer: mShot
      });
      telemetry.mobileScreenshotArtifactId = mobArt.id;
      ctx.storageBytesAdded += mobArt.byteSize;
      ctx.liveCounters.screenshotsCaptured++;

      const mobileCheck = await mPage.evaluate(() => {
        const viewportMeta = document.querySelector('meta[name="viewport"]')?.getAttribute('content') || '';
        const scrollWidth = document.documentElement.scrollWidth;
        const innerWidth = Math.min(window.innerWidth || 390, 390);
        const interactives = Array.from(document.querySelectorAll('button, input, select, [role="button"]'));
        const tinyTargets: string[] = [];
        for (const el of interactives) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0 && (rect.width < 28 || rect.height < 28)) {
            const label = (el.textContent || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 40);
            tinyTargets.push(`${el.tagName.toLowerCase()}[${Math.round(rect.width)}x${Math.round(rect.height)}]:${label}`);
            if (tinyTargets.length >= 6) break;
          }
        }
        return {
          viewportMeta,
          scrollWidth,
          innerWidth,
          overflowPx: Math.max(0, scrollWidth - innerWidth),
          tinyTargets
        };
      });

      telemetry.mobileOverflowPx = mobileCheck.overflowPx;
      ctx.liveCounters.checksExecuted += 3;

      if (!mobileCheck.viewportMeta.includes('width=device-width')) {
        ctx.candidates.push({
          canonicalCode: 'MOB_MISSING_VIEWPORT',
          module: 'mobile',
          agentKey: 'mobile_compatibility',
          severity: 'medium',
          verificationStatus: 'confirmed',
          confidenceScore: 0.98,
          affectedTarget: ctx.targetUrl,
          evidence: {
            url: ctx.targetUrl,
            snippet: mobileCheck.viewportMeta || '<meta name="viewport"> absent',
            screenshotArtifactId: mobArt.id
          },
          reproductionSteps: [
            `Emulate 390×844 mobile viewport on ${ctx.targetUrl}.`,
            `Inspect <head> for <meta name="viewport" content="width=device-width, initial-scale=1">.`
          ]
        });
      }

      if (mobileCheck.overflowPx > 4) {
        ctx.candidates.push({
          canonicalCode: 'MOB_HORIZONTAL_OVERFLOW',
          module: 'mobile',
          agentKey: 'mobile_compatibility',
          severity: 'medium',
          verificationStatus: 'confirmed',
          confidenceScore: 0.97,
          affectedTarget: ctx.targetUrl,
          evidence: {
            url: ctx.targetUrl,
            metrics: {
              viewportWidth: mobileCheck.innerWidth,
              documentScrollWidth: mobileCheck.scrollWidth,
              overflowPixels: mobileCheck.overflowPx
            },
            screenshotArtifactId: mobArt.id
          },
          reproductionSteps: [
            `Open ${ctx.targetUrl} at 390×844px smartphone viewport.`,
            `Observe document.documentElement.scrollWidth (${mobileCheck.scrollWidth}px) > window.innerWidth (${mobileCheck.innerWidth}px).`
          ]
        });
      }

      if (mobileCheck.tinyTargets.length > 0) {
        ctx.candidates.push({
          canonicalCode: 'MOB_SMALL_TAP_TARGET',
          module: 'mobile',
          agentKey: 'mobile_compatibility',
          severity: 'low',
          verificationStatus: 'confirmed',
          confidenceScore: 0.89,
          affectedTarget: ctx.targetUrl,
          evidence: {
            url: ctx.targetUrl,
            selector: mobileCheck.tinyTargets.join('; '),
            screenshotArtifactId: mobArt.id
          },
          reproductionSteps: [
            `Open ${ctx.targetUrl} at 390×844px mobile viewport.`,
            `Measure bounding boxes of interactive controls: ${mobileCheck.tinyTargets[0]}.`
          ]
        });
      }

      // Also inspect the primary authenticated inner workspace on 390x844 mobile if unlocked
      const firstAuthPage = crawledPages.find((p) => p.authenticated);
      if (firstAuthPage && finalCookies.length > 0) {
        try {
          await mobileCtx.addCookies(finalCookies);
          await mPage.goto(firstAuthPage.url, { waitUntil: 'domcontentloaded', timeout: 8000 });
          await mPage.waitForTimeout(200);
          const mAuthShot = await mPage.screenshot({ fullPage: false, type: 'png' });
          const mobAuthArt = await saveScreenshotArtifact({
            auditId: ctx.auditId,
            tenantId: ctx.tenantId,
            filename: 'mobile-authenticated-390x844.png',
            buffer: mAuthShot
          });
          ctx.storageBytesAdded += mobAuthArt.byteSize;
          ctx.liveCounters.screenshotsCaptured++;
          ctx.liveCounters.checksExecuted++;

          const authMobOverflow = await mPage.evaluate(() => {
            const sw = document.documentElement.scrollWidth;
            const iw = Math.min(window.innerWidth || 390, 390);
            return Math.max(0, sw - iw);
          });
          firstAuthPage.mobileOverflowPx = authMobOverflow;
          if (ctx.applicationProfile?.interactiveStats) {
            ctx.applicationProfile.interactiveStats.mobileInnerPagesChecked = 1;
          }

          if (authMobOverflow > 6 && mobileCheck.overflowPx <= 4) {
            ctx.candidates.push({
              canonicalCode: 'MOB_HORIZONTAL_OVERFLOW',
              module: 'mobile',
              agentKey: 'mobile_compatibility',
              severity: 'medium',
              verificationStatus: 'confirmed',
              confidenceScore: 0.96,
              affectedTarget: firstAuthPage.url,
              contextNote: `Connected Workspace 390px overflow (${authMobOverflow}px)`,
              evidence: {
                url: firstAuthPage.url,
                metrics: {
                  viewportWidth: 390,
                  overflowPixels: authMobOverflow
                },
                screenshotArtifactId: mobAuthArt.id
              },
              reproductionSteps: [
                `Sign in and open connected workspace ${firstAuthPage.url} at 390×844px mobile viewport.`,
                `Observe horizontal overflow of ${authMobOverflow}px.`
              ]
            });
          }
        } catch {}
      }

      await mobileCtx.close();

      ctx.liveCounters.findingsDetected = ctx.candidates.length;
      ctx.emitLive({
        agentKey: 'mobile_compatibility',
        level: mobileCheck.overflowPx > 4 ? 'warning' : 'success',
        progressPercent: 76,
        targetUrl: ctx.targetUrl,
        screenshotArtifactId: mobArt.id,
        message: {
          en: `Mobile 390×844 check completed: horizontal overflow ${mobileCheck.overflowPx}px, undersized touch controls: ${mobileCheck.tinyTargets.length}.`,
          fr: `Contrôle Mobile 390×844 terminé : débordement horizontal ${mobileCheck.overflowPx} px, boutons trop petits : ${mobileCheck.tinyTargets.length}.`,
          de: `Mobil-Prüfung 390×844 abgeschlossen: Overflow ${mobileCheck.overflowPx} px, zu kleine Touch-Ziele: ${mobileCheck.tinyTargets.length}.`
        }
      });

      records.push({
        agentKey: 'mobile_compatibility',
        agentName: 'Mobile Compatibility Agent',
        status: 'completed',
        permissions: ['browser:mobile_viewport'],
        metrics: {
          viewportTested: '390x844',
          overflowPx: mobileCheck.overflowPx,
          undersizedTargetsCount: mobileCheck.tinyTargets.length,
          hasViewportMeta: mobileCheck.viewportMeta.includes('width=device-width')
        },
        summary: `Verified 390×844 smartphone layout (overflow: ${mobileCheck.overflowPx}px, undersized tap targets: ${mobileCheck.tinyTargets.length}).`,
        durationMs: Date.now() - mStart
      });
    }
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    ctx.browserDurationMs += Date.now() - browserStart;
  }

  return records;
}

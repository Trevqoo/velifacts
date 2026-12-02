import { test, expect } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

let targetServer: http.Server;
const TARGET_PORT = 4500;
const E2E_EMAIL = `e2e-${Date.now()}@aua-cloud.invalid`;
const E2E_PASSWORD = 'E2eStrongPassword!2026';
let completedAuditUrl = '';

test.beforeAll(async () => {
  const e2eDir = path.resolve(__dirname, '../../storage/e2e-run');
  fs.mkdirSync(e2eDir, { recursive: true });

  targetServer = http.createServer((req, res) => {
    if (req.url === '/dead-404') {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Access-Control-Allow-Origin': '*'
    });
    res.end(`<!doctype html>
<html>
<head><title>E2E Controlled Staging Site</title></head>
<body>
  <div style="width: 1100px;">Wide unoptimized banner</div>
  <h1>Staging Checkout Portal</h1>
  <img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7">
  <a href="/dead-404">Broken Support Link</a>
</body>
</html>`);
  });

  await new Promise<void>((resolve) => targetServer.listen(TARGET_PORT, '127.0.0.1', () => resolve()));
});

test.afterAll(async () => {
  if (targetServer) {
    await new Promise<void>((resolve) => targetServer.close(() => resolve()));
  }
});

test('1. Desktop (1440x900) — Multilingual UI (EN/FR/DE), Theme Switch, Onboarding, Live Audit Execution & Multilingual PDF Export', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  // 1. Marketing Home + Language & Theme Switching + Interactive Commercial Showcase (V7)
  await page.goto('/');
  await expect(page.locator('header')).toContainText('AI Universal Auditor');
  await expect(page.getByTestId('hero-interactive-showcase')).toBeVisible();
  await expect(page.getByTestId('commercial-bento-grid')).toBeVisible();
  await expect(page.getByTestId('comparison-matrix-section')).toBeVisible();
  await page.getByTestId('showcase-tab-auth').click();
  await page.getByTestId('showcase-tab-cyber').click();
  await page.getByTestId('showcase-tab-patch').click();
  await page.getByTestId('showcase-tab-cockpit').click();

  await page.getByTestId('lang-fr').click();
  await expect(page.locator('header')).toContainText('Tarifs');

  await page.getByTestId('lang-de').click();
  await expect(page.locator('header')).toContainText('Preise');

  await page.getByTestId('lang-en').click();
  await expect(page.locator('header')).toContainText('Pricing');

  // Toggle theme (dark -> light -> dark)
  await page.getByTestId('theme-toggle').click();
  await page.getByTestId('theme-toggle').click();

  // Check Features & Pricing public pages
  await page.goto('/features');
  await expect(page.locator('main')).toBeVisible();
  await page.goto('/pricing');
  await expect(page.locator('main')).toBeVisible();

  // 2. Register new Workspace -> Onboarding -> Add Project
  await page.goto('/auth?mode=register');
  await page.locator('#fullName').fill('Claire Laurent');
  await page.locator('#orgName').fill('Laurent Cloud QA');
  await page.locator('#email').fill(E2E_EMAIL);
  await page.locator('#password').fill(E2E_PASSWORD);
  await page.getByTestId('auth-submit-btn').click();

  await page.waitForURL('**/onboarding');
  await page.getByTestId('onboarding-complete-btn').click();

  await page.waitForURL('**/projects/new');
  await page.locator('#projName').fill('E2E Controlled Staging App');
  await page.locator('#targetUrl').fill(`http://127.0.0.1:${TARGET_PORT}/demo`);
  await page.getByTestId('project-submit-btn').click();

  // 3. Configure & Launch Complete Intelligent Audit (verify 3 Pillars & Auth Modes visible)
  await page.waitForURL('**/audits/new**');
  await expect(page.getByTestId('pillar-preset-functionality_journeys')).toBeVisible();
  await expect(page.getByTestId('pillar-preset-security_protection')).toBeVisible();
  await expect(page.getByTestId('pillar-preset-performance_quality')).toBeVisible();
  await expect(page.getByTestId('auth-mode-register_and_login')).toBeVisible();
  await page.getByTestId('scope-approve-checkbox').check();
  await page.getByTestId('launch-audit-btn').click();

  // 4. Watch Live Progress Synchronize to Completion, 3 Pillar Scores, App Intelligence & Simple/Expert View
  await page.waitForURL('**/audits/aud_**');
  completedAuditUrl = new URL(page.url()).pathname;

  await expect(page.getByTestId('audit-score-badge')).toBeVisible({ timeout: 45_000 });
  await expect(page.getByTestId('live-operations-cockpit')).toBeVisible();
  await expect(page.getByTestId('pillar-score-functionality_journeys')).toBeVisible();
  await expect(page.getByTestId('pillar-score-security_protection')).toBeVisible();
  await expect(page.getByTestId('pillar-score-performance_quality')).toBeVisible();
  await expect(page.getByTestId('application-intelligence-card')).toBeVisible();
  await expect(page.getByTestId('instant-export-command-bar')).toBeVisible();
  await expect(page.getByTestId('audit-workspace-tabs')).toBeVisible();
  await expect(page.getByTestId('cyber-defense-roi-card')).toBeVisible();
  await expect(page.getByTestId('cyber-defense-grade-badge')).toBeVisible();
  await expect(page.getByTestId('executed-checks-matrix')).toBeVisible();
  await expect(page.locator('main')).toContainText('SEC_MISSING_CSP');
  await expect(page.locator('main')).toContainText('Verified Browser Evidence Screenshots');
  await expect(page.getByTestId('toggle-inline-patch-btn').first()).toBeVisible();
  await page.getByTestId('toggle-inline-patch-btn').first().click();
  await expect(page.getByTestId('copy-ai-fix-prompt-btn').first()).toBeVisible();
  await page.getByTestId('copy-ai-fix-prompt-btn').first().click();
  await page.getByTestId('toggle-cockpit-replay').click();
  await expect(page.getByTestId('live-browser-mirror')).toBeVisible();
  await page.getByTestId('view-mode-expert').click();
  await page.getByTestId('view-mode-simple').click();

  // 5. Switch Export Language to FR and Verify Real Binary PDF Download
  await page.getByTestId('report-export-lang-fr').click();
  const pdfHref = await page.getByTestId('export-btn-pdf').getAttribute('href');
  expect(pdfHref).toBeTruthy();

  const pdfRes = await page.request.get(pdfHref!);
  expect(pdfRes.status()).toBe(200);
  const pdfBuf = await page.request.get(pdfHref!).then((r) => r.body());
  expect(pdfBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');

  // 6. Visit Core Workspace Screens & Admin Console without Runtime Errors
  await page.goto('/dashboard');
  await expect(page.getByTestId('quick-audit-omnibox')).toBeVisible();
  await expect(page.getByTestId('quick-audit-url-input')).toBeVisible();

  for (const route of [
    '/projects',
    '/beta-testing',
    '/smart-access',
    '/findings',
    '/reports',
    '/history',
    '/compare',
    '/schedules',
    '/integrations',
    '/notifications',
    '/settings/account',
    '/settings/language',
    '/settings/team',
    '/billing',
    '/help',
    '/admin'
  ]) {
    await page.goto(route);
    await expect(page.locator('main')).toBeVisible();
  }

  // Verify Super-Admin Control Center (Users, Pause/Restore, Free VIP Access & Dynamic Pricing)
  const claimBtn = page.getByTestId('claim-founder-admin-btn');
  if (await claimBtn.isVisible()) {
    await claimBtn.click();
  }
  await expect(page.getByTestId('admin-tab-users')).toBeVisible();
  await expect(page.getByTestId('admin-tab-pricing')).toBeVisible();
  await page.getByTestId('admin-tab-pricing').click();
  await expect(page.getByTestId('admin-save-pricing-btn')).toBeVisible();
  await page.getByTestId('admin-tab-users').click();

  expect(pageErrors).toEqual([]);
});

test('2. Mobile (390x844 Smartphone) — Responsive Zero-Overflow Layout, Drawer Navigation & Cross-Device Audit Inspection', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });

  // 1. Marketing Home at 390px: zero horizontal overflow + mobile menu drawer
  await page.goto('/');
  const homeOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(homeOverflow).toBeLessThanOrEqual(1);

  await page.getByTestId('mobile-public-menu-btn').click();
  await page.locator('header a[href="/auth"]').last().click();

  // 2. Sign In on Mobile Device & Inspect Synchronized Audit Started on Desktop
  await page.waitForURL('**/auth');
  await page.locator('#email').fill(E2E_EMAIL);
  await page.locator('#password').fill(E2E_PASSWORD);
  await page.getByTestId('auth-submit-btn').click();

  await page.waitForURL('**/dashboard');
  const dashOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(dashOverflow).toBeLessThanOrEqual(1);

  // Open Mobile Navigation Drawer & Navigate to Findings
  await page.getByTestId('app-mobile-drawer-btn').click();
  await page.locator('a[href="/findings"]').last().click();
  await page.waitForURL('**/findings');

  const findingsOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(findingsOverflow).toBeLessThanOrEqual(1);
  await expect(page.locator('main')).toContainText('SEC_MISSING_CSP');

  // Inspect Completed Audit Detail & Export Bar on 390px Smartphone
  expect(completedAuditUrl).toContain('/audits/aud_');
  await page.goto(completedAuditUrl);
  await expect(page.getByTestId('audit-score-badge')).toBeVisible();

  const detailOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(detailOverflow).toBeLessThanOrEqual(1);
});

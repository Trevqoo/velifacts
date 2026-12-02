import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { createApiApp } from '../../apps/api/src/app';
import { getAuditLiveHistory } from '../../apps/api/src/agents/orchestrator';
import { closeDb, getDb } from '../../apps/api/src/db/adapter';
import { computeTotpCode } from '../../apps/api/src/security/auth';
import {
  startAutonomousWorkerLoop,
  stopAutonomousWorkerLoop
} from '../../apps/api/src/services/queue.service';

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

describe('Integration Suite — Full Platform API, Security, Multi-Tenancy, Worker, Playwright Engine & Exports', () => {
  let tmpDir: string;
  let apiServer: http.Server;
  let apiBase: string;
  let targetServer: http.Server;
  let targetBase: string;

  let ownerAToken = '';
  let viewerAToken = '';
  let ownerBToken = '';
  let urlProjectId = '';
  let zipProjectId = '';
  let primaryAuditId = '';
  let betaAuditId = '';

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aua-int-'));
    process.env.NODE_ENV = 'test';
    process.env.STORAGE_DIR = tmpDir;
    process.env.DATABASE_URL = `sqlite://${path.join(tmpDir, 'integration.db')}`;
    process.env.ALLOW_LOCALHOST_TARGETS = 'true';
    process.env.WORKER_POLL_INTERVAL_MS = '350';
    process.env.WORKER_CONCURRENCY = '2';
    process.env.GEMINI_API_KEY = '';
    process.env.OPENAI_API_KEY = '';

    // 1. Controlled target HTTP server (defective route, clean route, and multi-page authenticated SaaS/Booking app)
    const registeredSynthUsers = new Map<string, string>([['existing@saas-demo.invalid', 'TestPass!2026']]);
    targetServer = http.createServer((req, res) => {
      const reqUrl = req.url || '/';
      const cookiesHeader = req.headers.cookie || '';
      const isAuthed = cookiesHeader.includes('saas_session=valid_session_token');

      if (reqUrl === '/saas') {
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'",
          'X-Frame-Options': 'DENY',
          'X-Content-Type-Options': 'nosniff'
        });
        res.end(`<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="description" content="Plateforme SaaS de réservation restaurant, table et gestion client." />
  <title>RestoCloud Booking & POS</title>
</head>
<body>
  <header>
    <a href="/saas/login">Connexion</a>
    <a href="/saas/register">Créer un compte</a>
    <a href="/saas/pricing">Tarifs</a>
  </header>
  <main>
    <h1>Logiciel de Réservation Restaurant & POS</h1>
    <input type="search" placeholder="Rechercher une table..." aria-label="Rechercher" />
  </main>
</body>
</html>`);
        return;
      }

      if (reqUrl === '/saas/pricing') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><html lang="fr"><head><title>Tarifs RestoCloud</title></head><body><h1>Nos Offres & Abonnements</h1></body></html>`);
        return;
      }

      if (reqUrl === '/saas/register' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html>
<html lang="fr">
<head><title>Inscription RestoCloud</title></head>
<body>
  <h1>Créer un compte</h1>
  <form method="POST" action="/saas/register">
    <input type="text" name="fullName" placeholder="Nom complet" required />
    <input type="email" name="email" placeholder="E-mail professionnel" required />
    <input type="password" name="password" placeholder="Mot de passe" required />
    <button type="submit">S'inscrire</button>
  </form>
</body>
</html>`);
        return;
      }

      if (reqUrl === '/saas/register' && req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', () => {
          const params = new URLSearchParams(body);
          const email = params.get('email') || '';
          const pwd = params.get('password') || '';
          if (email && pwd) {
            registeredSynthUsers.set(email, pwd);
            res.writeHead(302, {
              Location: '/saas/dashboard',
              'Set-Cookie': 'saas_session=valid_session_token; Path=/; HttpOnly; SameSite=Lax'
            });
            res.end();
          } else {
            res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end('<div role="alert">Champs manquants</div>');
          }
        });
        return;
      }

      if (reqUrl === '/saas/login' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html>
<html lang="fr">
<head><title>Connexion RestoCloud</title></head>
<body>
  <h1>Connexion</h1>
  <form method="POST" action="/saas/login">
    <input type="email" name="email" placeholder="E-mail" required />
    <input type="password" name="password" placeholder="Mot de passe" required />
    <button type="submit">Se connecter</button>
  </form>
</body>
</html>`);
        return;
      }

      if (reqUrl === '/saas/login' && req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', () => {
          const params = new URLSearchParams(body);
          const email = params.get('email') || '';
          const pwd = params.get('password') || '';
          if (registeredSynthUsers.get(email) === pwd) {
            res.writeHead(302, {
              Location: '/saas/dashboard',
              'Set-Cookie': 'saas_session=valid_session_token; Path=/; HttpOnly; SameSite=Lax'
            });
            res.end();
          } else {
            res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end('<!doctype html><html><body><div role="alert">Identifiants invalides</div></body></html>');
          }
        });
        return;
      }

      if (reqUrl === '/saas/dashboard') {
        if (!isAuthed) {
          res.writeHead(302, { Location: '/saas/login' });
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html>
<html lang="fr">
<head><title>Tableau de bord Connecté — RestoCloud</title></head>
<body>
  <h1>Bienvenue dans votre Tableau de bord</h1>
  <a href="/saas/reservations">Gérer les réservations</a>
  <button type="button">Déconnexion</button>
</body>
</html>`);
        return;
      }

      if (reqUrl === '/saas/reservations') {
        if (!isAuthed) {
          res.writeHead(302, { Location: '/saas/login' });
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><html lang="fr"><head><title>Réservations Internes</title></head><body><h1>Planning des Tables</h1></body></html>`);
        return;
      }

      // Multi-Step Onboarding Wizard + Inner Folders + Live API Fixture (Zenvvira-like)
      const isWizardAuthed = cookiesHeader.includes('wiz_auth=1');
      if (reqUrl === '/wizard') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html>
<html lang="fr">
<head><title>Elvira POS & Hôtellerie Cloud</title></head>
<body>
  <nav>
    <a href="#tarifs">Tarifs</a>
    <a href="#modules">Modules</a>
    <a href="/wizard/docs">Documentation</a>
    <a href="/wizard/register.html">Créer un compte gratuit</a>
  </nav>
  <main><h1>Logiciel Caisse POS, KDS & Hôtel Tout-en-un</h1></main>
</body>
</html>`);
        return;
      }

      if (reqUrl === '/wizard/docs') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><html lang="fr"><head><title>Documentation Elvira</title></head><body><h1>Guide des dossiers & modules</h1></body></html>`);
        return;
      }

      if (reqUrl === '/wizard/register.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html>
<html lang="fr">
<head><title>Inscription Multi-Étapes — Bienvenue sur votre futur Dashboard</title></head>
<body>
  <h1>Bienvenue — Configurez votre espace Dashboard en 3 étapes</h1>
  <div id="step1">
    <p>Étape 1 : Choisissez votre univers métier</p>
    <div class="sector-card" data-universe="restaurant" onclick="window.__sector='restaurant'; this.classList.add('selected')">Restaurant & POS</div>
    <button type="button" id="next1" onclick="if(window.__sector){document.getElementById('step1').style.display='none';document.getElementById('step2').style.display='block';}">Suivant →</button>
  </div>
  <div id="step2" style="display:none;">
    <p>Étape 2 : Votre établissement</p>
    <input type="text" id="estName" name="establishment" placeholder="Nom du restaurant" required />
    <input type="tel" id="estPhone" name="phone" placeholder="Téléphone" required />
    <button type="button" id="next2" onclick="if(document.getElementById('estName').value){document.getElementById('step2').style.display='none';document.getElementById('step3').style.display='block';}">Suivant →</button>
  </div>
  <div id="step3" style="display:none;">
    <p>Étape 3 : Compte administrateur & code PIN caisse</p>
    <input type="email" id="wizEmail" name="email" placeholder="Email pro" required />
    <input type="password" id="wizPass" name="password" placeholder="Mot de passe" required />
    <input type="text" id="wizPin" name="pin" maxlength="4" placeholder="Code PIN 4 chiffres" required />
    <button type="button" id="finishBtn" onclick="submitWizard()">Créer mon espace</button>
  </div>
  <script>
    async function submitWizard() {
      const email = document.getElementById('wizEmail').value;
      const password = document.getElementById('wizPass').value;
      const pin = document.getElementById('wizPin').value;
      if (!email || !password || !pin) return;
      const r = await fetch('/api/wizard-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, pin, sector: window.__sector })
      });
      if (r.ok) {
        localStorage.setItem('authToken', 'jwt_wiz_token_verified');
        document.cookie = 'wiz_auth=1; Path=/; SameSite=Lax';
        window.location.href = '/wizard/workspace';
      }
    }
  </script>
</body>
</html>`);
        return;
      }

      if (reqUrl === '/api/wizard-register' && req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', () => {
          res.writeHead(201, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, tenantId: 'wiz_25', receivedBytes: body.length }));
        });
        return;
      }

      if (reqUrl === '/api/wizard-stats') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ tablesOpen: 4, dailyRevenue: 1280, kdsHealthy: true }));
        return;
      }

      if (reqUrl === '/wizard/workspace') {
        if (!isWizardAuthed) {
          res.writeHead(302, { Location: '/wizard/register.html' });
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html>
<html lang="fr">
<head><title>Espace Connecté — Elvira Workspace</title></head>
<body>
  <h1>Tableau de bord Restaurant Connecté</h1>
  <a href="/wizard/pos/caisse">Ouvrir le dossier Caisse POS</a>
  <button type="button" role="tab">Vue Salle</button>
  <button type="button">Déconnexion</button>
  <script>fetch('/api/wizard-stats').catch(() => {});</script>
</body>
</html>`);
        return;
      }

      if (reqUrl === '/wizard/pos/caisse') {
        if (!isWizardAuthed) {
          res.writeHead(302, { Location: '/wizard/register.html' });
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><html lang="fr"><head><title>Caisse Tactile POS</title></head><body><h1>Terminal Caisse & Commandes</h1><p>Total Caisse : NaN €</p><button type="button" data-dead-button="true">Imprimer Ticket</button></body></html>`);
        return;
      }

      if (reqUrl === '/broken-link-404') {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
        return;
      }
      if (reqUrl === '/defect') {
        // Deliberately missing CSP, X-Frame-Options, X-Content-Type-Options, wildcard CORS, insecure cookie
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Set-Cookie': 'session_id=insecure_demo_cookie; Path=/',
          Server: 'Apache/2.4.49 (Unix)'
        });
        res.end(`<!doctype html>
<html>
<head><title>Controlled Test App</title></head>
<body>
  <div style="width: 1240px; background: #eee;">Wide fixed box causing 390px horizontal overflow</div>
  <h1>Controlled Defective Page</h1>
  <img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7">
  <a href="/broken-link-404">Broken Internal Link</a>
  <script>throw new Error("Intentional uncaught test runtime error");</script>
</body>
</html>`);
        return;
      }

      // Clean route for comparison / beta smoke
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'",
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin'
      });
      res.end(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="description" content="Clean hardened release candidate page for regression verification." />
  <title>Clean Release Page</title>
</head>
<body>
  <main><h1>Clean Hardened Release Candidate</h1><p>All controls healthy.</p></main>
</body>
</html>`);
    });

    await new Promise<void>((resolve) => targetServer.listen(0, '127.0.0.1', () => resolve()));
    const targetAddr = targetServer.address() as { port: number };
    targetBase = `http://127.0.0.1:${targetAddr.port}`;

    // 2. Platform API server + Autonomous Worker
    const app = createApiApp();
    apiServer = http.createServer(app);
    await new Promise<void>((resolve) => apiServer.listen(0, '127.0.0.1', () => resolve()));
    const apiAddr = apiServer.address() as { port: number };
    apiBase = `http://127.0.0.1:${apiAddr.port}`;
    process.env.API_BASE_URL = apiBase;

    await startAutonomousWorkerLoop();
  });

  afterAll(async () => {
    await stopAutonomousWorkerLoop();
    await new Promise<void>((resolve) => apiServer.close(() => resolve()));
    await new Promise<void>((resolve) => targetServer.close(() => resolve()));
    await closeDb();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function api(
    method: string,
    route: string,
    token?: string,
    body?: unknown
  ): Promise<{ status: number; json: any; headers: Headers }> {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    const res = await fetch(`${apiBase}${route}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: res.status, json, headers: res.headers };
  }

  it('1. Registers workspaces, persists multilingual preferences, and enforces TOTP MFA login challenges', async () => {
    const regA = await api('POST', '/api/v1/auth/register', undefined, {
      email: 'alice@alpha-sec.invalid',
      password: 'StrongPassword!2026',
      fullName: 'Alice Martin',
      organizationName: 'Alpha Security Labs',
      preferredLocale: 'fr'
    });
    expect(regA.status).toBe(201);
    expect(regA.json.user.isPlatformAdmin).toBe(true);
    expect(regA.json.user.preferredLocale).toBe('fr');
    ownerAToken = regA.json.token;

    // Upgrade Alpha workspace to 'pro' preview tier for multi-member & schedule tests
    const upg = await api('PATCH', '/api/v1/billing/settings', ownerAToken, {
      spendingLimitUsd: 25,
      dataRetentionDays: 90,
      previewPlanTier: 'pro'
    });
    expect(upg.status).toBe(200);
    expect(upg.json.planTier).toBe('pro');

    // Setup & enable TOTP MFA on Alice's account
    const setupMfa = await api('POST', '/api/v1/auth/mfa/setup', ownerAToken);
    expect(setupMfa.status).toBe(200);
    const totpSecret: string = setupMfa.json.secret;
    expect(setupMfa.json.otpauthUri).toContain('otpauth://totp/');

    const validCode = computeTotpCode(totpSecret);
    const enableMfa = await api('POST', '/api/v1/auth/mfa/enable', ownerAToken, {
      totpCode: validCode
    });
    expect(enableMfa.status).toBe(200);
    expect(enableMfa.json.mfaEnabled).toBe(true);

    // Login without TOTP must return 403 with mfaRequired: true
    const loginMissingMfa = await api('POST', '/api/v1/auth/login', undefined, {
      email: 'alice@alpha-sec.invalid',
      password: 'StrongPassword!2026'
    });
    expect(loginMissingMfa.status).toBe(403);
    expect(loginMissingMfa.json.mfaRequired).toBe(true);

    // Login with valid TOTP succeeds
    const loginWithMfa = await api('POST', '/api/v1/auth/login', undefined, {
      email: 'alice@alpha-sec.invalid',
      password: 'StrongPassword!2026',
      totpCode: computeTotpCode(totpSecret)
    });
    expect(loginWithMfa.status).toBe(200);
    ownerAToken = loginWithMfa.json.token;
  });

  it('2. Enforces RBAC role restrictions (viewer vs owner) and strict multi-tenant isolation', async () => {
    // Add Viewer member to Tenant A
    const addViewer = await api('POST', '/api/v1/team/members', ownerAToken, {
      email: 'viewer@alpha-sec.invalid',
      fullName: 'Victor Viewer',
      role: 'viewer',
      temporaryPassword: 'ViewerPassword!2026'
    });
    expect(addViewer.status).toBe(201);

    const loginViewer = await api('POST', '/api/v1/auth/login', undefined, {
      email: 'viewer@alpha-sec.invalid',
      password: 'ViewerPassword!2026'
    });
    expect(loginViewer.status).toBe(200);
    viewerAToken = loginViewer.json.token;

    // Viewer cannot create projects (requires developer+)
    const viewerCreateProj = await api('POST', '/api/v1/projects', viewerAToken, {
      name: 'Unauthorized Project',
      connectionType: 'url',
      targetUrl: `${targetBase}/defect`,
      environmentType: 'staging'
    });
    expect(viewerCreateProj.status).toBe(403);

    // Owner creates URL project
    const ownerCreateProj = await api('POST', '/api/v1/projects', ownerAToken, {
      name: 'Controlled Web Portal',
      description: 'Staging web application under test',
      connectionType: 'url',
      targetUrl: `${targetBase}/defect`,
      environmentType: 'staging'
    });
    expect(ownerCreateProj.status).toBe(201);
    urlProjectId = ownerCreateProj.json.project.id;

    // Register isolated Tenant B
    const regB = await api('POST', '/api/v1/auth/register', undefined, {
      email: 'bob@bravo-corp.invalid',
      password: 'BravoPassword!2026',
      fullName: 'Bob Weber',
      organizationName: 'Bravo GmbH',
      preferredLocale: 'de'
    });
    expect(regB.status).toBe(201);
    expect(regB.json.user.isPlatformAdmin).toBe(false);
    ownerBToken = regB.json.token;

    // Tenant B must get 404 on Tenant A project and 403 on Platform Admin overview
    const crossTenantGet = await api('GET', `/api/v1/projects/${urlProjectId}`, ownerBToken);
    expect(crossTenantGet.status).toBe(404);

    const nonAdminConsole = await api('GET', '/api/v1/admin/overview', ownerBToken);
    expect(nonAdminConsole.status).toBe(403);

    const adminConsole = await api('GET', '/api/v1/admin/overview', ownerAToken);
    expect(adminConsole.status).toBe(200);
    expect(adminConsole.json.tenants.length).toBeGreaterThanOrEqual(2);
  });

  it('3. Secures Smart Test Access credentials (scope confirmation, rotation, revocation, zero secret leakage)', async () => {
    const unconfirmed = await api('POST', '/api/v1/access-credentials', ownerAToken, {
      projectId: urlProjectId,
      label: 'Staging Test User',
      accessMethod: 'test_account',
      roleName: 'qa_tester',
      secretPayload: { username: 'qa@alpha-sec.invalid', password: 'SyntheticOnlyPassword!' },
      scopeConfirmed: false
    });
    expect(unconfirmed.status).toBe(400);

    const created = await api('POST', '/api/v1/access-credentials', ownerAToken, {
      projectId: urlProjectId,
      label: 'Staging Test User',
      accessMethod: 'test_account',
      roleName: 'qa_tester',
      secretPayload: { username: 'qa@alpha-sec.invalid', password: 'SyntheticOnlyPassword!' },
      scopeConfirmed: true
    });
    expect(created.status).toBe(201);
    const credId = created.json.credential.id;

    // Listing credentials must NEVER expose plaintext or encrypted_payload
    const listCreds = await api('GET', `/api/v1/access-credentials?projectId=${urlProjectId}`, ownerAToken);
    expect(listCreds.status).toBe(200);
    const rawListJson = JSON.stringify(listCreds.json);
    expect(rawListJson).not.toContain('SyntheticOnlyPassword!');
    expect(rawListJson).not.toContain('encrypted_payload');

    // Rotate & revoke
    const rotated = await api('POST', `/api/v1/access-credentials/${credId}/rotate`, ownerAToken, {
      secretPayload: { username: 'qa@alpha-sec.invalid', password: 'RotatedSyntheticPassword!2' }
    });
    expect(rotated.status).toBe(200);

    const revoked = await api('POST', `/api/v1/access-credentials/${credId}/revoke`, ownerAToken);
    expect(revoked.status).toBe(200);
    expect(revoked.json.status).toBe('revoked');

    const db = await getDb();
    const dbCred = await db.queryOne<Record<string, any>>(
      'SELECT status, encrypted_payload FROM access_credentials WHERE id = $1',
      [credId]
    );
    expect(dbCred?.status).toBe('revoked');
    expect(dbCred?.encrypted_payload).toBe('REVOKED');
  });

  it('4. Rejects malicious Zip-Slip uploads and executes static code & patch audit on valid ZIP archives', async () => {
    // Craft malicious Zip-Slip archive with raw path "../pwn.js"
    const badZip = new JSZip();
    badZip.files['../pwn.js'] = {
      name: '../pwn.js',
      dir: false,
      date: new Date(),
      comment: '',
      unixPermissions: null,
      dosPermissions: null,
      options: { compression: 'STORE', compressionOptions: null },
      _data: Buffer.from('console.log(1);')
    } as any;
    // Simpler reliable way: test assertSafeEntryPath via JSZip standard file with backslashes `..\\pwn.js`
    const traversalZip = new JSZip();
    traversalZip.file('..\\..\\evil.js', 'alert(1)');
    const badBuf = await traversalZip.generateAsync({ type: 'nodebuffer' });

    const badForm = new FormData();
    badForm.append('name', 'Malicious Archive');
    badForm.append('archive', new Blob([new Uint8Array(badBuf)], { type: 'application/zip' }), 'evil.zip');

    const badRes = await fetch(`${apiBase}/api/v1/projects/upload-zip`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerAToken}` },
      body: badForm
    });
    expect(badRes.status).toBe(400);

    // Valid source archive containing intentional static defects
    const goodZip = new JSZip();
    goodZip.file(
      'package.json',
      JSON.stringify({ name: 'demo-svc', version: '1.0.0', dependencies: { express: '^4.19.2' } })
    );
    goodZip.file(
      'src/handler.ts',
      [
        'import crypto from "node:crypto";',
        'export function runUserCode(input: string, db: any) {',
        '  const api_key = "sk_live_synthetic_example_key_1234567890abcdef";',
        '  const legacyDigest = crypto.createHash("md5").update(input).digest("hex");',
        '  try { db.ping(); } catch (err) {}',
        '  const q = "SELECT * FROM accounts WHERE id = " + input;',
        '  return eval(input) || db.exec(q) || legacyDigest;',
        '}'
      ].join('\n')
    );
    goodZip.file('Dockerfile', 'FROM node:22\nWORKDIR /srv\nCMD ["node", "index.js"]\n');
    const goodBuf = await goodZip.generateAsync({ type: 'nodebuffer' });

    const goodForm = new FormData();
    goodForm.append('name', 'Demo Backend ZIP');
    goodForm.append('environmentType', 'staging');
    goodForm.append('archive', new Blob([new Uint8Array(goodBuf)], { type: 'application/zip' }), 'backend.zip');

    const goodRes = await fetch(`${apiBase}/api/v1/projects/upload-zip`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerAToken}` },
      body: goodForm
    });
    expect(goodRes.status).toBe(201);
    const goodJson = await goodRes.json();
    zipProjectId = goodJson.project.id;
    expect(goodJson.archiveInspection.inspectableTextFiles).toBe(3);

    // Launch specialized code + security + reliability audit on ZIP project
    const zipAuditRes = await api('POST', '/api/v1/audits', ownerAToken, {
      projectId: zipProjectId,
      mode: 'specialized',
      selectedModules: ['security', 'code_architecture', 'reliability_infra'],
      environmentType: 'staging',
      safeNonDestructive: true,
      scopeApproved: true,
      accessCredentialIds: []
    });
    expect(zipAuditRes.status).toBe(201);
    const zipAuditId = zipAuditRes.json.audit.id;

    for (let i = 0; i < 40; i++) {
      const poll = await api('GET', `/api/v1/audits/${zipAuditId}`, ownerAToken);
      if (poll.json.audit.status === 'completed' || poll.json.audit.status === 'failed') break;
      await sleep(300);
    }

    const zipDetail = await api('GET', `/api/v1/audits/${zipAuditId}`, ownerAToken);
    expect(zipDetail.json.audit.status).toBe('completed');
    const codes = zipDetail.json.findings.map((f: any) => f.canonical_code);
    expect(codes).toContain('CODE_DANGEROUS_EXECUTION');
    expect(codes).toContain('CODE_SQL_CONCAT');
    expect(codes).toContain('CODE_WEAK_CRYPTO_OR_AUTH');
    expect(codes).toContain('CODE_SILENT_ERROR_SWALLOW');
    expect(codes).toContain('SEC_EXPOSED_SECRET');
  });

  it('5. Executes a real Complete Intelligent Audit with Playwright Chromium, Axe-Core, screenshots, and multilingual PDF/JSON/SARIF/ZIP/PATCH exports', async () => {
    // Create with scopeApproved: false first to verify awaiting_access gate
    const launch = await api('POST', '/api/v1/audits', ownerAToken, {
      projectId: urlProjectId,
      mode: 'complete_intelligent',
      selectedModules: [],
      environmentType: 'staging',
      safeNonDestructive: true,
      scopeApproved: false,
      accessCredentialIds: []
    });
    expect(launch.status).toBe(201);
    primaryAuditId = launch.json.audit.id;
    expect(launch.json.audit.status).toBe('awaiting_access');

    // Approve scope -> worker claims and runs all 13 agents
    const approve = await api('POST', `/api/v1/audits/${primaryAuditId}/approve-scope`, ownerAToken);
    expect(approve.status).toBe(200);
    expect(approve.json.status).toBe('queued');

    for (let i = 0; i < 90; i++) {
      const poll = await api('GET', `/api/v1/audits/${primaryAuditId}`, ownerAToken);
      if (poll.json.audit.status === 'completed' || poll.json.audit.status === 'failed') break;
      await sleep(350);
    }

    const detail = await api('GET', `/api/v1/audits/${primaryAuditId}?locale=en`, ownerAToken);
    expect(detail.status).toBe(200);
    expect(detail.json.audit.status).toBe('completed');
    expect(typeof detail.json.audit.score_overall).toBe('number');
    expect(detail.json.agentRuns.length).toBeGreaterThanOrEqual(10);

    const findingCodes = detail.json.findings.map((f: any) => f.canonical_code);
    expect(findingCodes).toContain('SEC_MISSING_CSP');
    expect(findingCodes).toContain('SEC_MISSING_XFO');
    expect(findingCodes).toContain('FUNC_PAGE_EXCEPTION');
    expect(findingCodes).toContain('FUNC_BROKEN_LINK');
    expect(findingCodes).toContain('MOB_HORIZONTAL_OVERFLOW');

    // Verify real PNG screenshot artifact captured by Playwright
    const screenshots = detail.json.artifacts.filter((a: any) => a.kind === 'screenshot');
    expect(screenshots.length).toBeGreaterThanOrEqual(1);
    const artRes = await fetch(`${apiBase}/api/v1/artifacts/${screenshots[0].id}`, {
      headers: { Authorization: `Bearer ${ownerAToken}` }
    });
    expect(artRes.status).toBe(200);
    const pngBytes = Buffer.from(await artRes.arrayBuffer());
    expect(pngBytes[0]).toBe(0x89);
    expect(pngBytes[1]).toBe(0x50); // 'P'
    expect(pngBytes[2]).toBe(0x4e); // 'N'
    expect(pngBytes[3]).toBe(0x47); // 'G'

    // Verify Tenant B cannot access Tenant A's audit or exports
    const crossExport = await api('GET', `/api/v1/reports/${primaryAuditId}/export?format=json`, ownerBToken);
    expect(crossExport.status).toBe(404);

    // Export in EN, FR, DE without re-running audit
    const jsonEn = await api('GET', `/api/v1/reports/${primaryAuditId}/export?format=json&locale=en`, ownerAToken);
    const jsonFr = await api('GET', `/api/v1/reports/${primaryAuditId}/export?format=json&locale=fr`, ownerAToken);
    const jsonDe = await api('GET', `/api/v1/reports/${primaryAuditId}/export?format=json&locale=de`, ownerAToken);
    expect(jsonEn.status).toBe(200);
    expect(jsonFr.status).toBe(200);
    expect(jsonDe.status).toBe(200);

    const cspEn = jsonEn.json.findings.find((f: any) => f.canonicalCode === 'SEC_MISSING_CSP');
    const cspFr = jsonFr.json.findings.find((f: any) => f.canonicalCode === 'SEC_MISSING_CSP');
    const cspDe = jsonDe.json.findings.find((f: any) => f.canonicalCode === 'SEC_MISSING_CSP');
    expect(cspEn.localized.title).toContain('Missing Content-Security-Policy');
    expect(cspFr.localized.title).toContain('manquant');
    expect(cspDe.localized.title).toContain('Fehlender Content-Security-Policy');

    // PDF Binary Verification
    const pdfRes = await fetch(`${apiBase}/api/v1/reports/${primaryAuditId}/export?format=pdf&locale=fr`, {
      headers: { Authorization: `Bearer ${ownerAToken}` }
    });
    expect(pdfRes.status).toBe(200);
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    expect(pdfBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfBuf.byteLength).toBeGreaterThan(1200);

    // SARIF 2.1.0 Verification
    const sarifRes = await api('GET', `/api/v1/reports/${primaryAuditId}/export?format=sarif&locale=en`, ownerAToken);
    expect(sarifRes.status).toBe(200);
    expect(sarifRes.json.version).toBe('2.1.0');
    expect(sarifRes.json.runs[0].results.length).toBeGreaterThanOrEqual(4);

    // Evidence ZIP Bundle Verification
    const zipExpRes = await fetch(`${apiBase}/api/v1/reports/${primaryAuditId}/export?format=zip&locale=de`, {
      headers: { Authorization: `Bearer ${ownerAToken}` }
    });
    expect(zipExpRes.status).toBe(200);
    const zipExpBuf = Buffer.from(await zipExpRes.arrayBuffer());
    const unpacked = await JSZip.loadAsync(zipExpBuf);
    expect(Object.keys(unpacked.files)).toContain('report-de.pdf');
    expect(Object.keys(unpacked.files)).toContain('report-de.json');
    expect(Object.keys(unpacked.files)).toContain('report.sarif.json');
    expect(Object.keys(unpacked.files)).toContain('suggested-fixes.patch');
    expect(Object.keys(unpacked.files)).toContain('AI-REMEDIATION-PROMPTS-de.md');

    // Expiring HMAC Share Link + Outbox Email Notification
    const shareRes = await api('POST', `/api/v1/reports/${primaryAuditId}/share-link`, ownerAToken, {
      format: 'json',
      locale: 'fr',
      expiresInHours: 12
    });
    expect(shareRes.status).toBe(201);
    const pubRes = await fetch(shareRes.json.downloadUrl);
    expect(pubRes.status).toBe(200);

    const forgedPubRes = await fetch(`${shareRes.json.downloadUrl}tampered`);
    expect(forgedPubRes.status).toBe(403);

    const emailRes = await api('POST', `/api/v1/reports/${primaryAuditId}/email`, ownerAToken, {
      recipientEmail: 'alice@alpha-sec.invalid',
      locale: 'fr'
    });
    expect(emailRes.status).toBe(200);
    expect(emailRes.json.delivered).toBe(true);
  });

  it('6. Runs Beta Feature Testing, compares baseline vs release audits, recovers stale jobs, and triggers CI webhooks', async () => {
    // Create clean release candidate project to compare against defective audit
    const cleanProj = await api('POST', '/api/v1/projects', ownerAToken, {
      name: 'Clean Release Candidate',
      connectionType: 'url',
      targetUrl: `${targetBase}/clean`,
      environmentType: 'staging'
    });
    expect(cleanProj.status).toBe(201);
    const cleanProjectId = cleanProj.json.project.id;

    const scenariosRes = await api('POST', '/api/v1/beta/propose-scenarios', ownerAToken, {
      featureName: 'Hardened Checkout Header Upgrade',
      expectedBehavior: 'Renders cleanly with strict security headers and zero JS errors.',
      betaMode: 'quick_smoke'
    });
    expect(scenariosRes.status).toBe(200);
    expect(scenariosRes.json.proposedScenarios.length).toBeGreaterThanOrEqual(3);

    const launchBeta = await api('POST', '/api/v1/audits', ownerAToken, {
      projectId: cleanProjectId,
      mode: 'beta_feature',
      selectedModules: ['security', 'functionality', 'mobile'],
      environmentType: 'staging',
      safeNonDestructive: true,
      scopeApproved: true,
      baselineAuditId: primaryAuditId,
      betaConfig: {
        betaMode: 'quick_smoke',
        featureName: 'Hardened Checkout Header Upgrade',
        featureDescription: 'Security headers and clean responsive checkout wrapper.',
        expectedBehavior: 'Renders cleanly with strict security headers and zero JS errors.',
        targetPathOrEndpoint: '/clean',
        proposedScenarios: scenariosRes.json.proposedScenarios
      }
    });
    expect(launchBeta.status).toBe(201);
    betaAuditId = launchBeta.json.audit.id;

    for (let i = 0; i < 80; i++) {
      const poll = await api('GET', `/api/v1/audits/${betaAuditId}`, ownerAToken);
      if (poll.json.audit.status === 'completed' || poll.json.audit.status === 'failed') break;
      await sleep(350);
    }

    const betaDetail = await api('GET', `/api/v1/audits/${betaAuditId}`, ownerAToken);
    expect(betaDetail.json.audit.status).toBe('completed');
    expect(betaDetail.json.audit.betaReadiness).toBeTruthy();
    expect(betaDetail.json.audit.betaReadiness.humanApprovalRequired).toBe(true);

    // Compare defective audit vs hardened beta audit
    const cmp = await api('GET', `/api/v1/audits/compare/${primaryAuditId}/${betaAuditId}`, ownerAToken);
    expect(cmp.status).toBe(200);
    expect(cmp.json.summary.resolvedFindingsCount).toBeGreaterThanOrEqual(4);
    expect(cmp.json.summary.scoreDelta).toBeGreaterThan(0);

    // Worker Crash Recovery Verification
    const db = await getDb();
    const staleId = 'aud_stale_recovery_test';
    const staleTime = new Date(Date.now() - 120_000).toISOString();
    await db.execute(
      `INSERT INTO audits
       (id, tenant_id, project_id, mode, status, current_stage, worker_id, worker_heartbeat_at, attempt_count, max_attempts, queued_at, created_at)
       SELECT $1, tenant_id, id, 'specialized', 'running', 'running', 'dead-worker-99', $2, 1, 2, $2, $2
       FROM projects WHERE id = $3`,
      [staleId, staleTime, cleanProjectId]
    );

    const recoveredCount = await db.recoverStaleAudits(15_000);
    expect(recoveredCount).toBeGreaterThanOrEqual(1);
    const recoveredRow = await db.queryOne<Record<string, any>>(
      'SELECT status, worker_id FROM audits WHERE id = $1',
      [staleId]
    );
    expect(recoveredRow?.status).toBe('queued');
    expect(recoveredRow?.worker_id).toBeNull();
    // Cancel recovered test job so worker doesn't leave background work running on teardown
    await api('POST', `/api/v1/audits/${staleId}/cancel`, ownerAToken);

    // Schedule creation, duplicate prevention, and CI/CD webhook trigger
    const sched = await api('POST', '/api/v1/schedules', ownerAToken, {
      projectId: cleanProjectId,
      name: 'Post-Deploy Smoke Gate',
      triggerType: 'post_deploy',
      mode: 'specialized',
      selectedModules: ['security'],
      notifyMinSeverity: 'high'
    });
    expect(sched.status).toBe(201);
    const webhookToken = sched.json.schedule.webhookTokenOnce;
    expect(webhookToken).toBeTruthy();

    // Duplicate schedule blocked with 409
    const dupSched = await api('POST', '/api/v1/schedules', ownerAToken, {
      projectId: cleanProjectId,
      name: 'Duplicate Post-Deploy',
      triggerType: 'post_deploy',
      mode: 'specialized',
      selectedModules: ['security'],
      notifyMinSeverity: 'high'
    });
    expect(dupSched.status).toBe(409);

    // Trigger webhook
    const whRes = await fetch(`${apiBase}/api/v1/webhooks/schedule/${sched.json.schedule.id}`, {
      method: 'POST',
      headers: { 'X-AUA-Webhook-Token': webhookToken }
    });
    expect(whRes.status).toBe(201);
    const whJson = await whRes.json();
    await api('POST', `/api/v1/audits/${whJson.auditId}/cancel`, ownerAToken);
  });

  it('7. Understands application domain, computes 3 Universal Pillar Scores, creates synthetic .invalid accounts, and audits unlocked authenticated pages', async () => {
    const saasProj = await api('POST', '/api/v1/projects', ownerAToken, {
      name: 'RestoCloud SaaS App',
      connectionType: 'url',
      targetUrl: `${targetBase}/saas`,
      environmentType: 'sandbox'
    });
    expect(saasProj.status).toBe(201);
    const saasProjectId = saasProj.json.project.id;

    // A) Audit with Synthetic Account Creation + Unlocked Connected Workspace Exploration
    const signupAudit = await api('POST', '/api/v1/audits', ownerAToken, {
      projectId: saasProjectId,
      mode: 'complete_intelligent',
      selectedModules: [],
      environmentType: 'sandbox',
      safeNonDestructive: false,
      scopeApproved: true,
      accessCredentialIds: [],
      authExploration: {
        mode: 'register_and_login'
      }
    });
    expect(signupAudit.status).toBe(201);
    const signupAuditId = signupAudit.json.audit.id;

    for (let i = 0; i < 90; i++) {
      const poll = await api('GET', `/api/v1/audits/${signupAuditId}`, ownerAToken);
      if (poll.json.audit.status === 'completed' || poll.json.audit.status === 'failed') break;
      await sleep(350);
    }

    const saasDetail = await api('GET', `/api/v1/audits/${signupAuditId}?locale=fr`, ownerAToken);
    expect(saasDetail.status).toBe(200);
    expect(saasDetail.json.audit.status).toBe('completed');

    const cov = saasDetail.json.audit.coverageSummary;
    expect(cov.pillarScores).toBeTruthy();
    expect(typeof cov.pillarScores.functionalityJourneys).toBe('number');
    expect(typeof cov.pillarScores.securityProtection).toBe('number');
    expect(typeof cov.pillarScores.performanceQuality).toBe('number');

    const profile = cov.applicationProfile;
    expect(profile).toBeTruthy();
    expect(profile.categoryKey).toBe('booking_hospitality_pos');
    expect(profile.purposeSummary.fr).toContain('RestoCloud');
    expect(profile.detectedAuthFlows.hasSignupFlow).toBe(true);
    expect(profile.detectedAuthFlows.hasLoginFlow).toBe(true);
    expect(profile.signupExecution.status).toBe('succeeded');
    expect(profile.signupExecution.syntheticIdentityUsed).toContain('@synthetic-audit.invalid');

    const visitedUrls = profile.crawledPages.map((p: any) => p.url);
    expect(visitedUrls.some((u: string) => u.endsWith('/saas/dashboard'))).toBe(true);
    expect(visitedUrls.some((u: string) => u.endsWith('/saas/reservations'))).toBe(true);
    expect(profile.interactiveStats.authenticatedPagesVisited).toBeGreaterThanOrEqual(2);

    // B) Audit with Existing Test Account Login via Smart Access Vault
    const vaultAcc = await api('POST', '/api/v1/access-credentials', ownerAToken, {
      projectId: saasProjectId,
      label: 'Existing Sandbox Account',
      accessMethod: 'test_account',
      roleName: 'manager',
      secretPayload: { username: 'existing@saas-demo.invalid', password: 'TestPass!2026' },
      scopeConfirmed: true
    });
    expect(vaultAcc.status).toBe(201);

    const loginAudit = await api('POST', '/api/v1/audits', ownerAToken, {
      projectId: saasProjectId,
      mode: 'specialized',
      selectedModules: ['functionality', 'security'],
      environmentType: 'sandbox',
      safeNonDestructive: true,
      scopeApproved: true,
      accessCredentialIds: [vaultAcc.json.credential.id],
      authExploration: {
        mode: 'login_existing'
      }
    });
    expect(loginAudit.status).toBe(201);
    const loginAuditId = loginAudit.json.audit.id;

    for (let i = 0; i < 80; i++) {
      const poll = await api('GET', `/api/v1/audits/${loginAuditId}`, ownerAToken);
      if (poll.json.audit.status === 'completed' || poll.json.audit.status === 'failed') break;
      await sleep(350);
    }

    const loginDetail = await api('GET', `/api/v1/audits/${loginAuditId}?locale=fr`, ownerAToken);
    expect(loginDetail.json.audit.status).toBe('completed');
    const loginProfile = loginDetail.json.audit.coverageSummary.applicationProfile;
    expect(loginProfile.loginExecution.status).toBe('succeeded');
    expect(
      loginProfile.crawledPages.some((p: any) => p.url.endsWith('/saas/dashboard') && p.authenticated)
    ).toBe(true);
  });

  it('8. Completes multi-step registration wizards via 1-Click Quick-Launch, explores inner folders & live APIs, detects UI text corruption, dead buttons & unprotected APIs, and builds the complete executedChecks dossier', async () => {
    const quickLaunch = await api('POST', '/api/v1/audits/quick-launch', ownerAToken, {
      targetUrl: `${targetBase}/wizard`,
      projectName: 'Elvira Multi-Step POS Suite',
      authMode: 'register_and_login',
      environmentType: 'sandbox'
    });
    expect(quickLaunch.status).toBe(201);
    expect(quickLaunch.json.project.id).toBeTruthy();
    const wizAuditId = quickLaunch.json.audit.id;

    for (let i = 0; i < 95; i++) {
      const poll = await api('GET', `/api/v1/audits/${wizAuditId}`, ownerAToken);
      if (poll.json.audit.status === 'completed' || poll.json.audit.status === 'failed') break;
      await sleep(350);
    }

    const detail = await api('GET', `/api/v1/audits/${wizAuditId}?locale=fr`, ownerAToken);
    expect(detail.status).toBe(200);
    if (detail.json.audit.status !== 'completed') {
      // Diagnostic only: dump the real live telemetry trail to locate the stalled stage
      const trail = getAuditLiveHistory(wizAuditId).map(
        (e) => `${e.timestamp.slice(11, 23)} [${e.agentKey}] ${e.message.en}`
      );
      console.log(`[TEST8-DIAG] status=${detail.json.audit.status} stage=${detail.json.audit.current_stage}\n${trail.join('\n')}`);
    }
    expect(detail.json.audit.status).toBe('completed');

    const cov = detail.json.audit.coverageSummary;
    const profile = cov.applicationProfile;
    expect(profile.signupExecution.status).toBe('succeeded');
    expect(profile.signupExecution.wizardStepsCompleted).toBeGreaterThanOrEqual(3);

    const crawledUrls: string[] = profile.crawledPages.map((p: any) => p.url);
    // Anchor fragments (#tarifs, #modules) must be stripped and never crawled as duplicate entries
    expect(crawledUrls.some((u) => u.includes('#'))).toBe(false);
    // Both public docs and unlocked inner folders (/wizard/workspace and /wizard/pos/caisse) explored
    expect(crawledUrls.some((u) => u.endsWith('/wizard/docs'))).toBe(true);
    expect(crawledUrls.some((u) => u.endsWith('/wizard/workspace'))).toBe(true);
    expect(crawledUrls.some((u) => u.endsWith('/wizard/pos/caisse'))).toBe(true);

    // Live /api/wizard-stats JSON call observed during browser exploration
    expect(profile.interactiveStats.apiEndpointsObserved).toBeGreaterThanOrEqual(1);

    // V4 Deep-Inspection findings: UI_TEXT_CORRUPTION, FUNC_DEAD_INTERACTION, SEC_UNPROTECTED_API
    const findingCodes = detail.json.findings.map((f: any) => f.canonical_code);
    expect(findingCodes).toContain('UI_TEXT_CORRUPTION');
    expect(findingCodes).toContain('FUNC_DEAD_INTERACTION');
    expect(findingCodes).toContain('SEC_UNPROTECTED_API');

    // Complete executedChecks verification dossier & real-time telemetry timeline recorded
    expect(Array.isArray(cov.executedChecks)).toBe(true);
    expect(cov.executedChecks.length).toBeGreaterThanOrEqual(14);
    expect(cov.executedChecks.some((c: any) => c.id === 'chk_ui_integrity')).toBe(true);
    expect(cov.executedChecks.some((c: any) => c.id === 'chk_interactive_controls')).toBe(true);
    expect(cov.executedChecks.some((c: any) => c.id === 'chk_sensitive_files')).toBe(true);
    expect(cov.executedChecks.some((c: any) => c.id === 'chk_js_bundles_sourcemaps')).toBe(true);
    expect(cov.executedChecks.some((c: any) => c.status === 'passed')).toBe(true);

    // V5 Cyber-Defense Posture Grade, Dot-file Probes & 100% Universal Patch Diff coverage
    expect(['A+', 'A', 'B', 'C', 'D', 'F']).toContain(profile.interactiveStats.securityPostureGrade);
    expect(profile.interactiveStats.sensitivePathsProbed).toBeGreaterThanOrEqual(2);
    expect(
      detail.json.findings.every((f: any) => typeof f.patch_diff === 'string' && f.patch_diff.includes('---'))
    ).toBe(true);

    expect(Array.isArray(cov.activityTimeline)).toBe(true);
    expect(cov.activityTimeline.length).toBeGreaterThanOrEqual(8);
    expect(cov.activityTimeline.some((ev: any) => Boolean(ev.screenshotArtifactId))).toBe(true);
    expect(cov.liveCounters.pagesExplored).toBeGreaterThanOrEqual(4);
  });
});

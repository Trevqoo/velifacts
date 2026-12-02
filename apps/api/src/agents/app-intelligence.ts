import type { Page } from 'playwright';
import type {
  ApplicationIntelligenceProfile,
  AuthStepOutcome,
  CrawledPageRecord,
  PillarScores,
  SupportedLocale
} from '@aua/shared';
import { assertSafeTargetUrl } from '../security/ssrf-guard';
import type { AuditRuntimeContext } from './types';

export interface DomSignalSnapshot {
  title: string;
  metaDescription: string;
  headings: string[];
  buttonLabels: string[];
  linkItems: Array<{ href: string; text: string }>;
  inputDescriptors: Array<{ type: string; name: string; placeholder: string; ariaLabel: string }>;
  formsCount: number;
  buttonsCount: number;
  hasPasswordInput: boolean;
  hasSearchInput: boolean;
  hasCaptchaOrOtp: boolean;
  brokenImageUrls: string[];
  tabsAndTogglesCount: number;
  uiTextAnomalies: string[];
}

export function normalizeCrawlUrl(rawUrl: string, baseUrl: string): string | null {
  const trimmed = (rawUrl || '').trim();
  if (
    !trimmed ||
    trimmed === '#' ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('javascript:') ||
    trimmed.startsWith('data:')
  ) {
    return null;
  }

  try {
    const base = new URL(baseUrl);
    const resolved = new URL(trimmed, base);
    if (resolved.origin !== base.origin) return null;

    // Strip standard anchor fragments (#section or trailing #) while preserving SPA hash routes (#/...)
    if (resolved.hash && !resolved.hash.startsWith('#/') && !resolved.hash.startsWith('#!/')) {
      resolved.hash = '';
    }

    const lowerPath = resolved.pathname.toLowerCase();
    // Ignore invalid template literals embedded literally in HTML markup (e.g. ${tier.id})
    if (resolved.search.includes('${') || lowerPath.includes('${')) {
      return null;
    }

    if (
      /\.(png|jpe?g|gif|webp|svg|ico|css|js|mjs|map|woff2?|ttf|eot|pdf|zip|tar|gz|mp4|webm|mp3)$/i.test(
        lowerPath
      )
    ) {
      return null;
    }

    return resolved.toString();
  } catch {
    return null;
  }
}

export function canonicalRouteKey(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    let p = u.pathname.replace(/\/index\.html?$/i, '/');
    if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
    const hashRoute = u.hash.startsWith('#/') || u.hash.startsWith('#!/') ? u.hash : '';
    return `${u.origin}${p}${u.search}${hashRoute}`;
  } catch {
    return rawUrl;
  }
}

const CATEGORY_LABELS: Record<
  ApplicationIntelligenceProfile['categoryKey'],
  Record<SupportedLocale, string>
> = {
  saas_workspace: {
    en: 'SaaS Platform / Business Web Application',
    fr: 'Plateforme SaaS / Application Métier Web',
    de: 'SaaS-Plattform / Geschäftsanwendung'
  },
  ecommerce_store: {
    en: 'E-Commerce Store / Online Marketplace',
    fr: 'Boutique E-Commerce / Catalogue Marchand',
    de: 'E-Commerce-Shop / Online-Marktplatz'
  },
  booking_hospitality_pos: {
    en: 'Hospitality, Booking & Point-of-Sale (POS) System',
    fr: 'Système Réservation, Hôtellerie & Restauration (POS)',
    de: 'Buchungs-, Gastronomie- & Kassensystem (POS)'
  },
  fintech_billing: {
    en: 'Finance, Billing & Payment Application',
    fr: 'Application Finance, Facturation & Paiement',
    de: 'Finanz-, Abrechnungs- & Zahlungsanwendung'
  },
  developer_api_portal: {
    en: 'API Service, Cloud & Developer Tooling',
    fr: 'Service API, Outil Développeur & Plateforme Cloud',
    de: 'API-Dienst, Entwickler-Tool & Cloud-Plattform'
  },
  content_media: {
    en: 'Editorial Media, Blog & Knowledge Portal',
    fr: 'Média Éditorial, Blog & Portail d’Information',
    de: 'Medien-, Blog- & Wissensportal'
  },
  corporate_marketing: {
    en: 'Showcase Website / Corporate Portal',
    fr: 'Site Vitrine / Portail Entreprise',
    de: 'Unternehmenswebsite / Präsentationsportal'
  },
  source_code_repository: {
    en: 'Software Source Repository / Code Archive',
    fr: 'Dépôt de Code Source / Archive Logicielle',
    de: 'Quellcode-Repository / Software-Archiv'
  }
};

export function createNotRequestedAuthOutcome(): AuthStepOutcome {
  return {
    attempted: false,
    status: 'not_requested',
    details: {
      en: 'Not requested for this audit run.',
      fr: 'Non demandé pour cet audit.',
      de: 'Für diesen Audit-Lauf nicht angefordert.'
    }
  };
}

export async function extractDomSignals(page: Page): Promise<DomSignalSnapshot> {
  return page.evaluate(() => {
    const title = (document.title || '').trim();
    const metaDescription =
      document.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() || '';
    const headings = Array.from(document.querySelectorAll('h1, h2, h3'))
      .map((h) => (h.textContent || '').trim())
      .filter(Boolean)
      .slice(0, 15);
    const buttons = Array.from(document.querySelectorAll('button, input[type="submit"], [role="button"]'));
    const buttonLabels = buttons
      .map((b) => (b.textContent || b.getAttribute('value') || b.getAttribute('aria-label') || '').trim())
      .filter(Boolean)
      .slice(0, 25);

    const rawLinkMap = new Map<string, string>();
    for (const a of Array.from(document.querySelectorAll('a[href]'))) {
      const href = (a as HTMLAnchorElement).href;
      if (href && href.startsWith('http') && !rawLinkMap.has(href)) {
        rawLinkMap.set(href, (a.textContent || a.getAttribute('aria-label') || '').trim().slice(0, 80));
      }
      if (rawLinkMap.size >= 60) break;
    }

    // Also harvest [data-href] and onclick location navigations used in modern web apps / dashboards
    for (const el of Array.from(document.querySelectorAll('[data-href], [onclick]'))) {
      if (rawLinkMap.size >= 60) break;
      const dataHref = el.getAttribute('data-href');
      const onclick = el.getAttribute('onclick') || '';
      let candidate = dataHref || '';
      if (!candidate && onclick) {
        const m = onclick.match(/(?:location\.href|window\.location)\s*=\s*['"]([^'"]+)['"]/i);
        if (m?.[1]) candidate = m[1];
      }
      if (candidate) {
        try {
          const abs = new URL(candidate, window.location.href).toString();
          if (abs.startsWith('http') && !rawLinkMap.has(abs)) {
            rawLinkMap.set(abs, (el.textContent || '').trim().slice(0, 80));
          }
        } catch {}
      }
    }

    const linkItems = Array.from(rawLinkMap.entries()).map(([href, text]) => ({ href, text }));

    const inputs = Array.from(document.querySelectorAll('input, select, textarea'));
    const inputDescriptors = inputs.slice(0, 30).map((el) => ({
      type: (el.getAttribute('type') || el.tagName.toLowerCase()).toLowerCase(),
      name: (el.getAttribute('name') || el.getAttribute('id') || '').toLowerCase(),
      placeholder: (el.getAttribute('placeholder') || '').toLowerCase(),
      ariaLabel: (el.getAttribute('aria-label') || '').toLowerCase()
    }));

    const hasPasswordInput = inputDescriptors.some((i) => i.type === 'password');
    const hasSearchInput = inputDescriptors.some(
      (i) =>
        i.type === 'search' ||
        i.name.includes('search') ||
        i.placeholder.includes('search') ||
        i.placeholder.includes('recherch') ||
        i.placeholder.includes('suche')
    );

    const hasCaptchaOrOtp = Boolean(
      document.querySelector(
        'iframe[src*="recaptcha"], iframe[src*="turnstile"], iframe[src*="hcaptcha"], .g-recaptcha, .cf-turnstile, .h-captcha, input[autocomplete="one-time-code"]'
      )
    );

    const brokenImageUrls = Array.from(document.querySelectorAll('img'))
      .filter((img) => {
        const src = (img as HTMLImageElement).src || '';
        return src.startsWith('http') && (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth === 0;
      })
      .map((img) => (img as HTMLImageElement).src)
      .slice(0, 10);

    const tabsAndTogglesCount = document.querySelectorAll(
      '[role="tab"], details > summary, [data-bs-toggle="tab"], [data-tab]'
    ).length;

    // Detect visible UI text corruption (NaN, [object Object], raw undefined values, unrendered {{tokens}}, raw i18n keys)
    const uiTextAnomalies: string[] = [];
    const visibleText = (document.body?.innerText || '').slice(0, 60_000);
    const anomalyRegexes: Array<{ label: string; regex: RegExp }> = [
      { label: '[object Object]', regex: /\[object Object\]/ },
      { label: 'NaN value', regex: /(?:[$€£]\s*NaN\b|\bNaN\s*[%€$£]|:\s*NaN\b|\bTotal\s*:\s*NaN\b)/ },
      {
        label: 'undefined value',
        regex: /(?:[$€£]\s*undefined\b|\bundefined\s*[%€$£]|:\s*undefined\b|\b(?:Bonjour|Hello|Welcome|Willkommen)\s+undefined\b)/i
      },
      { label: 'Unrendered {{template}}', regex: /\{\{\s*[a-zA-Z0-9_.]+\s*\}\}/ },
      {
        label: 'Raw i18n key',
        regex: /\b(?:i18n|translation|t)\.[a-z0-9_]+\.[a-z0-9_]+|\bMISSING_TRANSLATION_[A-Z0-9_]+\b/
      }
    ];
    for (const pat of anomalyRegexes) {
      const m = pat.regex.exec(visibleText);
      if (m && uiTextAnomalies.length < 6) {
        uiTextAnomalies.push(`${pat.label}: "${m[0].trim().slice(0, 60)}"`);
      }
    }

    return {
      title,
      metaDescription,
      headings,
      buttonLabels,
      linkItems,
      inputDescriptors,
      formsCount: document.querySelectorAll('form').length,
      buttonsCount: buttons.length,
      hasPasswordInput,
      hasSearchInput,
      hasCaptchaOrOtp,
      brokenImageUrls,
      tabsAndTogglesCount,
      uiTextAnomalies
    };
  });
}

export function discoverAuthUrls(params: {
  baseUrl: string;
  domSignals?: DomSignalSnapshot;
  discoveredLinks: string[];
  loginHint?: string;
  signupHint?: string;
}): {
  hasLoginFlow: boolean;
  loginUrl?: string;
  hasSignupFlow: boolean;
  signupUrl?: string;
  hasPasswordReset: boolean;
  hasCaptchaOrOtp: boolean;
} {
  const allCandidates: Array<{ url: string; text: string }> = [];

  if (params.domSignals) {
    for (const item of params.domSignals.linkItems) {
      const norm = normalizeCrawlUrl(item.href, params.baseUrl);
      if (norm && !allCandidates.some((c) => c.url === norm)) {
        allCandidates.push({ url: norm, text: item.text.toLowerCase() });
      }
    }
  }
  for (const l of params.discoveredLinks) {
    const norm = normalizeCrawlUrl(l, params.baseUrl);
    if (norm && !allCandidates.some((c) => c.url === norm)) {
      allCandidates.push({ url: norm, text: '' });
    }
  }

  let loginUrl: string | undefined;
  let signupUrl: string | undefined;
  let hasPasswordReset = false;

  if (params.loginHint?.trim()) {
    const norm = normalizeCrawlUrl(params.loginHint.trim(), params.baseUrl);
    if (norm) loginUrl = norm;
  }
  if (params.signupHint?.trim()) {
    const norm = normalizeCrawlUrl(params.signupHint.trim(), params.baseUrl);
    if (norm) signupUrl = norm;
  }

  for (const c of allCandidates) {
    const pathLower = new URL(c.url).pathname.toLowerCase();
    const searchLower = new URL(c.url).search.toLowerCase();
    const combined = `${pathLower}${searchLower} ${c.text}`;

    if (!signupUrl) {
      if (
        /\/(register|signup|sign-up|join|inscription|create-account|registrieren|onboarding)(\.html|\b|\/|$)/i.test(
          pathLower
        ) ||
        searchLower.includes('register') ||
        searchLower.includes('signup') ||
        /\b(sign up|register|create account|create free|start free|créer un compte|créer mon compte|créer un espace|essai gratuit|inscription|s'inscrire|registrieren|konto erstellen)\b/i.test(
          c.text
        )
      ) {
        signupUrl = c.url;
      }
    }

    if (!loginUrl) {
      if (
        /\/(login|signin|sign-in|auth|connexion|se-connecter|anmelden)(\.html|\b|\/|$)/i.test(pathLower) ||
        /\b(sign in|log in|login|connexion|se connecter|espace client|anmelden)\b/i.test(c.text)
      ) {
        loginUrl = c.url;
      }
    }

    if (/forgot|reset-password|mot de passe oublié|passwort vergessen/i.test(combined)) {
      hasPasswordReset = true;
    }
  }

  if (!loginUrl && params.domSignals?.hasPasswordInput) {
    loginUrl = normalizeCrawlUrl(params.baseUrl, params.baseUrl) || params.baseUrl;
  }

  return {
    hasLoginFlow: Boolean(loginUrl || params.domSignals?.hasPasswordInput),
    loginUrl,
    hasSignupFlow: Boolean(signupUrl),
    signupUrl,
    hasPasswordReset,
    hasCaptchaOrOtp: Boolean(params.domSignals?.hasCaptchaOrOtp)
  };
}

async function captureAuthStorageSnapshot(page: Page): Promise<Record<string, string>> {
  return page
    .evaluate(() => {
      const snap: Record<string, string> = {};
      const inspectStore = (store: Storage, prefix: string) => {
        for (let i = 0; i < store.length; i++) {
          const key = store.key(i) || '';
          const lower = key.toLowerCase();
          if (
            lower.includes('token') ||
            lower.includes('jwt') ||
            lower.includes('auth') ||
            lower.includes('session') ||
            lower.includes('user') ||
            lower.includes('tenant')
          ) {
            snap[`${prefix}:${key}`] = String(store.getItem(key) || '').slice(0, 120);
          }
        }
      };
      try {
        inspectStore(window.localStorage, 'local');
      } catch {}
      try {
        inspectStore(window.sessionStorage, 'session');
      } catch {}
      return snap;
    })
    .catch(() => ({}));
}

export async function executeSyntheticSignupFlow(params: {
  page: Page;
  ctx: AuditRuntimeContext;
  signupUrl?: string;
  saveScreenshot: (filename: string, buffer: Buffer) => Promise<{ id: string; byteSize: number }>;
}): Promise<{
  outcome: AuthStepOutcome;
  createdCredentials?: { email: string; password: string };
  isAuthenticatedAfterSignup: boolean;
  discoveredLoginUrl?: string;
}> {
  const { page, ctx, signupUrl, saveScreenshot } = params;

  if (ctx.environmentType === 'production' && ctx.safeNonDestructive) {
    return {
      isAuthenticatedAfterSignup: false,
      outcome: {
        attempted: false,
        status: 'skipped_safe_mode',
        targetUrl: signupUrl,
        details: {
          en: 'Synthetic sign-up was skipped because Production Safe Non-Destructive Mode is active. Authorize synthetic sign-up explicitly or switch target environment to Staging/Sandbox.',
          fr: 'Création de compte ignorée car le mode Production sans écriture est actif. Cochez l’autorisation explicite de création synthétique ou utilisez un environnement Staging/Sandbox.',
          de: 'Synthetische Registrierung wurde im zerstörungsfreien Produktionsmodus übersprungen. Autorisieren Sie diese explizit oder nutzen Sie Staging/Sandbox.'
        }
      }
    };
  }

  if (!signupUrl) {
    return {
      isAuthenticatedAfterSignup: false,
      outcome: {
        attempted: true,
        status: 'form_not_found',
        details: {
          en: 'No public sign-up / registration route or form was detected on this application.',
          fr: 'Aucune page ou formulaire public de création de compte / inscription n’a été détecté sur cet outil.',
          de: 'Auf dieser Anwendung wurde kein öffentliches Registrierungsformular gefunden.'
        }
      }
    };
  }

  await assertSafeTargetUrl(signupUrl);
  const shortTag = Date.now().toString(36).slice(-5);
  const synthEmail = `aua.audit.${shortTag}@synthetic-audit.invalid`;
  const synthPassword = `AuaAudit!${shortTag}#99`;
  const synthName = `AUA Audit Bot ${shortTag.toUpperCase()}`;
  const synthOrg = `AUA Espace QA ${shortTag.toUpperCase()}`;

  ctx.emitLive({
    agentKey: 'functional_testing',
    level: 'action',
    targetUrl: signupUrl,
    message: {
      en: `Account Creation Test: opening registration flow at ${signupUrl}...`,
      fr: `Test Création de Compte : ouverture du parcours d’inscription sur ${signupUrl}...`,
      de: `Kontoerstellungs-Test: Öffnen des Registrierungsablaufs unter ${signupUrl}...`
    }
  });

  const authApiErrors: string[] = [];
  let apiRegistrationSuccessful = false;
  let apiResponseToken: string | null = null;
  const onResponse = async (res: any) => {
    try {
      const url = res.url();
      const status = res.status();
      const method = res.request().method();
      if (status >= 400 && method === 'POST' && /auth|register|signup|onboarding|tenant|user|account/i.test(url)) {
        authApiErrors.push(`HTTP ${status} on ${url}`);
      }
      if ((status === 200 || status === 201) && method === 'POST' && /\/api\/(register|signup|auth\/register)/i.test(url)) {
        apiRegistrationSuccessful = true;
        const text = await res.text().catch(() => '');
        if (text) {
          try {
            const parsed = JSON.parse(text);
            if (parsed.token || parsed.accessToken || parsed.jwt) {
              apiResponseToken = parsed.token || parsed.accessToken || parsed.jwt;
            }
          } catch {}
        }
      }
    } catch {}
  };
  page.on('response', onResponse);

  try {
    await page.goto(signupUrl, { waitUntil: 'domcontentloaded', timeout: 18_000 });
    await page.waitForTimeout(350);

    // Snapshot storage & cookies BEFORE interacting so static page text never triggers false-positive auth
    const preStorage = await captureAuthStorageSnapshot(page);
    const preCookieMap = new Map<string, string>();
    for (const c of await page.context().cookies()) {
      if (/session|token|auth|sid|jwt|connect\.sid|user/i.test(c.name)) {
        preCookieMap.set(c.name, c.value);
      }
    }

    // If single /auth page defaults to sign-in, click toggle to switch to register mode
    const toggleCandidate = page
      .locator('button, a')
      .filter({
        hasText:
          /create an account|need a workspace|sign up|register|créer un compte|nouveau sur|s'inscrire|konto erstellen|neu hier/i
      })
      .first();

    // Non-blocking lookup: JS onboarding wizards often have no type="submit" button at all, and
    // textContent() on a missing locator would otherwise wait for Playwright's full 30s default timeout.
    const submitLocator = page.locator('button[type="submit"], input[type="submit"]');
    const submitTextBefore =
      (await submitLocator.count().catch(() => 0)) > 0
        ? (await submitLocator.first().textContent({ timeout: 1500 }).catch(() => '')) || ''
        : '';
    if (
      /sign in|log in|connexion|se connecter|anmelden/i.test(submitTextBefore) &&
      (await toggleCandidate.isVisible().catch(() => false))
    ) {
      await toggleCandidate.click().catch(() => {});
      await page.waitForTimeout(250);
    }

    const initialSignals = await extractDomSignals(page);
    let discoveredLoginUrl: string | undefined;
    for (const l of initialSignals.linkItems) {
      const norm = normalizeCrawlUrl(l.href, page.url());
      if (norm && /\/(login|signin|sign-in|connexion|se-connecter|anmelden)(\.html|\b|\/|$)/i.test(new URL(norm).pathname)) {
        discoveredLoginUrl = norm;
        break;
      }
    }

    if (initialSignals.hasCaptchaOrOtp) {
      const buf = await page.screenshot({ fullPage: false, type: 'png' });
      const art = await saveScreenshot('auth-signup-barrier.png', buf);
      ctx.liveCounters.screenshotsCaptured++;
      return {
        isAuthenticatedAfterSignup: false,
        discoveredLoginUrl,
        outcome: {
          attempted: true,
          status: 'blocked_by_barrier',
          targetUrl: signupUrl,
          finalUrl: page.url(),
          barrierDetected: 'CAPTCHA / Anti-Bot Challenge',
          screenshotArtifactId: art.id,
          details: {
            en: 'Sign-up page is protected by a CAPTCHA or interactive verification challenge; automated bot submission halted transparently.',
            fr: 'La page d’inscription est protégée par un CAPTCHA ou défi anti-robot ; l’inscription automatique s’est arrêtée proprement avec preuve.',
            de: 'Die Registrierungsseite ist durch ein CAPTCHA geschützt; die automatische Übermittlung wurde transparent gestoppt.'
          }
        }
      };
    }

    // Check insecure HTTP password form on non-localhost
    const parsedSignup = new URL(page.url());
    if (
      initialSignals.hasPasswordInput &&
      parsedSignup.protocol === 'http:' &&
      !['localhost', '127.0.0.1', '::1'].includes(parsedSignup.hostname)
    ) {
      ctx.candidates.push({
        canonicalCode: 'SEC_INSECURE_AUTH_FORM',
        module: 'security',
        agentKey: 'security',
        severity: 'high',
        verificationStatus: 'confirmed',
        confidenceScore: 0.99,
        affectedTarget: page.url(),
        evidence: { url: page.url() },
        reproductionSteps: [
          `Open registration page ${page.url()} over cleartext HTTP.`,
          `Observe <input type="password"> transmitted without TLS.`
        ]
      });
    }

    let wizardStepsCompleted = 0;
    let filledEmailOrUser = false;
    let filledPassword = false;
    let anyInteractionPerformed = false;

    // Multi-Step Onboarding Wizard Engine (supports 1-step forms up to 8-step onboarding assistants)
    for (let step = 1; step <= 8; step++) {
      const stepSignals = step === 1 ? initialSignals : await extractDomSignals(page);
      if (stepSignals.hasCaptchaOrOtp) break;

      // 1. Detect & select clickable onboarding cards / sector / universe / plan radio options on current step
      const selectedCardLabel = await page
        .evaluate(() => {
          const isVisible = (el: Element) => {
            const h = el as HTMLElement;
            const style = window.getComputedStyle(h);
            if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
            const r = h.getBoundingClientRect();
            return r.width > 8 && r.height > 8;
          };

          // Explicit radio inputs
          const radios = Array.from(document.querySelectorAll('input[type="radio"]')).filter(isVisible) as HTMLInputElement[];
          if (radios.length > 0 && !radios.some((r) => r.checked)) {
            radios[0].click();
            return radios[0].value || radios[0].name || 'radio-option';
          }

          // Custom onboarding option cards (sector, universe, business type, plan)
          const cardSelector = [
            '[role="radio"]',
            '[data-sector]',
            '[data-universe]',
            '[data-plan]',
            '[data-choice]',
            '[data-option]',
            '[data-business]',
            '.sector-card',
            '.universe-card',
            '.choice-card',
            '.option-card',
            '.onboarding-card',
            '[onclick*="select" i]',
            '[onclick*="choose" i]',
            '[onclick*="Sector"]',
            '[onclick*="Universe"]',
            '[onclick*="Type"]'
          ].join(', ');

          const explicitCards = Array.from(document.querySelectorAll(cardSelector)).filter(isVisible) as HTMLElement[];
          if (explicitCards.length > 0) {
            const alreadyActive = explicitCards.some(
              (c) =>
                c.classList.contains('selected') ||
                c.classList.contains('active') ||
                c.getAttribute('aria-checked') === 'true'
            );
            if (!alreadyActive) {
              explicitCards[0].click();
              return (explicitCards[0].innerText || '').trim().split('\n')[0]?.slice(0, 45) || 'option-card';
            }
            return null;
          }

          // Fallback for wizard steps with clickable cards and zero visible text inputs yet
          const visibleTextInputs = Array.from(
            document.querySelectorAll(
              'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"]), textarea'
            )
          ).filter(isVisible);

          if (visibleTextInputs.length === 0) {
            const genericCards = Array.from(
              document.querySelectorAll('[onclick], [role="button"], .card, button:not([type="submit"])')
            ).filter((el) => {
              if (!isVisible(el)) return false;
              const txt = ((el as HTMLElement).innerText || '').trim();
              if (!txt || txt.length > 160) return false;
              if (
                /suivant|continuer|next|continue|weiter|précédent|retour|back|zurück|connexion|se connecter|sign in|login/i.test(
                  txt
                )
              ) {
                return false;
              }
              return true;
            }) as HTMLElement[];

            if (genericCards.length >= 2) {
              genericCards[0].click();
              return (genericCards[0].innerText || '').trim().split('\n')[0]?.slice(0, 45) || 'wizard-choice';
            }
          }
          return null;
        })
        .catch(() => null);

      if (selectedCardLabel) {
        anyInteractionPerformed = true;
        ctx.liveCounters.interactionsTested++;
        ctx.emitLive({
          agentKey: 'functional_testing',
          level: 'action',
          targetUrl: page.url(),
          message: {
            en: `Registration Wizard (Step ${step}): selected onboarding profile "${selectedCardLabel}".`,
            fr: `Assistant d’inscription (Étape ${step}) : sélection de l’option métier « ${selectedCardLabel} ».`,
            de: `Registrierungs-Assistent (Schritt ${step}): Option „${selectedCardLabel}“ ausgewählt.`
          }
        });
        await page.waitForTimeout(220);
      }

      // 2. Select first valid option in any visible <select> dropdowns
      const selects = page.locator('select');
      const selCount = await selects.count();
      for (let s = 0; s < selCount; s++) {
        const sel = selects.nth(s);
        if (!(await sel.isVisible().catch(() => false))) continue;
        const selectedVal = await sel.inputValue().catch(() => '');
        if (!selectedVal) {
          const firstValidOpt = await sel
            .evaluate((el: HTMLSelectElement) => {
              const opt = Array.from(el.options).find((o) => o.value && !o.disabled);
              return opt ? opt.value : null;
            })
            .catch(() => null);
          if (firstValidOpt) {
            await sel.selectOption(firstValidOpt).catch(() => {});
            anyInteractionPerformed = true;
            ctx.liveCounters.interactionsTested++;
          }
        }
      }

      // 3. Fill all visible <input> and <textarea> fields on current step
      const visibleFields = page.locator(
        'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea'
      );
      const fieldCount = await visibleFields.count();
      let stepFieldsFilled = 0;

      for (let i = 0; i < fieldCount; i++) {
        const inp = visibleFields.nth(i);
        if (!(await inp.isVisible().catch(() => false))) continue;
        if (!(await inp.isEnabled().catch(() => true))) continue;

        const curVal = (await inp.inputValue().catch(() => '')).trim();
        const type = ((await inp.getAttribute('type')) || 'text').toLowerCase();
        const maxLen = Number((await inp.getAttribute('maxlength')) || '0');
        const isRequired = (await inp.getAttribute('required')) !== null;

        const labelText = await inp
          .evaluate((el) => {
            const id = el.getAttribute('id');
            const explicit = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent : '';
            const wrapped = el.closest('label')?.textContent || '';
            return `${explicit || ''} ${wrapped || ''}`.trim();
          })
          .catch(() => '');

        const meta = [
          (await inp.getAttribute('name')) || '',
          (await inp.getAttribute('id')) || '',
          (await inp.getAttribute('placeholder')) || '',
          (await inp.getAttribute('aria-label')) || '',
          labelText
        ]
          .join(' ')
          .toLowerCase();

        // Skip already-populated fields unless it's a default placeholder value we haven't touched
        if (curVal && type !== 'password' && !curVal.includes('example')) continue;

        if (type === 'password') {
          await inp.fill(synthPassword).catch(() => {});
          filledPassword = true;
          stepFieldsFilled++;
        } else if (type === 'email' || /email|e-mail|courriel|\bmail\b/.test(meta)) {
          await inp.fill(synthEmail).catch(() => {});
          filledEmailOrUser = true;
          stepFieldsFilled++;
        } else if (
          /\bpin\b|code.?pin|code.?secret|passcode|code.?caisse|code.?vendeur/.test(meta) ||
          (maxLen >= 4 && maxLen <= 6 && /code|pin|chiffre|digit/.test(meta))
        ) {
          await inp.fill(maxLen === 6 ? '258012' : '2580').catch(() => {});
          stepFieldsFilled++;
        } else if (type === 'tel' || /phone|tel|téléphone|telephone|mobile|whatsapp|gsm/.test(meta)) {
          await inp.fill('+33600000000').catch(() => {});
          stepFieldsFilled++;
        } else if (type === 'number') {
          const minAttr = Number((await inp.getAttribute('min')) || '1');
          await inp.fill(String(Math.max(minAttr || 1, 10))).catch(() => {});
          stepFieldsFilled++;
        } else if (type === 'url' || /website|site.?web|url/.test(meta)) {
          await inp.fill('https://synthetic-audit.invalid').catch(() => {});
          stepFieldsFilled++;
        } else if (
          /org|company|workspace|entreprise|etablissement|établissement|hotel|hôtel|restaurant|boutique|enseigne|commerce|cabinet|marque|shop|store|societe|société|firma|tenant/.test(
            meta
          )
        ) {
          await inp.fill(synthOrg).catch(() => {});
          stepFieldsFilled++;
        } else if (/city|ville|commune|stadt/.test(meta)) {
          await inp.fill('Paris').catch(() => {});
          stepFieldsFilled++;
        } else if (/address|adresse|rue|street/.test(meta)) {
          await inp.fill('10 Rue de Test QA').catch(() => {});
          stepFieldsFilled++;
        } else if (/zip|postal|code.?postal|\bcp\b|plz/.test(meta)) {
          await inp.fill('75001').catch(() => {});
          stepFieldsFilled++;
        } else if (/country|pays|land/.test(meta)) {
          await inp.fill('France').catch(() => {});
          stepFieldsFilled++;
        } else if (/slug|subdomain|sous.?domaine|identifiant.?unique|handle/.test(meta)) {
          await inp.fill(`auaqa${shortTag}`).catch(() => {});
          stepFieldsFilled++;
        } else if (/first.?name|prenom|prénom|vorname/.test(meta)) {
          await inp.fill('Jean').catch(() => {});
          stepFieldsFilled++;
        } else if (/last.?name|nom.?de.?famille|surname|nachname/.test(meta)) {
          await inp.fill('AuditQA').catch(() => {});
          stepFieldsFilled++;
        } else if (/name|nom|fullname|responsable|gerant|gérant|owner|contact|manager/.test(meta)) {
          await inp.fill(synthName).catch(() => {});
          stepFieldsFilled++;
        } else if (!filledEmailOrUser && /user|login|identifiant|pseudo|account/.test(meta)) {
          await inp.fill(synthEmail).catch(() => {});
          filledEmailOrUser = true;
          stepFieldsFilled++;
        } else if (isRequired && type === 'text') {
          await inp.fill(synthOrg).catch(() => {});
          stepFieldsFilled++;
        }
      }

      if (stepFieldsFilled > 0) {
        anyInteractionPerformed = true;
        ctx.liveCounters.interactionsTested += stepFieldsFilled;
        ctx.emitLive({
          agentKey: 'functional_testing',
          level: 'action',
          targetUrl: page.url(),
          message: {
            en: `Registration Wizard (Step ${step}): populated ${stepFieldsFilled} form field(s) safely.`,
            fr: `Assistant d’inscription (Étape ${step}) : remplissage automatique de ${stepFieldsFilled} champ(s) requis.`,
            de: `Registrierungs-Assistent (Schritt ${step}): ${stepFieldsFilled} Formularfeld(er) ausgefüllt.`
          }
        });
      }

      // 4. Check visible consent / terms checkboxes on current step
      const checkboxes = page.locator('input[type="checkbox"]');
      const cbCount = await checkboxes.count();
      for (let c = 0; c < cbCount; c++) {
        const cb = checkboxes.nth(c);
        if ((await cb.isVisible().catch(() => false)) && !(await cb.isChecked().catch(() => false))) {
          await cb.check().catch(() => {});
          anyInteractionPerformed = true;
          ctx.liveCounters.interactionsTested++;
        }
      }

      // 5. Locate Next-Step button vs. Final-Submit button
      const actionDecision = await page
        .evaluate(() => {
          const isVisible = (el: Element) => {
            const h = el as HTMLElement;
            const style = window.getComputedStyle(h);
            if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
            if ((h as HTMLButtonElement).disabled) return false;
            const r = h.getBoundingClientRect();
            return r.width > 8 && r.height > 8;
          };

          const candidates = Array.from(
            document.querySelectorAll('button, input[type="submit"], input[type="button"], [role="button"], a.btn')
          ).filter(isVisible) as HTMLElement[];

          const getLabel = (el: HTMLElement) =>
            (el.innerText || el.getAttribute('value') || el.getAttribute('aria-label') || '').trim();

          const ignoreRegex =
            /^\s*(précédent|precedent|retour|annuler|fermer|back|previous|cancel|close|zurück|abbrechen|se connecter|connexion|sign in|log in|login|anmelden)\b/i;
          const nextRegex =
            /\b(suivant|continuer|étape suivante|next|continue|weiter|nächster|passer|skip|ignorer|sauter|vérifier et confirmer|confirmer et continuer|valider et continuer|suivant\s*→)\b|→/i;
          const finalRegex =
            /\b(initialiser|créer|creer|terminer|finaliser|lancer|démarrer|ouvrir mon|s'inscrire|inscrire|enregistrer|create|register|sign up|finish|complete|submit|get started|konto erstellen|abschließen|registrieren)\b/i;

          // Tag best matching button with temporary data attribute for Playwright native click
          document.querySelectorAll('[data-aua-wizard-btn]').forEach((e) => e.removeAttribute('data-aua-wizard-btn'));

          // 1. First check wizard step-advance ("Suivant" / "Passer cette étape" / "Vérifier et Confirmer" / "Next")
          for (const btn of candidates) {
            const lbl = getLabel(btn);
            if (ignoreRegex.test(lbl)) continue;
            if (nextRegex.test(lbl)) {
              btn.setAttribute('data-aua-wizard-btn', 'next');
              return { kind: 'next' as const, label: lbl.slice(0, 50) };
            }
          }

          // 2. Check explicit final submit if its label matches final creation and NOT a step advance
          for (const btn of candidates) {
            const lbl = getLabel(btn);
            if (ignoreRegex.test(lbl) || nextRegex.test(lbl)) continue;
            if (finalRegex.test(lbl)) {
              btn.setAttribute('data-aua-wizard-btn', 'final');
              return { kind: 'final' as const, label: lbl.slice(0, 50) };
            }
          }

          // 3. Fallback to standard form submit button or button inside form
          for (const btn of candidates) {
            const lbl = getLabel(btn);
            if (ignoreRegex.test(lbl)) continue;
            const t = (btn.getAttribute('type') || '').toLowerCase();
            const kind = (t === 'submit' || btn.closest('form')) ? 'final' : 'next';
            btn.setAttribute('data-aua-wizard-btn', kind);
            return { kind: kind as 'next' | 'final', label: (lbl || 'Submit').slice(0, 50) };
          }

          return null;
        })
        .catch(() => null);

      if (!actionDecision && step === 1 && !anyInteractionPerformed) {
        return {
          isAuthenticatedAfterSignup: false,
          discoveredLoginUrl,
          outcome: {
            attempted: true,
            status: 'form_not_found',
            targetUrl: signupUrl,
            finalUrl: page.url(),
            details: {
              en: `Visited ${signupUrl}, but no interactive registration fields or onboarding steps were present.`,
              fr: `Page ${signupUrl} ouverte, mais aucun champ d’inscription ni assistant de création de compte n’a été trouvé.`,
              de: `Seite ${signupUrl} geladen, aber keine Registrierungsfelder oder Assistenten-Schritte gefunden.`
            }
          }
        };
      }

      if (actionDecision) {
        const targetBtn = page.locator('[data-aua-wizard-btn]').first();
        if (await targetBtn.isVisible().catch(() => false)) {
          ctx.emitLive({
            agentKey: 'functional_testing',
            level: 'action',
            targetUrl: page.url(),
            message: {
              en:
                actionDecision.kind === 'next'
                  ? `Registration Wizard (Step ${step}): clicking "${actionDecision.label}" to advance...`
                  : `Account Creation: submitting registration ("${actionDecision.label}") with ${synthEmail}...`,
              fr:
                actionDecision.kind === 'next'
                  ? `Assistant d’inscription (Étape ${step}) : clic sur « ${actionDecision.label} » vers l’étape suivante...`
                  : `Création de compte : validation finale (« ${actionDecision.label} ») avec ${synthEmail}...`,
              de:
                actionDecision.kind === 'next'
                  ? `Registrierungs-Assistent (Schritt ${step}): Klick auf „${actionDecision.label}“...`
                  : `Kontoerstellung: Absenden („${actionDecision.label}“) mit ${synthEmail}...`
            }
          });
          await targetBtn.click({ timeout: 5000 }).catch(() => {});
          wizardStepsCompleted++;
          ctx.liveCounters.interactionsTested++;
        }
      } else if (filledPassword) {
        await page.keyboard.press('Enter').catch(() => {});
        wizardStepsCompleted++;
      } else {
        break;
      }

      if (actionDecision?.kind === 'final') {
        // Wait for server registration processing & potential redirection
        await Promise.race([
          page.waitForURL((u) => !u.pathname.toLowerCase().includes('register'), { timeout: 6000 }).catch(() => {}),
          page.waitForTimeout(4000)
        ]);
        await page.waitForTimeout(400);
      } else {
        await page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => {});
        await page.waitForTimeout(300);
      }

      // Check if we already navigated away from /register or created a new session token/cookie
      const nowPath = new URL(page.url()).pathname.toLowerCase();
      const leftRegisterRoute =
        canonicalRouteKey(page.url()) !== canonicalRouteKey(signupUrl) &&
        !/\/(register|signup|sign-up|join|inscription|create-account|registrieren|onboarding)(\.html)?$/i.test(nowPath);

      const midStorage = await captureAuthStorageSnapshot(page);
      const midHasNewToken = Object.entries(midStorage).some(
        ([k, v]) => Boolean(v) && preStorage[k] !== v
      );
      const midCookies = await page.context().cookies();
      const midHasNewCookie = midCookies.some(
        (c) => /session|token|auth|sid|jwt|connect\.sid|user/i.test(c.name) && preCookieMap.get(c.name) !== c.value
      );

      if (filledPassword && (leftRegisterRoute || midHasNewToken || midHasNewCookie || apiRegistrationSuccessful)) {
        break;
      }

      if (!actionDecision || (actionDecision.kind === 'final' && filledPassword)) {
        break;
      }
    }

    const shotBuf = await page.screenshot({ fullPage: false, type: 'png' });
    const shotArt = await saveScreenshot('auth-signup-result.png', shotBuf);
    ctx.liveCounters.screenshotsCaptured++;
    ctx.liveCounters.checksExecuted++;

    const postStorage = await captureAuthStorageSnapshot(page);
    const hasNewStorageToken = Object.entries(postStorage).some(
      ([k, v]) => Boolean(v) && preStorage[k] !== v
    );

    const postCookies = await page.context().cookies();
    const hasNewSessionCookie = postCookies.some(
      (c) => /session|token|auth|sid|jwt|connect\.sid|user/i.test(c.name) && preCookieMap.get(c.name) !== c.value
    );

    const postEval = await page.evaluate(() => {
      const nowUrl = window.location.href;
      const nowPathname = window.location.pathname;
      const alertText = Array.from(
        document.querySelectorAll('[role="alert"], .error, .alert-danger, .toast-error, [data-error]')
      )
        .filter((e) => {
          const h = e as HTMLElement;
          const s = window.getComputedStyle(h);
          return s.display !== 'none' && s.visibility !== 'hidden' && h.offsetParent !== null;
        })
        .map((e) => (e.textContent || '').trim())
        .filter(Boolean)
        .join(' | ');

      const bodyLower = (document.body?.innerText || '').toLowerCase();
      const hasOtpPrompt =
        /verification code|verify your email|confirmez votre e-mail|vérifiez votre boîte|code à 6 chiffres|code de vérification|bestätigungscode/i.test(
          bodyLower
        );
      const hasStrictLogoutControl = Array.from(document.querySelectorAll('a, button, [role="button"]')).some((el) =>
        /\b(sign out|log out|logout|déconnexion|se déconnecter|abmelden)\b/i.test((el.textContent || '').trim())
      );

      return {
        nowUrl,
        nowPathname,
        alertText,
        hasOtpPrompt,
        hasStrictLogoutControl
      };
    });

    const movedAwayFromRegister =
      canonicalRouteKey(postEval.nowUrl) !== canonicalRouteKey(signupUrl) &&
      !/\/(register|signup|sign-up|join|inscription|create-account|registrieren|onboarding)(\.html)?$/i.test(
        postEval.nowPathname
      );

    const redirectedToLogin =
      movedAwayFromRegister &&
      /\/(login|signin|sign-in|connexion|se-connecter|anmelden)(\.html)?$/i.test(postEval.nowPathname);

    if (postEval.hasOtpPrompt) {
      ctx.emitLive({
        agentKey: 'functional_testing',
        level: 'info',
        targetUrl: postEval.nowUrl,
        message: {
          en: `Account Creation: synthetic sign-up submitted (${synthEmail}); email/OTP verification barrier detected transparently.`,
          fr: `Création de compte : inscription soumise (${synthEmail}) ; barrière de validation par code OTP / e-mail détectée proprement.`,
          de: `Kontoerstellung: Registrierung abgesendet (${synthEmail}); E-Mail-/OTP-Bestätigungsschranke transparent erkannt.`
        }
      });
      return {
        isAuthenticatedAfterSignup: false,
        discoveredLoginUrl,
        createdCredentials: { email: synthEmail, password: synthPassword },
        outcome: {
          attempted: true,
          status: 'blocked_by_barrier',
          targetUrl: signupUrl,
          finalUrl: postEval.nowUrl,
          syntheticIdentityUsed: synthEmail,
          wizardStepsCompleted,
          barrierDetected: 'Email OTP / Verification Gate',
          screenshotArtifactId: shotArt.id,
          details: {
            en: `Synthetic registration submitted across ${Math.max(1, wizardStepsCompleted)} step(s) (${synthEmail}), and the application requested email verification / OTP before unlocking the workspace.`,
            fr: `Inscription soumise sur ${Math.max(1, wizardStepsCompleted)} étape(s) (${synthEmail}) : l’outil demande une validation par code/e-mail (OTP) avant d’ouvrir l’espace connecté.`,
            de: `Registrierung über ${Math.max(1, wizardStepsCompleted)} Schritt(e) abgesendet (${synthEmail}); die Anwendung erfordert eine E-Mail-/OTP-Bestätigung.`
          }
        }
      };
    }

    const isLoggedNow =
      authApiErrors.length === 0 &&
      !postEval.alertText &&
      !redirectedToLogin &&
      !postEval.nowPathname.includes('login') &&
      (hasNewStorageToken ||
        hasNewSessionCookie ||
        (movedAwayFromRegister && postEval.hasStrictLogoutControl));

    const signupSucceeded =
      authApiErrors.length === 0 && !postEval.alertText && (isLoggedNow || redirectedToLogin || apiRegistrationSuccessful);

    if (signupSucceeded) {
      ctx.emitLive({
        agentKey: 'functional_testing',
        level: 'success',
        targetUrl: postEval.nowUrl,
        screenshotArtifactId: shotArt.id,
        message: {
          en: `Account Creation SUCCEEDED (${synthEmail} across ${Math.max(1, wizardStepsCompleted)} step(s)) -> ${postEval.nowUrl}.`,
          fr: `Création de compte RÉUSSIE (${synthEmail} en ${Math.max(1, wizardStepsCompleted)} étape(s)) → accès ouvert vers ${postEval.nowUrl}.`,
          de: `Kontoerstellung ERFOLGREICH (${synthEmail} in ${Math.max(1, wizardStepsCompleted)} Schritt(en)) -> ${postEval.nowUrl}.`
        }
      });
      return {
        isAuthenticatedAfterSignup: isLoggedNow,
        discoveredLoginUrl:
          discoveredLoginUrl ||
          (postEval.nowPathname.includes('login') ? postEval.nowUrl : undefined) ||
          normalizeCrawlUrl('/login.html', signupUrl) ||
          undefined,
        createdCredentials: { email: synthEmail, password: synthPassword },
        outcome: {
          attempted: true,
          status: 'succeeded',
          targetUrl: signupUrl,
          finalUrl: postEval.nowUrl,
          syntheticIdentityUsed: synthEmail,
          wizardStepsCompleted,
          screenshotArtifactId: shotArt.id,
          details: {
            en: isLoggedNow
              ? `Successfully created synthetic account (${synthEmail}) across ${Math.max(1, wizardStepsCompleted)} step(s) and unlocked authenticated workspace at ${postEval.nowUrl}.`
              : `Successfully registered synthetic account (${synthEmail}) across ${Math.max(1, wizardStepsCompleted)} step(s); redirected to sign-in page ${postEval.nowUrl}.`,
            fr: isLoggedNow
              ? `Compte synthétique créé avec succès (${synthEmail}) en ${Math.max(1, wizardStepsCompleted)} étape(s) et session connectée ouverte sur ${postEval.nowUrl}.`
              : `Compte synthétique créé avec succès (${synthEmail}) en ${Math.max(1, wizardStepsCompleted)} étape(s) ; redirection vers la page de connexion ${postEval.nowUrl}.`,
            de: isLoggedNow
              ? `Synthetisches Testkonto (${synthEmail}) in ${Math.max(1, wizardStepsCompleted)} Schritt(en) erstellt und Sitzung unter ${postEval.nowUrl} geöffnet.`
              : `Synthetisches Testkonto (${synthEmail}) in ${Math.max(1, wizardStepsCompleted)} Schritt(en) registriert; Weiterleitung zum Login ${postEval.nowUrl}.`
          }
        }
      };
    }

    const reason =
      authApiErrors[0] ||
      postEval.alertText ||
      `Wizard/form remained on ${postEval.nowPathname} after ${wizardStepsCompleted} step(s) without creating an authenticated session or token.`;

    ctx.candidates.push({
      canonicalCode: 'FUNC_AUTH_SIGNUP_FAILED',
      module: 'functionality',
      agentKey: 'functional_testing',
      severity: 'high',
      verificationStatus: 'confirmed',
      confidenceScore: 0.94,
      affectedTarget: signupUrl,
      contextNote: reason.slice(0, 110),
      evidence: {
        url: signupUrl,
        rawLog: reason,
        screenshotArtifactId: shotArt.id
      },
      reproductionSteps: [
        `Navigate to registration page ${signupUrl}.`,
        `Execute ${Math.max(1, wizardStepsCompleted)} registration step(s) with synthetic account (${synthEmail}).`,
        `Observed failure: ${reason}`
      ]
    });
    ctx.liveCounters.findingsDetected = ctx.candidates.length;
    ctx.emitLive({
      agentKey: 'functional_testing',
      level: 'warning',
      targetUrl: postEval.nowUrl,
      message: {
        en: `Account Creation issue detected after ${wizardStepsCompleted} step(s): ${reason.slice(0, 90)}`,
        fr: `Blocage Création de Compte après ${wizardStepsCompleted} étape(s) : ${reason.slice(0, 90)}`,
        de: `Problem bei Kontoerstellung nach ${wizardStepsCompleted} Schritt(en): ${reason.slice(0, 90)}`
      }
    });

    return {
      isAuthenticatedAfterSignup: false,
      discoveredLoginUrl,
      outcome: {
        attempted: true,
        status: 'failed',
        targetUrl: signupUrl,
        finalUrl: postEval.nowUrl,
        syntheticIdentityUsed: synthEmail,
        wizardStepsCompleted,
        screenshotArtifactId: shotArt.id,
        details: {
          en: `Synthetic account creation did not complete on ${signupUrl} (${wizardStepsCompleted} step(s) executed): ${reason}`,
          fr: `La création de compte n’a pas abouti sur ${signupUrl} (${wizardStepsCompleted} étape(s) parcourue(s)) : ${reason}`,
          de: `Synthetische Kontoerstellung auf ${signupUrl} nicht abgeschlossen (${wizardStepsCompleted} Schritt(e)): ${reason}`
        }
      }
    };
  } finally {
    page.off('response', onResponse);
  }
}

export async function executeLoginFlow(params: {
  page: Page;
  ctx: AuditRuntimeContext;
  loginUrl?: string;
  username: string;
  password: string;
  saveScreenshot: (filename: string, buffer: Buffer) => Promise<{ id: string; byteSize: number }>;
}): Promise<{ outcome: AuthStepOutcome; isAuthenticated: boolean }> {
  const { page, ctx, loginUrl, username, password, saveScreenshot } = params;

  const targetLoginUrl = loginUrl || ctx.targetUrl;
  if (!targetLoginUrl) {
    return {
      isAuthenticated: false,
      outcome: {
        attempted: true,
        status: 'form_not_found',
        details: {
          en: 'No login route or password form was found on this target.',
          fr: 'Aucune page de connexion ou champ mot de passe n’a été détecté sur cette cible.',
          de: 'Keine Login-Seite oder Passworteingabe auf diesem Ziel gefunden.'
        }
      }
    };
  }

  await assertSafeTargetUrl(targetLoginUrl);
  ctx.emitLive({
    agentKey: 'functional_testing',
    level: 'action',
    targetUrl: targetLoginUrl,
    message: {
      en: `Sign-In Test: authenticating as "${username}" on ${targetLoginUrl}...`,
      fr: `Test Connexion : authentification avec le compte « ${username} » sur ${targetLoginUrl}...`,
      de: `Anmelde-Test: Authentifizierung als „${username}“ auf ${targetLoginUrl}...`
    }
  });

  const authApiErrors: string[] = [];
  let apiLoginSuccessful = false;
  const onResponse = (res: any) => {
    try {
      const url = res.url();
      const status = res.status();
      const method = res.request().method();
      if (status >= 400 && method === 'POST' && /auth|login|signin|session|token/i.test(url)) {
        authApiErrors.push(`HTTP ${status} on ${url}`);
      }
      if ((status === 200 || status === 201) && method === 'POST' && /auth|login|signin|session|token/i.test(url)) {
        apiLoginSuccessful = true;
      }
    } catch {}
  };
  page.on('response', onResponse);

  try {
    await page.goto(targetLoginUrl, { waitUntil: 'domcontentloaded', timeout: 18_000 });
    await page.waitForTimeout(400);

    const preStorage = await captureAuthStorageSnapshot(page);
    const preCookieMap = new Map<string, string>();
    for (const c of await page.context().cookies()) {
      if (/session|token|auth|sid|jwt|connect\.sid|user/i.test(c.name)) {
        preCookieMap.set(c.name, c.value);
      }
    }

    const signals = await extractDomSignals(page);
    if (signals.hasCaptchaOrOtp) {
      const buf = await page.screenshot({ fullPage: false, type: 'png' });
      const art = await saveScreenshot('auth-login-barrier.png', buf);
      ctx.liveCounters.screenshotsCaptured++;
      return {
        isAuthenticated: false,
        outcome: {
          attempted: true,
          status: 'blocked_by_barrier',
          targetUrl: targetLoginUrl,
          finalUrl: page.url(),
          barrierDetected: 'CAPTCHA / MFA Challenge',
          screenshotArtifactId: art.id,
          details: {
            en: 'Login page requires an interactive CAPTCHA or MFA code; automated sign-in stopped transparently.',
            fr: 'La page de connexion requiert un CAPTCHA ou code MFA interactif ; connexion automatique arrêtée proprement.',
            de: 'Die Anmeldeseite erfordert ein CAPTCHA oder einen MFA-Code; automatischer Login transparent gestoppt.'
          }
        }
      };
    }

    let pwdInput = page.locator('input[type="password"]').first();
    if (!(await pwdInput.isVisible().catch(() => false))) {
      // Trigger interactive login modal if password field is hidden behind a button
      const modalTrigger = page
        .locator(
          'button:has-text("Connexion"), button:has-text("Se connecter"), a:has-text("Connexion"), a:has-text("Se connecter"), button:has-text("Sign in"), button:has-text("Log in"), [onclick*="login" i], [onclick*="auth" i], [data-modal*="login" i], #loginBtn, #btn-login, .login-btn'
        )
        .first();
      if (await modalTrigger.isVisible().catch(() => false)) {
        await modalTrigger.click().catch(() => {});
        await page.waitForTimeout(600);
        pwdInput = page.locator('input[type="password"]').first();
      }
    }

    if (!(await pwdInput.isVisible().catch(() => false))) {
      return {
        isAuthenticated: false,
        outcome: {
          attempted: true,
          status: 'form_not_found',
          targetUrl: targetLoginUrl,
          finalUrl: page.url(),
          details: {
            en: `Visited ${targetLoginUrl}, but no visible password field was found.`,
            fr: `Page ${targetLoginUrl} visitée, mais aucun champ mot de passe visible n’a été trouvé.`,
            de: `Seite ${targetLoginUrl} besucht, aber kein sichtbares Passwortfeld gefunden.`
          }
        }
      };
    }

    const userField = page
      .locator(
        'input[type="email"]:visible, input[name*="email" i]:visible, input[name*="user" i]:visible, input[name*="login" i]:visible, input[type="text"]:visible'
      )
      .first();
    if (await userField.isVisible().catch(() => false)) {
      await userField.fill(username).catch(() => {});
      ctx.liveCounters.interactionsTested++;
    }
    await pwdInput.fill(password).catch(() => {});
    ctx.liveCounters.interactionsTested++;

    const beforeUrl = page.url();
    const submitBtn = page
      .locator(
        'button[type="submit"]:visible, input[type="submit"]:visible, #submitBtn:visible, button:has-text("Se connecter"):visible, button:has-text("Connexion"):visible, button:has-text("Sign In"):visible, button:has-text("Log In"):visible'
      )
      .first();
    if (await submitBtn.isVisible().catch(() => false)) {
      await submitBtn.click().catch(() => {});
      ctx.liveCounters.interactionsTested++;
    } else {
      await pwdInput.press('Enter').catch(() => {});
      ctx.liveCounters.interactionsTested++;
    }

    await Promise.race([
      page.waitForURL((u) => !u.pathname.toLowerCase().includes('login'), { timeout: 6000 }).catch(() => {}),
      page.waitForTimeout(3500)
    ]);
    await page.waitForLoadState('networkidle', { timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(300);

    const shotBuf = await page.screenshot({ fullPage: false, type: 'png' });
    const shotArt = await saveScreenshot('auth-login-result.png', shotBuf);
    ctx.liveCounters.screenshotsCaptured++;
    ctx.liveCounters.checksExecuted++;

    const postStorage = await captureAuthStorageSnapshot(page);
    const hasNewStorageToken = Object.entries(postStorage).some(
      ([k, v]) => Boolean(v) && preStorage[k] !== v
    );
    const cookies = await page.context().cookies();
    const hasNewSessionCookie = cookies.some(
      (c) => /session|token|auth|sid|jwt|connect\.sid|user/i.test(c.name) && preCookieMap.get(c.name) !== c.value
    );

    const postEval = await page.evaluate((prevUrl) => {
      const nowUrl = window.location.href;
      const alertText = Array.from(
        document.querySelectorAll('[role="alert"], .error, .alert-danger, .toast-error, [data-error]')
      )
        .filter((e) => {
          const h = e as HTMLElement;
          const s = window.getComputedStyle(h);
          return s.display !== 'none' && s.visibility !== 'hidden' && h.offsetParent !== null;
        })
        .map((e) => (e.textContent || '').trim())
        .filter(Boolean)
        .join(' | ');
      const stillHasVisiblePassword = Array.from(document.querySelectorAll('input[type="password"]')).some(
        (el) => (el as HTMLElement).offsetParent !== null
      );
      const hasStrictLogout = Array.from(document.querySelectorAll('a, button, [role="button"]')).some((el) =>
        /\b(sign out|log out|logout|déconnexion|se déconnecter|abmelden)\b/i.test((el.textContent || '').trim())
      );

      return {
        nowUrl,
        alertText,
        movedUrl: nowUrl !== prevUrl,
        stillHasVisiblePassword,
        hasStrictLogout
      };
    }, beforeUrl);

    const succeeded =
      authApiErrors.length === 0 &&
      !postEval.alertText &&
      (hasNewStorageToken ||
        hasNewSessionCookie ||
        apiLoginSuccessful ||
        (postEval.movedUrl && !postEval.stillHasVisiblePassword) ||
        (!postEval.stillHasVisiblePassword && postEval.hasStrictLogout));

    if (succeeded) {
      ctx.emitLive({
        agentKey: 'functional_testing',
        level: 'success',
        targetUrl: postEval.nowUrl,
        screenshotArtifactId: shotArt.id,
        message: {
          en: `Sign-In SUCCEEDED as "${username}" -> entered authenticated workspace ${postEval.nowUrl}.`,
          fr: `Connexion RÉUSSIE avec « ${username} » → ouverture des dossiers internes sur ${postEval.nowUrl}.`,
          de: `Anmeldung ERFOLGREICH als „${username}“ -> geschützter Bereich ${postEval.nowUrl} geöffnet.`
        }
      });
      return {
        isAuthenticated: true,
        outcome: {
          attempted: true,
          status: 'succeeded',
          targetUrl: targetLoginUrl,
          finalUrl: postEval.nowUrl,
          syntheticIdentityUsed: username,
          screenshotArtifactId: shotArt.id,
          details: {
            en: `Successfully signed in as "${username}" and unlocked authenticated route ${postEval.nowUrl}.`,
            fr: `Connexion réussie avec le compte « ${username} » et accès déverrouillé vers ${postEval.nowUrl}.`,
            de: `Erfolgreich als „${username}“ angemeldet und geschützten Bereich ${postEval.nowUrl} geöffnet.`
          }
        }
      };
    }

    const errReason = authApiErrors[0] || postEval.alertText || 'Remained on login form without active session.';
    ctx.candidates.push({
      canonicalCode: 'FUNC_AUTH_LOGIN_FAILED',
      module: 'functionality',
      agentKey: 'functional_testing',
      severity: 'high',
      verificationStatus: 'confirmed',
      confidenceScore: 0.95,
      affectedTarget: targetLoginUrl,
      contextNote: errReason.slice(0, 100),
      evidence: {
        url: targetLoginUrl,
        rawLog: errReason,
        screenshotArtifactId: shotArt.id
      },
      reproductionSteps: [
        `Navigate to login page ${targetLoginUrl}.`,
        `Submit configured test account (${username}).`,
        `Observe authentication error: ${errReason}`
      ]
    });
    ctx.liveCounters.findingsDetected = ctx.candidates.length;
    ctx.emitLive({
      agentKey: 'functional_testing',
      level: 'warning',
      targetUrl: postEval.nowUrl,
      message: {
        en: `Sign-In failed on ${loginUrl}: ${errReason.slice(0, 90)}`,
        fr: `Échec de connexion sur ${loginUrl} : ${errReason.slice(0, 90)}`,
        de: `Anmeldung fehlgeschlagen auf ${loginUrl}: ${errReason.slice(0, 90)}`
      }
    });

    return {
      isAuthenticated: false,
      outcome: {
        attempted: true,
        status: 'failed',
        targetUrl: loginUrl,
        finalUrl: postEval.nowUrl,
        syntheticIdentityUsed: username,
        screenshotArtifactId: shotArt.id,
        details: {
          en: `Sign-in failed on ${loginUrl}: ${errReason}`,
          fr: `Échec de la connexion sur ${loginUrl} : ${errReason}`,
          de: `Anmeldung fehlgeschlagen auf ${loginUrl}: ${errReason}`
        }
      }
    };
  } finally {
    page.off('response', onResponse);
  }
}

export function buildApplicationIntelligenceProfile(params: {
  ctx: AuditRuntimeContext;
  landingSignals?: DomSignalSnapshot;
  detectedAuthFlows: ApplicationIntelligenceProfile['detectedAuthFlows'];
  signupExecution: AuthStepOutcome;
  loginExecution: AuthStepOutcome;
  crawledPages: CrawledPageRecord[];
  internalLinksChecked: number;
}): ApplicationIntelligenceProfile {
  const {
    ctx,
    landingSignals,
    detectedAuthFlows,
    signupExecution,
    loginExecution,
    crawledPages,
    internalLinksChecked
  } = params;

  const corpusParts = [
    ctx.projectName,
    ctx.targetUrl || '',
    landingSignals?.title || '',
    landingSignals?.metaDescription || '',
    ...(landingSignals?.headings || []),
    ...(landingSignals?.buttonLabels || []),
    ...(landingSignals?.linkItems.map((l) => `${l.text} ${l.href}`) || []),
    ...ctx.discovery.sourceFiles.slice(0, 20).map((f) => f.relativePath)
  ];
  const corpus = corpusParts.join(' ').toLowerCase();

  let categoryKey: ApplicationIntelligenceProfile['categoryKey'] = 'corporate_marketing';
  if (!ctx.targetUrl && ctx.discovery.sourceFiles.length > 0) {
    categoryKey = 'source_code_repository';
  } else if (
    /\b(hotel|folio|chambre|booking|réservation|reservierung|restaurant|table|kds|pos|caisse|menu)\b/.test(
      corpus
    )
  ) {
    categoryKey = 'booking_hospitality_pos';
  } else if (
    /\b(add to cart|shopping cart|panier|ajouter au panier|warenkorb|checkout|boutique|shop|catalog|catalogue)\b/.test(
      corpus
    )
  ) {
    categoryKey = 'ecommerce_store';
  } else if (
    /\b(invoice|facture|rechnung|wallet|ledger|iban|payment gateway|paiement|compta|treasury)\b/.test(
      corpus
    )
  ) {
    categoryKey = 'fintech_billing';
  } else if (
    ctx.connectionType === 'openapi' ||
    /\b(openapi|swagger|graphql|sdk|webhook|api reference|developer portal)\b/.test(corpus)
  ) {
    categoryKey = 'developer_api_portal';
  } else if (
    detectedAuthFlows.hasLoginFlow ||
    detectedAuthFlows.hasSignupFlow ||
    /\b(dashboard|tableau de bord|workspace|espace|projects|projets|audit|admin|settings|parametres|paramètres)\b/.test(
      corpus
    )
  ) {
    categoryKey = 'saas_workspace';
  } else if (/\b(blog|article|actualités|news|magazine|podcast|author)\b/.test(corpus)) {
    categoryKey = 'content_media';
  }

  const capsEn: string[] = [];
  const capsFr: string[] = [];
  const capsDe: string[] = [];

  if (detectedAuthFlows.hasLoginFlow) {
    capsEn.push('User Sign-In / Member Area');
    capsFr.push('Connexion utilisateur / Espace membre');
    capsDe.push('Benutzer-Login / Mitgliederbereich');
  }
  if (detectedAuthFlows.hasSignupFlow) {
    capsEn.push('Account Registration / Onboarding');
    capsFr.push('Création de compte / Inscription');
    capsDe.push('Konto-Registrierung / Onboarding');
  }
  if (landingSignals?.hasSearchInput) {
    capsEn.push('Search & Filtering');
    capsFr.push('Recherche & Filtrage');
    capsDe.push('Suche & Filterung');
  }
  const totalForms = crawledPages.reduce((acc, p) => acc + p.formsCount, 0) || ctx.discovery.discoveredFormsCount;
  if (totalForms > 0) {
    capsEn.push(`Interactive Forms (${totalForms} detected)`);
    capsFr.push(`Formulaires interactifs (${totalForms} détecté(s))`);
    capsDe.push(`Interaktive Formulare (${totalForms} erkannt)`);
  }
  if (/\b(pricing|tarifs|preise|plan|subscription|abonnement)\b/.test(corpus)) {
    capsEn.push('Plans, Pricing & Subscriptions');
    capsFr.push('Offres, Tarifs & Abonnements');
    capsDe.push('Tarife, Pläne & Abonnements');
  }
  if (/\b(dashboard|tableau de bord|analytics|statistiques|kpi|report|rapport)\b/.test(corpus)) {
    capsEn.push('Dashboards, Analytics & Reporting');
    capsFr.push('Tableaux de bord, Statistiques & Rapports');
    capsDe.push('Dashboards, Analysen & Berichte');
  }
  if (/\b(api|webhook|json|export|pdf|csv)\b/.test(corpus)) {
    capsEn.push('Data Export / API Integration');
    capsFr.push('Exports de données / Intégrations API');
    capsDe.push('Datenexport / API-Integration');
  }
  if (ctx.discovery.sourceFiles.length > 0) {
    capsEn.push(`Source Codebase (${ctx.discovery.sourceFiles.length} files inspected)`);
    capsFr.push(`Code source (${ctx.discovery.sourceFiles.length} fichiers analysés)`);
    capsDe.push(`Quellcode (${ctx.discovery.sourceFiles.length} Dateien geprüft)`);
  }
  if (capsFr.length === 0) {
    capsEn.push('Public Web Content & Navigation');
    capsFr.push('Consultation web publique & navigation');
    capsDe.push('Öffentliche Webinhalte & Navigation');
  }

  const totalButtons = crawledPages.reduce((acc, p) => acc + p.buttonsCount, 0) || (landingSignals?.buttonsCount ?? 0);
  const authPagesCount = crawledPages.filter((p) => p.authenticated).length;
  const stackStr = ctx.discovery.detectedStack.length > 0 ? ctx.discovery.detectedStack.join(', ') : 'Web standard';
  const obsTitle = landingSignals?.title ? `"${landingSignals.title}"` : `"${ctx.projectName}"`;

  const purposeSummary: Record<SupportedLocale, string> = {
    en: `${obsTitle} is identified as a ${CATEGORY_LABELS[categoryKey].en} built with ${stackStr}. Across ${Math.max(1, crawledPages.length)} explored page(s)${authPagesCount > 0 ? ` (including ${authPagesCount} authenticated inner page(s))` : ''}, the auditor mapped ${totalForms} form(s), ${totalButtons} interactive action control(s), and key capabilities including ${capsEn.slice(0, 4).join(', ')}.`,
    fr: `${obsTitle} est compris par le système comme un(e) ${CATEGORY_LABELS[categoryKey].fr} reposant sur ${stackStr}. Sur ${Math.max(1, crawledPages.length)} page(s) réellement parcourue(s)${authPagesCount > 0 ? ` (dont ${authPagesCount} page(s) interne(s) en mode connecté)` : ''}, l’audit a cartographié ${totalForms} formulaire(s), ${totalButtons} bouton(s) d’action et les fonctions clés : ${capsFr.slice(0, 4).join(', ')}.`,
    de: `${obsTitle} wurde als ${CATEGORY_LABELS[categoryKey].de} auf Basis von ${stackStr} klassifiziert. Über ${Math.max(1, crawledPages.length)} geprüfte Seite(n)${authPagesCount > 0 ? ` (davon ${authPagesCount} angemeldete Innenseite(n))` : ''} wurden ${totalForms} Formular(e), ${totalButtons} Bedienelemente sowie folgende Kernfunktionen erkannt: ${capsDe.slice(0, 4).join(', ')}.`
  };

  const secFindings = ctx.candidates.filter((c) => c.module === 'security' || c.module === 'api_data');
  const hasCritSec = secFindings.some((c) => c.severity === 'critical');
  const hasHighSec = secFindings.some((c) => c.severity === 'high');
  const securityPostureGrade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F' = hasCritSec
    ? 'F'
    : hasHighSec
      ? 'D'
      : secFindings.length >= 4
        ? 'C'
        : secFindings.length >= 2
          ? 'B'
          : secFindings.length === 1
            ? 'A'
            : 'A+';

  return {
    categoryKey,
    categoryLabel: CATEGORY_LABELS[categoryKey],
    purposeSummary,
    detectedCapabilities: {
      en: capsEn,
      fr: capsFr,
      de: capsDe
    },
    detectedAuthFlows,
    signupExecution,
    loginExecution,
    crawledPages,
    interactiveStats: {
      totalPagesVisited: crawledPages.length,
      authenticatedPagesVisited: authPagesCount,
      formsDiscovered: totalForms,
      buttonsDiscovered: totalButtons,
      internalLinksChecked,
      apiEndpointsObserved: ctx.discovery.observedApiCalls.length,
      uiInteractionsTested: ctx.liveCounters.interactionsTested,
      brokenImagesFound: crawledPages.reduce((acc, p) => acc + (p.brokenImagesCount || 0), 0),
      uiTextAnomaliesFound: crawledPages.reduce((acc, p) => acc + (p.uiTextAnomaliesCount || 0), 0),
      deadButtonsFound: crawledPages.reduce((acc, p) => acc + (p.deadButtonsCount || 0), 0),
      authApisVerified: ctx.discovery.observedApiCalls.filter((o) => o.authenticatedContext).length,
      jsBundlesInspected: ctx.discovery.jsBundlesInspected || 0,
      sensitivePathsProbed: ctx.discovery.sensitivePathsProbed || 0,
      securityPostureGrade
    }
  };
}

export function computePillarScores(ctx: AuditRuntimeContext): PillarScores {
  const weights: Record<string, number> = {
    critical: 28,
    high: 16,
    medium: 8,
    low: 4,
    info: 0
  };

  const calc = (mods: string[]): number => {
    let deduction = 0;
    const seen = new Set<string>();
    for (const c of ctx.candidates) {
      if (!mods.includes(c.module)) continue;
      const key = `${c.canonicalCode}:${c.affectedTarget || ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const mult = c.verificationStatus === 'confirmed' ? 1.0 : 0.6;
      deduction += (weights[c.severity] || 0) * mult;
    }
    return Math.max(0, Math.min(100, Math.round(100 - deduction)));
  };

  return {
    functionalityJourneys: calc(['functionality', 'mobile', 'ux_design']),
    securityProtection: calc(['security', 'api_data']),
    performanceQuality: calc(['performance', 'accessibility_seo', 'code_architecture', 'reliability_infra'])
  };
}

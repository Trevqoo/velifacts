import {
  AccessMethod,
  AuditMode,
  AuditModuleId,
  AuditPillarId,
  EnvironmentType,
  PlanEntitlements,
  PlanTier,
  ProjectConnectionType,
  SupportedLocale
} from './types';

export interface AuditPillarDescriptor {
  id: AuditPillarId;
  scoreKey: 'functionalityJourneys' | 'securityProtection' | 'performanceQuality';
  modules: AuditModuleId[];
  title: Record<SupportedLocale, string>;
  subtitle: Record<SupportedLocale, string>;
  checksSummary: Record<SupportedLocale, string>;
}

export const AUDIT_PILLARS: AuditPillarDescriptor[] = [
  {
    id: 'functionality_journeys',
    scoreKey: 'functionalityJourneys',
    modules: ['functionality', 'mobile', 'ux_design'],
    title: {
      en: '1. Functionality, Journeys & Accounts',
      fr: '1. Fonctionnement, Parcours & Comptes',
      de: '1. Funktion, Nutzerreisen & Konten'
    },
    subtitle: {
      en: 'Does the tool actually work across pages, forms, sign-up, login, and mobile?',
      fr: 'L’outil fonctionne-t-il vraiment (navigation, boutons, création de compte, connexion, mobile) ?',
      de: 'Funktioniert das Tool zuverlässig über Seiten, Formulare, Registrierung, Login und Mobilgeräte?'
    },
    checksSummary: {
      en: 'Multi-page crawling, broken links, JS crashes, synthetic sign-up, test login, unlocked dashboard pages & 390px smartphone ergonomics.',
      fr: 'Exploration multi-pages, liens cassés, crashs JS, création de compte test, connexion réelle, pages connectées & ergonomie mobile 390px.',
      de: 'Multi-Seiten-Crawling, defekte Links, JS-Abstürze, Test-Registrierung, Login-Prüfung, geschützte Seiten & 390px-Smartphone-Layout.'
    }
  },
  {
    id: 'security_protection',
    scoreKey: 'securityProtection',
    modules: ['security', 'api_data'],
    title: {
      en: '2. Security, Access & Data Protection',
      fr: '2. Sécurité, Accès & Données',
      de: '2. Sicherheit, Zugriff & Datenschutz'
    },
    subtitle: {
      en: 'Are users, sessions, APIs, secrets, and dependencies safely protected?',
      fr: 'Les comptes, sessions, API, secrets et dépendances sont-ils bien protégés ?',
      de: 'Sind Konten, Sitzungen, APIs, Geheimnisse und Abhängigkeiten wirksam geschützt?'
    },
    checksSummary: {
      en: 'HTTP security headers (CSP/HSTS/XFO), session cookie flags, CORS rules, exposed secrets, API contracts & live OSV.dev CVEs.',
      fr: 'En-têtes HTTP (CSP/HSTS/XFO), cookies de session, règles CORS, fuites de clés/secrets, contrats API & failles OSV.dev.',
      de: 'HTTP-Sicherheitsheader (CSP/HSTS/XFO), Session-Cookies, CORS-Regeln, offengelegte Secrets, API-Verträge & Live-OSV.dev-CVEs.'
    }
  },
  {
    id: 'performance_quality',
    scoreKey: 'performanceQuality',
    modules: ['performance', 'accessibility_seo', 'code_architecture', 'reliability_infra'],
    title: {
      en: '3. Performance, Experience & Quality',
      fr: '3. Performance, Expérience & Qualité',
      de: '3. Leistung, Erlebnis & Qualität'
    },
    subtitle: {
      en: 'Is the application fast, accessible to everyone, well-indexed, and cleanly built?',
      fr: 'L’application est-elle rapide, accessible, bien référencée et proprement construite ?',
      de: 'Ist die Anwendung schnell, barrierefrei, suchmaschinenfreundlich und sauber aufgebaut?'
    },
    checksSummary: {
      en: 'TTFB & page load speed, asset weight, WCAG 2.1 A/AA accessibility (Axe), technical SEO, code architecture & container hygiene.',
      fr: 'Vitesse TTFB & chargement, poids des ressources, accessibilité WCAG 2.1 (Axe), SEO technique, architecture du code & infrastructure.',
      de: 'TTFB- & Ladezeiten, Ressourcengröße, WCAG-2.1-Barrierefreiheit (Axe), technisches SEO, Code-Architektur & Infrastruktur.'
    }
  }
];

export const PLAN_ENTITLEMENTS: Record<PlanTier, PlanEntitlements> = {
  free: {
    tier: 'free',
    name: { en: 'Free', fr: 'Gratuit', de: 'Kostenlos' },
    monthlyPriceLabel: { en: '$0 / mo', fr: '0 $ / mois', de: '0 $ / Monat' },
    maxProjects: 3,
    maxAuditsPerMonth: 15,
    maxConcurrentJobs: 1,
    maxTeamMembers: 2,
    maxStorageMb: 250,
    defaultSpendingCapUsd: 2.0,
    features: ['url_audits', 'pdf_json_exports', 'multilingual_reports', 'smart_access_basic']
  },
  starter: {
    tier: 'starter',
    name: { en: 'Starter', fr: 'Starter', de: 'Starter' },
    monthlyPriceLabel: { en: '$39 / mo (Preview)', fr: '39 $ / mois (Aperçu)', de: '39 $ / Monat (Vorschau)' },
    maxProjects: 10,
    maxAuditsPerMonth: 75,
    maxConcurrentJobs: 2,
    maxTeamMembers: 5,
    maxStorageMb: 2048,
    defaultSpendingCapUsd: 15.0,
    features: ['url_audits', 'github_zip_audits', 'beta_testing', 'sarif_zip_exports', 'scheduled_weekly']
  },
  pro: {
    tier: 'pro',
    name: { en: 'Pro', fr: 'Pro', de: 'Pro' },
    monthlyPriceLabel: { en: '$119 / mo (Preview)', fr: '119 $ / mois (Aperçu)', de: '119 $ / Monat (Vorschau)' },
    maxProjects: 35,
    maxAuditsPerMonth: 300,
    maxConcurrentJobs: 4,
    maxTeamMembers: 15,
    maxStorageMb: 10240,
    defaultSpendingCapUsd: 60.0,
    features: ['complete_intelligent', 'beta_deep', 'patch_generation', 'regression_diff', 'scheduled_daily']
  },
  business: {
    tier: 'business',
    name: { en: 'Business', fr: 'Business', de: 'Business' },
    monthlyPriceLabel: { en: '$349 / mo (Preview)', fr: '349 $ / mois (Aperçu)', de: '349 $ / Monat (Vorschau)' },
    maxProjects: 120,
    maxAuditsPerMonth: 1500,
    maxConcurrentJobs: 10,
    maxTeamMembers: 60,
    maxStorageMb: 51200,
    defaultSpendingCapUsd: 250.0,
    features: ['multi_role_testing', 'api_contracts', 'audit_logs', 'webhook_triggers', 'priority_workers']
  },
  enterprise: {
    tier: 'enterprise',
    name: { en: 'Enterprise', fr: 'Entreprise', de: 'Enterprise' },
    monthlyPriceLabel: { en: 'Custom (Preview)', fr: 'Sur mesure (Aperçu)', de: 'Individuell (Vorschau)' },
    maxProjects: 1000,
    maxAuditsPerMonth: 10000,
    maxConcurrentJobs: 25,
    maxTeamMembers: 500,
    maxStorageMb: 256000,
    defaultSpendingCapUsd: 2000.0,
    features: ['private_agents_roadmap', 'sso_roadmap', 'custom_policies', 'dedicated_isolation']
  }
};

export interface AuditModuleDescriptor {
  id: AuditModuleId;
  icon: string;
  name: Record<SupportedLocale, string>;
  shortDescription: Record<SupportedLocale, string>;
  detailedExplanation: Record<SupportedLocale, string>;
  requiresBrowser: boolean;
  requiresSourceOrRepo: boolean;
}

export const AUDIT_MODULES: AuditModuleDescriptor[] = [
  {
    id: 'security',
    icon: 'ShieldAlert',
    name: {
      en: 'Security & Protection',
      fr: 'Sécurité & Protection',
      de: 'Sicherheit & Schutz'
    },
    shortDescription: {
      en: 'Vulnerabilities, authentication, permissions, secrets, insecure configurations, and data protection risks.',
      fr: 'Vulnérabilités, authentification, permissions, secrets, configurations non sécurisées et risques de protection des données.',
      de: 'Schwachstellen, Authentifizierung, Berechtigungen, Geheimnisse, unsichere Konfigurationen und Datenschutzrisiken.'
    },
    detailedExplanation: {
      en: 'Inspects HTTP security headers (CSP, HSTS, X-Frame-Options), TLS enforcement, cookie flags, CORS exposure, form security, hardcoded secrets, and live OSV.dev dependency advisories when manifests are connected.',
      fr: 'Analyse les en-têtes HTTP (CSP, HSTS, X-Frame-Options), TLS, attributs de cookies, politiques CORS, formulaires, secrets exposés et vulnérabilités OSV.dev en direct sur les dépendances fournies.',
      de: 'Prüft HTTP-Sicherheitsheader (CSP, HSTS, X-Frame-Options), TLS-Erzwingung, Cookie-Flags, CORS-Richtlinien, Formularsicherheit, hartcodierte Secrets und Live-OSV.dev-Abhängigkeitswarnungen.'
    },
    requiresBrowser: false,
    requiresSourceOrRepo: false
  },
  {
    id: 'functionality',
    icon: 'CheckCircle2',
    name: {
      en: 'Functionality & Bugs',
      fr: 'Fonctionnalités & Bugs',
      de: 'Funktionalität & Fehler'
    },
    shortDescription: {
      en: 'Buttons, forms, registration, login, navigation, user journeys, business workflows, and test payments.',
      fr: 'Boutons, formulaires, inscription, connexion, navigation, parcours utilisateurs et flux métiers autorisés.',
      de: 'Schaltflächen, Formulare, Registrierung, Anmeldung, Navigation, Nutzerreisen und autorisierte Geschäftsprozesse.'
    },
    detailedExplanation: {
      en: 'Launches an isolated Playwright browser to navigate pages, validate internal links, monitor uncaught JavaScript exceptions, console errors, failed 4xx/5xx network calls, forms, and authorized test account login flows.',
      fr: 'Lance un navigateur Playwright isolé pour parcourir les pages, vérifier les liens, détecter les exceptions JS, erreurs console, requêtes 4xx/5xx échouées, formulaires et connexions de comptes de test.',
      de: 'Startet einen isolierten Playwright-Browser zur Prüfung von Seitennavigation, Links, unbehandelten JS-Ausnahmen, Konsolenfehlern, fehlgeschlagenen 4xx/5xx-Anfragen, Formularen und Testkonten-Logins.'
    },
    requiresBrowser: true,
    requiresSourceOrRepo: false
  },
  {
    id: 'performance',
    icon: 'Zap',
    name: {
      en: 'Performance & Speed',
      fr: 'Performance & Vitesse',
      de: 'Leistung & Geschwindigkeit'
    },
    shortDescription: {
      en: 'Page load, response times, resource usage, bottlenecks, and supported load tests.',
      fr: 'Temps de chargement, temps de réponse, poids des ressources et goulots d’étranglement.',
      de: 'Seitenladezeit, Antwortzeiten, Ressourcenverbrauch und Leistungsengpässe.'
    },
    detailedExplanation: {
      en: 'Measures real TTFB, First Contentful Paint (FCP), DOMContentLoaded, Load Event duration, transfer weight, uncompressed payloads, and render-blocking assets using browser Navigation & Resource Timing APIs.',
      fr: 'Mesure le TTFB réel, le First Contentful Paint (FCP), DOMContentLoaded, le temps complet de chargement, le poids transféré et les ressources bloquantes via les API Navigation & Resource Timing.',
      de: 'Misst echte TTFB-, First-Contentful-Paint- (FCP), DOMContentLoaded- und Ladezeiten, Übertragungsgrößen sowie renderblockierende Ressourcen über Browser-Timing-APIs.'
    },
    requiresBrowser: true,
    requiresSourceOrRepo: false
  },
  {
    id: 'mobile',
    icon: 'Smartphone',
    name: {
      en: 'Mobile & Compatibility',
      fr: 'Mobile & Compatibilité',
      de: 'Mobil & Kompatibilität'
    },
    shortDescription: {
      en: 'Responsive behavior, mobile navigation, touch interactions, browser compatibility, and layout defects.',
      fr: 'Comportement responsive, navigation mobile, zones tactiles, compatibilité navigateur et défauts de mise en page.',
      de: 'Responsives Verhalten, mobile Navigation, Touch-Interaktionen, Browserkompatibilität und Layoutfehler.'
    },
    detailedExplanation: {
      en: 'Renders the target across 390×844 smartphone, 768×1024 tablet, and 1440×900 desktop viewports to detect horizontal overflow, missing viewport configuration, undersized touch targets, and clipped elements.',
      fr: 'Affiche la cible aux formats smartphone (390×844), tablette (768×1024) et bureau (1440×900) afin de détecter les débordements horizontaux, balises viewport absentes et cibles tactiles trop petites.',
      de: 'Rendert das Ziel auf Smartphone- (390×844), Tablet- (768×1024) und Desktop-Viewports (1440×900), um horizontales Überlaufen, fehlende Viewport-Tags und zu kleine Touch-Ziele zu erkennen.'
    },
    requiresBrowser: true,
    requiresSourceOrRepo: false
  },
  {
    id: 'ux_design',
    icon: 'Sparkles',
    name: {
      en: 'Design & User Experience',
      fr: 'Design & Expérience Utilisateur',
      de: 'Design & Benutzererfahrung'
    },
    shortDescription: {
      en: 'Usability, navigation clarity, visual consistency, readability, and interface quality.',
      fr: 'Utilisabilité, clarté de navigation, cohérence visuelle, lisibilité et qualité d’interface.',
      de: 'Benutzerfreundlichkeit, Navigationsklarheit, visuelle Konsistenz, Lesbarkeit und Interface-Qualität.'
    },
    detailedExplanation: {
      en: 'Evaluates landmark clarity, interactive affordances, unlabeled inputs/buttons, typography hierarchy, contrast ratios, and empty or broken visual media.',
      fr: 'Évalue la clarté des repères de navigation, les boutons ou champs sans libellé, la hiérarchie typographique, les contrastes et les médias cassés.',
      de: 'Bewertet Navigationsstruktur, unbeschriftete Eingaben/Buttons, typografische Hierarchie, Kontrastverhältnisse und defekte visuelle Medien.'
    },
    requiresBrowser: true,
    requiresSourceOrRepo: false
  },
  {
    id: 'code_architecture',
    icon: 'Code2',
    name: {
      en: 'Code & Architecture',
      fr: 'Code & Architecture',
      de: 'Code & Architektur'
    },
    shortDescription: {
      en: 'Code quality, logic errors, dependencies, architecture, maintainability, and technical risks.',
      fr: 'Qualité du code, erreurs logiques, dépendances, architecture, maintenabilité et dette technique.',
      de: 'Codequalität, Logikfehler, Abhängigkeiten, Architektur, Wartbarkeit und technische Risiken.'
    },
    detailedExplanation: {
      en: 'Performs static source inspection on connected GitHub repositories or uploaded ZIP archives (dangerous eval/HTML sinks, SQL string concatenation, oversized modules, dependency pinning). Explicitly skipped when only a public URL is connected.',
      fr: 'Exécute une analyse statique du code sur les dépôts GitHub ou archives ZIP fournies (eval/HTML dangereux, concaténation SQL, modules surdimensionnés, dépendances). Signalé non applicable pour un audit URL seule.',
      de: 'Führt statische Quellcodeanalysen für verbundene GitHub-Repositories oder ZIP-Archive durch (gefährliche eval/HTML-Senken, SQL-Verkettung, große Module). Bei reinen URL-Audits transparent als nicht zugänglich markiert.'
    },
    requiresBrowser: false,
    requiresSourceOrRepo: true
  },
  {
    id: 'api_data',
    icon: 'Database',
    name: {
      en: 'API & Data',
      fr: 'API & Données',
      de: 'API & Daten'
    },
    shortDescription: {
      en: 'API contracts, response validation, authorization, data integrity, and integrations.',
      fr: 'Contrats API, validation des réponses, autorisations, intégrité des données et intégrations.',
      de: 'API-Verträge, Antwortvalidierung, Autorisierung, Datenintegrität und Integrationen.'
    },
    detailedExplanation: {
      en: 'Parses OpenAPI/Swagger specifications or discovered endpoints, executes safe non-destructive GET/HEAD contract checks, verifies status codes, content types, auth enforcement, and stack-trace leakage.',
      fr: 'Analyse les spécifications OpenAPI/Swagger ou endpoints découverts, exécute des contrôles non destructifs de contrat, codes HTTP, types MIME, barrières d’authentification et fuites de traces.',
      de: 'Analysiert OpenAPI/Swagger-Spezifikationen oder erkannte Endpunkte, prüft zerstörungsfrei Statuscodes, Content-Types, Autorisierungsgrenzen und Stacktrace-Lecks.'
    },
    requiresBrowser: false,
    requiresSourceOrRepo: false
  },
  {
    id: 'accessibility_seo',
    icon: 'Eye',
    name: {
      en: 'Accessibility & SEO',
      fr: 'Accessibilité & SEO',
      de: 'Barrierefreiheit & SEO'
    },
    shortDescription: {
      en: 'Accessibility standards, semantic structure, metadata, and technical SEO.',
      fr: 'Normes d’accessibilité WCAG, structure sémantique, métadonnées et SEO technique.',
      de: 'Barrierefreiheitsstandards (WCAG), semantische Struktur, Metadaten und technisches SEO.'
    },
    detailedExplanation: {
      en: 'Runs @axe-core/playwright WCAG 2.1 Level A/AA rules alongside document lang, title, meta description, canonical URL, OpenGraph tags, robots directives, and heading structure checks.',
      fr: 'Exécute les règles WCAG 2.1 A/AA via @axe-core/playwright ainsi que l’audit de l’attribut lang, title, meta description, URL canonique, OpenGraph, robots et structure H1–H6.',
      de: 'Führt @axe-core/playwright WCAG-2.1-A/AA-Prüfungen sowie Analysen von Sprachattribut, Titel, Meta-Beschreibung, Canonical-URL, OpenGraph, Robots und Überschriftenhierarchie durch.'
    },
    requiresBrowser: true,
    requiresSourceOrRepo: false
  },
  {
    id: 'reliability_infra',
    icon: 'Server',
    name: {
      en: 'Reliability & Infrastructure',
      fr: 'Fiabilité & Infrastructure',
      de: 'Zuverlässigkeit & Infrastruktur'
    },
    shortDescription: {
      en: 'Deployment configuration, dependency risks, error handling, resilience, and operational reliability.',
      fr: 'Configuration de déploiement, risques de dépendances, gestion des erreurs et résilience opérationnelle.',
      de: 'Deployment-Konfiguration, Abhängigkeitsrisiken, Fehlerbehandlung, Resilienz und Betriebszuverlässigkeit.'
    },
    detailedExplanation: {
      en: 'Checks response compression (Brotli/Gzip), cache policies, server banner disclosure, graceful 404 handling, security.txt presence, and Dockerfile/CI configuration hygiene when source is available.',
      fr: 'Vérifie la compression HTTP (Brotli/Gzip), les politiques de cache, la divulgation des bannières serveur, la gestion propre des erreurs 404, security.txt et l’hygiène Dockerfile/CI.',
      de: 'Prüft Antwortkomprimierung (Brotli/Gzip), Cache-Richtlinien, Server-Banner-Offenlegung, saubere 404-Fehlerbehandlung, security.txt sowie Dockerfile-/CI-Konfigurationen.'
    },
    requiresBrowser: false,
    requiresSourceOrRepo: false
  }
];

export interface SmartAccessAdvice {
  minimumMethod: AccessMethod;
  recommendedEnvironment: EnvironmentType;
  requiresExplicitScopeApproval: boolean;
  safeNonDestructiveDefault: boolean;
  explanation: Record<SupportedLocale, string>;
}

export function computeSmartAccessAdvice(params: {
  connectionType: ProjectConnectionType;
  mode: AuditMode;
  modules: AuditModuleId[];
  environmentType: EnvironmentType;
}): SmartAccessAdvice {
  const { connectionType, mode, modules, environmentType } = params;
  const isProd = environmentType === 'production';

  if (mode === 'beta_feature') {
    return {
      minimumMethod: isProd ? 'authorized_production' : 'sandbox_env',
      recommendedEnvironment: 'staging',
      requiresExplicitScopeApproval: true,
      safeNonDestructiveDefault: isProd,
      explanation: {
        en: 'Beta Feature Testing exercises interactive workflows. Staging or Sandbox with a synthetic test account is strongly recommended so no real customer data or payments are affected.',
        fr: 'Le test de fonctionnalités Bêta exécute des parcours interactifs. Un environnement Staging ou Sandbox avec compte synthétique est vivement recommandé afin de préserver les données et paiements réels.',
        de: 'Beta-Funktionstests führen interaktive Workflows aus. Eine Staging- oder Sandbox-Umgebung mit synthetischem Testkonto wird dringend empfohlen, um echte Kundendaten und Zahlungen zu schützen.'
      }
    };
  }

  if (connectionType === 'github') {
    return {
      minimumMethod: 'git_token',
      recommendedEnvironment: environmentType,
      requiresExplicitScopeApproval: true,
      safeNonDestructiveDefault: true,
      explanation: {
        en: 'Public GitHub repositories require no token; private repositories require a read-only fine-grained token with Contents:Read permission only.',
        fr: 'Les dépôts GitHub publics ne nécessitent aucun jeton ; les dépôts privés requièrent uniquement un jeton en lecture seule (Contents:Read).',
        de: 'Öffentliche GitHub-Repositories benötigen kein Token; private Repositories erfordern lediglich ein schreibgeschütztes Token mit Contents:Read-Berechtigung.'
      }
    };
  }

  if (connectionType === 'openapi' || modules.includes('api_data')) {
    return {
      minimumMethod: 'api_token',
      recommendedEnvironment: isProd ? 'staging' : environmentType,
      requiresExplicitScopeApproval: true,
      safeNonDestructiveDefault: true,
      explanation: {
        en: 'Public API endpoints can be checked without credentials; authenticated endpoints use a revocable test API token in safe read-only mode.',
        fr: 'Les endpoints API publics sont testables sans secret ; les routes protégées utilisent un jeton API de test révocable en mode lecture sécurisée.',
        de: 'Öffentliche API-Endpunkte sind ohne Zugangsdaten prüfbar; geschützte Endpunkte nutzen ein widerrufbares Test-API-Token im sicheren Lesemodus.'
      }
    };
  }

  return {
    minimumMethod: 'public_url',
    recommendedEnvironment: environmentType,
    requiresExplicitScopeApproval: isProd || modules.includes('security'),
    safeNonDestructiveDefault: true,
    explanation: {
      en: 'Only a public URL is needed for non-destructive external checks. Add an optional synthetic test account only if you want authenticated dashboard journeys tested.',
      fr: 'Une simple URL publique suffit pour les contrôles externes non destructifs. Ajoutez un compte de test synthétique uniquement pour auditer les parcours connectés.',
      de: 'Für zerstörungsfreie externe Prüfungen genügt eine öffentliche URL. Fügen Sie optional ein synthetisches Testkonto hinzu, wenn angemeldete Nutzerreisen geprüft werden sollen.'
    }
  };
}

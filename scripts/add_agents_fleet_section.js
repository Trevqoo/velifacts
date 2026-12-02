const fs = require('fs');
const path = require('path');

const pagePath = path.resolve(__dirname, '../apps/web/src/app/page.tsx');
let code = fs.readFileSync(pagePath, 'utf8');

// 1. Update imports to include Cpu, Zap, Layers if not present
if (!code.includes('Cpu,')) {
  code = code.replace(
    "import {\n  ShieldCheck,",
    "import {\n  Cpu,\n  Zap,\n  Layers,\n  ShieldCheck,"
  );
}

// 2. Add fleet types to EDITORIAL_COPY type definition
const typeTarget = `    matrixRows: Array<{ capability: string; aua: string; legacy: string }>;`;
const typeReplacement = `    matrixRows: Array<{ capability: string; aua: string; legacy: string }>;
    fleetHeader: {
      eyebrow: string;
      title: string;
      subtitle: string;
      filterAll: string;
    };
    fleetAgents: Array<{
      num: string;
      name: string;
      role: string;
      category: 'recon' | 'security' | 'browser' | 'integrity';
      categoryLabel: string;
      desc: string;
      evidence: string;
      latency: string;
    }>;`;

if (!code.includes('fleetHeader:')) {
  code = code.replace(typeTarget, typeReplacement);
}

// 3. Add fleet content for FR
const frFleetData = `    fleetHeader: {
      eyebrow: 'ARCHITECTURE MULTI-AGENTS PARALLÈLE',
      title: '13 Agents Autonomes Spécialisés. Zéro Conjectures.',
      subtitle:
        'Contrairement aux chatbots IA probabilistes qui hallucinent des vulnérabilités imaginaires, VeliFacts orchestre une flotte de 13 agents déterministes. Chaque agent maîtrise son périmètre d’inspection physique et s’exécute en parallèle en < 2s.',
      filterAll: 'Tous les 13 agents'
    },
    fleetAgents: [
      {
        num: '01',
        name: 'Discovery & Cartography Agent',
        role: 'Empreinte technologique & Cartographie d’accès',
        category: 'recon',
        categoryLabel: 'Reconnaissance',
        desc: 'Identifie instantanément le serveur HTTP, les frameworks (Next.js, Express, Nginx), la conformité W3C, robots.txt et sitemap.xml.',
        evidence: 'RFC 9110 · En-têtes bruts · Arborescence HTTP',
        latency: '< 120ms'
      },
      {
        num: '02',
        name: 'Cyber-Defense & Security Agent',
        role: 'Sonde de Sécurité OWASP Top 10 & CWE',
        category: 'security',
        categoryLabel: 'Cybersécurité',
        desc: 'Sonde chirurgicalement les en-têtes manquants (CSP, HSTS, X-Frame-Options, CORS), fuites /.env ou /.git, et drapeaux de cookies Secure/SameSite.',
        evidence: 'OWASP ASVS · RFC 6797 · CWE-693',
        latency: '< 150ms'
      },
      {
        num: '03',
        name: 'Static Code Analysis (AST) Agent',
        role: 'Arbre Syntaxique Abstrait & Secrets Exposés',
        category: 'security',
        categoryLabel: 'Analyse AST',
        desc: 'Analyse le code source et les bundles JS compilés. Détecte les appels eval(), innerHTML, injections SQL et clés API privées.',
        evidence: 'Nœuds AST · Tokens JS · Regex multi-lignes',
        latency: '< 310ms'
      },
      {
        num: '04',
        name: 'Functional Journeys & Auth Agent',
        role: 'Orchestrateur de Session & Parcours Connectés',
        category: 'security',
        categoryLabel: 'Authentification',
        desc: 'Crée un compte de test ou injecte des identifiants (formulaires de 2 à 6 étapes), capture le JWT/cookie et audite /dashboard et /settings.',
        evidence: 'Stockage JWT · Cookies HttpOnly · DOM interactif',
        latency: '< 450ms'
      },
      {
        num: '05',
        name: 'Real Chromium Core Vitals Agent',
        role: 'Performance Empirique en Navigateur Réel',
        category: 'browser',
        categoryLabel: 'Playwright Browser',
        desc: 'Mesure physiquement dans Chromium les métriques TTFB, First Contentful Paint (FCP), Largest Contentful Paint (LCP) et poids réseau.',
        evidence: 'W3C Navigation Timing · Journal HAR · Chromium',
        latency: '< 650ms'
      },
      {
        num: '06',
        name: 'Mobile 390px Viewport Agent',
        role: 'Émulation Tactile & Débordement Viewport',
        category: 'browser',
        categoryLabel: 'Mobile First',
        desc: 'Émule un smartphone 390×844px. Détecte tout pixel de débordement horizontal non désiré et valide les zones de frappe tactiles (44×44px).',
        evidence: 'Viewport 390×844 · Delta ScrollX · CSS Grid',
        latency: '< 380ms'
      },
      {
        num: '07',
        name: 'UX, WCAG 2.1 AA & SEO Agent',
        role: 'Accessibilité Sémantique & Rigueur DOM',
        category: 'browser',
        categoryLabel: 'Accessibilité',
        desc: 'Exécute le moteur @axe-core/playwright pour certifier la conformité WCAG 2.1 niveau A/AA, les contrastes et les balises méta SEO.',
        evidence: 'axe-core 4.10 · WCAG 2.1 AA · DOM Sémantique',
        latency: '< 340ms'
      },
      {
        num: '08',
        name: 'API Contract & AuthZ Replay Agent',
        role: 'Validation OpenAPI 3.1 & Étanchéité Données',
        category: 'recon',
        categoryLabel: 'Contrats API',
        desc: 'Valide les schémas OpenAPI/Swagger, capture les échanges réseau JSON en direct et rejoue les endpoints sensibles sans jeton (401/403).',
        evidence: 'Spécification OpenAPI · Schémas JSON · HTTP 401',
        latency: '< 240ms'
      },
      {
        num: '09',
        name: 'Infrastructure & Resilience Agent',
        role: 'Chiffrement SSL/TLS, Ciphers & Bannières Serveur',
        category: 'recon',
        categoryLabel: 'Infrastructure',
        desc: 'Vérifie l’absence de bannières serveur verbeuses, la solidité TLS 1.3, les règles Cache-Control et l’hygiène des conteneurs Docker.',
        evidence: 'Handshake TLS 1.3 · En-têtes Server · Cache-Control',
        latency: '< 190ms'
      },
      {
        num: '10',
        name: 'Temporal Regression Diffing Agent',
        role: 'Calcul Différentiel & Barrière Anti-Régression',
        category: 'integrity',
        categoryLabel: 'Anti-Régression',
        desc: 'Calcule le différentiel cryptographique face à l’audit de référence : nouveaux constats, constats résolus, persistants et delta de score.',
        evidence: 'Empreintes SHA-256 · Matrices d’audit · SARIF 2.1',
        latency: '< 160ms'
      },
      {
        num: '11',
        name: 'Independent Verification Agent',
        role: 'Le Juge Déterministe à Double Passe (F1 = 1.00)',
        category: 'integrity',
        categoryLabel: 'Zéro-Hallucination',
        desc: 'Le cœur du zéro-hallucination. Re-teste chaque constat candidat via une requête indépendante. Sans preuve physique, le constat est écarté.',
        evidence: 'Double requête isolée · Rejet des faux positifs',
        latency: '< 200ms'
      },
      {
        num: '12',
        name: 'Universal .patch Generator Agent',
        role: 'Synthèse de Correctifs Unifiés Déterministes',
        category: 'integrity',
        categoryLabel: 'Patch Engine',
        desc: 'Transforme chaque vulnérabilité confirmée en un fichier .patch Git unifié prêt à l’emploi, applicable en 1 clic ou via git apply.',
        evidence: 'Format Unified Diff (.patch) · Testé sur codebase',
        latency: '< 220ms'
      },
      {
        num: '13',
        name: 'Executive Dossier & Export Agent',
        role: 'Génération de Livrables Direction Trilingues',
        category: 'integrity',
        categoryLabel: 'Exports Multi-Format',
        desc: 'Compile la synthèse exécutive, la matrice des contrôles et exporte en PDF professionnel, archive ZIP, JSON et SARIF 2.1.0 en FR, EN et DE.',
        evidence: 'PDF Exécutif Vectoriel · SARIF 2.1.0 · ZIP',
        latency: '< 280ms'
      }
    ],`;

// Add fleet content for EN
const enFleetData = `    fleetHeader: {
      eyebrow: 'PARALLEL MULTI-AGENT ARCHITECTURE',
      title: '13 Specialized Autonomous Agents. Zero Guesswork.',
      subtitle:
        'Unlike generic probabilistic LLM chatbots that hallucinate phantom vulnerabilities, VeliFacts dispatches a fleet of 13 deterministic agents. Each agent owns its physical inspection domain and executes in parallel in < 2 seconds.',
      filterAll: 'All 13 agents'
    },
    fleetAgents: [
      {
        num: '01',
        name: 'Discovery & Cartography Agent',
        role: 'Technology Fingerprinting & Access Mapping',
        category: 'recon',
        categoryLabel: 'Reconnaissance',
        desc: 'Instantly identifies server engines, frameworks (Next.js, Express, Nginx), W3C standards, robots.txt, and sitemap.xml routes.',
        evidence: 'RFC 9110 · Raw Headers · HTTP Tree',
        latency: '< 120ms'
      },
      {
        num: '02',
        name: 'Cyber-Defense & Security Agent',
        role: 'OWASP Top 10 & Critical Security Probes',
        category: 'security',
        categoryLabel: 'Cybersecurity',
        desc: 'Surgically inspects missing CSP, HSTS, X-Frame-Options, CORS rules, exposed /.env or /.git metadata, and Secure/SameSite cookie flags.',
        evidence: 'OWASP ASVS · RFC 6797 · CWE-693',
        latency: '< 150ms'
      },
      {
        num: '03',
        name: 'Static Code Analysis (AST) Agent',
        role: 'Abstract Syntax Tree & Hardcoded Secrets',
        category: 'security',
        categoryLabel: 'AST Analysis',
        desc: 'Parses raw source code and compiled JS bundles. Flags dangerous eval(), innerHTML sinks, SQL injections, and private API keys.',
        evidence: 'AST Syntax Nodes · JS Tokens · Multi-line Regex',
        latency: '< 310ms'
      },
      {
        num: '04',
        name: 'Functional Journeys & Auth Agent',
        role: 'Multi-Step Session Orchestrator',
        category: 'security',
        categoryLabel: 'Authentication',
        desc: 'Provisions test accounts or injects credentials (2 to 6 step onboarding flows), persists JWT/session cookies, and audits /dashboard.',
        evidence: 'JWT Storage · HttpOnly Cookies · Interactive DOM',
        latency: '< 450ms'
      },
      {
        num: '05',
        name: 'Real Chromium Core Vitals Agent',
        role: 'Empirical Performance in Isolated Browser',
        category: 'browser',
        categoryLabel: 'Playwright Browser',
        desc: 'Directly measures TTFB, First Contentful Paint (FCP), Largest Contentful Paint (LCP), and network payload weights in real Chromium.',
        evidence: 'W3C Navigation Timing · HAR Logs · Chromium',
        latency: '< 650ms'
      },
      {
        num: '06',
        name: 'Mobile 390px Viewport Agent',
        role: 'Touch Emulation & Horizontal Viewport Overflow',
        category: 'browser',
        categoryLabel: 'Mobile First',
        desc: 'Emulates modern 390×844px mobile viewports. Flags any unwanted horizontal scrollX overflow and validates 44×44px touch targets.',
        evidence: '390×844 Viewport · ScrollX Delta · CSS Grid',
        latency: '< 380ms'
      },
      {
        num: '07',
        name: 'UX, WCAG 2.1 AA & SEO Agent',
        role: 'Semantic Accessibility & DOM Tree Rigor',
        category: 'browser',
        categoryLabel: 'Accessibility',
        desc: 'Executes @axe-core/playwright to certify WCAG 2.1 Level A/AA compliance, color contrast ratios, heading outlines, and SEO tags.',
        evidence: 'axe-core 4.10 · WCAG 2.1 AA · Semantic DOM',
        latency: '< 340ms'
      },
      {
        num: '08',
        name: 'API Contract & AuthZ Replay Agent',
        role: 'OpenAPI 3.1 & Network Payload Validation',
        category: 'recon',
        categoryLabel: 'API Contracts',
        desc: 'Validates OpenAPI/Swagger specifications, captures live JSON telemetry, and replays sensitive routes without authentication (401/403).',
        evidence: 'OpenAPI 3.1 Spec · JSON Schemas · HTTP 401',
        latency: '< 240ms'
      },
      {
        num: '09',
        name: 'Infrastructure & Resilience Agent',
        role: 'TLS/SSL Ciphers, Server Banners & Container Hygiene',
        category: 'recon',
        categoryLabel: 'Infrastructure',
        desc: 'Enforces TLS 1.3 ciphers, suppresses verbose server identification headers, verifies Cache-Control, and audits Dockerfile non-root users.',
        evidence: 'TLS 1.3 Handshake · Server Headers · Cache Rules',
        latency: '< 190ms'
      },
      {
        num: '10',
        name: 'Temporal Regression Diffing Agent',
        role: 'Cryptographic Diffing & Quality Gatekeeper',
        category: 'integrity',
        categoryLabel: 'Anti-Regression',
        desc: 'Calculates cryptographic SHA-256 diffs against baseline audits: New findings, Resolved issues, Persistent bugs, and overall Score Delta.',
        evidence: 'SHA-256 Fingerprints · Baseline Matrix · SARIF 2.1',
        latency: '< 160ms'
      },
      {
        num: '11',
        name: 'Independent Verification Agent',
        role: 'Double-Pass Deterministic Judge (F1 = 1.00)',
        category: 'integrity',
        categoryLabel: 'Zero-Hallucination',
        desc: 'The heart of zero-hallucination. Re-verifies every candidate finding with an isolated second HTTP probe. No evidence = automatic rejection.',
        evidence: 'Isolated 2nd Request · False-Positive Elimination',
        latency: '< 200ms'
      },
      {
        num: '12',
        name: 'Universal .patch Generator Agent',
        role: 'Deterministic Code Remediation Synthesis',
        category: 'integrity',
        categoryLabel: 'Patch Engine',
        desc: 'Turns confirmed security gaps into production-ready Git unified .patch diffs ready to review and apply with git apply.',
        evidence: 'Unified Diff (.patch) · Tested on Live AST',
        latency: '< 220ms'
      },
      {
        num: '13',
        name: 'Executive Dossier & Export Agent',
        role: 'Trilingual Executive Deliverables Generation',
        category: 'integrity',
        categoryLabel: 'Multi-Format Export',
        desc: 'Assembles full executive dossiers, verification matrices, and generates downloadable PDF reports, ZIP archives, and SARIF in EN, FR, and DE.',
        evidence: 'Vector Executive PDF · SARIF 2.1.0 · ZIP Bundle',
        latency: '< 280ms'
      }
    ],`;

// Add fleet content for DE
const deFleetData = `    fleetHeader: {
      eyebrow: 'PARALLELE MULTI-AGENTEN-ARCHITEKTUR',
      title: '13 spezialisierte autonome Agenten. Null Mutmaßungen.',
      subtitle:
        'Im Gegensatz zu probabilistischen LLM-Chatbots, die Phantom-Schwachstellen halluzinieren, setzt VeliFacts eine Flotte von 13 deterministischen Agenten ein. Jeder Agent beherrscht seinen Prüfbereich und arbeitet parallel in unter 2 Sekunden.',
      filterAll: 'Alle 13 Agenten'
    },
    fleetAgents: [
      {
        num: '01',
        name: 'Discovery & Cartography Agent',
        role: 'Technologie-Fingerprinting & Sitemap-Erfassung',
        category: 'recon',
        categoryLabel: 'Erkundung',
        desc: 'Erkennt Server, Frameworks (Next.js, Express, Nginx), W3C-Standards, robots.txt und sitemap.xml in Millisekunden.',
        evidence: 'RFC 9110 · Raw Headers · HTTP-Baum',
        latency: '< 120ms'
      },
      {
        num: '02',
        name: 'Cyber-Defense & Security Agent',
        role: 'OWASP Top 10 & Sicherheits-Header-Sonde',
        category: 'security',
        categoryLabel: 'Cybersicherheit',
        desc: 'Prüft fehlende CSP, HSTS, X-Frame-Options, CORS, exponierte /.env oder /.git Dateien und Secure/SameSite Cookie-Flags.',
        evidence: 'OWASP ASVS · RFC 6797 · CWE-693',
        latency: '< 150ms'
      },
      {
        num: '03',
        name: 'Static Code Analysis (AST) Agent',
        role: 'Abstrakter Syntaxbaum & Geheimnis-Scanner',
        category: 'security',
        categoryLabel: 'AST-Analyse',
        desc: 'Analysiert Quellcode und kompilierte JS-Dateien. Findet eval(), innerHTML, SQL-Injections und private API-Keys.',
        evidence: 'AST-Knoten · JS-Tokens · Mehrzeiliges Regex',
        latency: '< 310ms'
      },
      {
        num: '04',
        name: 'Functional Journeys & Auth Agent',
        role: 'Multi-Step Sitzungs- & Authentifizierungs-Orchestrator',
        category: 'security',
        categoryLabel: 'Authentifizierung',
        desc: 'Erstellt automatisch Testkonten, erfasst JWT/Cookies und auditiert geschützte Bereiche (/dashboard, /settings).',
        evidence: 'JWT-Speicher · HttpOnly-Cookies · DOM',
        latency: '< 450ms'
      },
      {
        num: '05',
        name: 'Real Chromium Core Vitals Agent',
        role: 'Empirische Performance im echten Browser',
        category: 'browser',
        categoryLabel: 'Playwright Browser',
        desc: 'Misst reale TTFB, First Contentful Paint (FCP), Largest Contentful Paint (LCP) und Datenmengen in isoliertem Chromium.',
        evidence: 'W3C Navigation Timing · HAR-Logs · Chromium',
        latency: '< 650ms'
      },
      {
        num: '06',
        name: 'Mobile 390px Viewport Agent',
        role: 'Smartphone-Emulation & Horizontaler Überlauf',
        category: 'browser',
        categoryLabel: 'Mobile First',
        desc: 'Emuliert 390×844px Smartphones. Erkennt horizontalen Überlauf pixelgenau und prüft 44×44px Touch-Ziele.',
        evidence: '390×844 Viewport · ScrollX-Delta · CSS Grid',
        latency: '< 380ms'
      },
      {
        num: '07',
        name: 'UX, WCAG 2.1 AA & SEO Agent',
        role: 'Semantische Barrierefreiheit & DOM-Prüfung',
        category: 'browser',
        categoryLabel: 'Barrierefreiheit',
        desc: 'Führt @axe-core/playwright aus für WCAG 2.1 Stufe A/AA, Farbkontraste, Überschriftenhierarchie und SEO-Tags.',
        evidence: 'axe-core 4.10 · WCAG 2.1 AA · Semantisches DOM',
        latency: '< 340ms'
      },
      {
        num: '08',
        name: 'API Contract & AuthZ Replay Agent',
        role: 'OpenAPI 3.1 & Schema-Validierung',
        category: 'recon',
        categoryLabel: 'API-Verträge',
        desc: 'Validiert OpenAPI-Spezifikationen, überwacht JSON-Payloads und testet geschützte Endpunkte ohne Auth (401/403).',
        evidence: 'OpenAPI 3.1 · JSON-Schemas · HTTP 401',
        latency: '< 240ms'
      },
      {
        num: '09',
        name: 'Infrastructure & Resilience Agent',
        role: 'TLS-Ciphers, Server-Header & Container-Hygiene',
        category: 'recon',
        categoryLabel: 'Infrastruktur',
        desc: 'Prüft TLS 1.3 Verschlüsselung, entfernt verräterische Server-Header, prüft Cache-Control und Dockerfile-Rechte.',
        evidence: 'TLS 1.3 Handshake · Server-Header · Cache',
        latency: '< 190ms'
      },
      {
        num: '10',
        name: 'Temporal Regression Diffing Agent',
        role: 'Kryptografischer Diff & Qualitäts-Gate',
        category: 'integrity',
        categoryLabel: 'Anti-Regression',
        desc: 'Berechnet SHA-256 Diffs zum Referenz-Audit: Neue, behobene und persistente Befunde sowie Gesamt-Score-Delta.',
        evidence: 'SHA-256 Fingerprints · Baseline-Matrix · SARIF 2.1',
        latency: '< 160ms'
      },
      {
        num: '11',
        name: 'Independent Verification Agent',
        role: 'Deterministischer Zwei-Pass-Richter (F1 = 1.00)',
        category: 'integrity',
        categoryLabel: 'Zero-Halluzination',
        desc: 'Das Herzstück der Zero-Halluzination: Prüft jeden Befund mit einem isolierten zweiten Request nach. Ohne Beweis kein Befund.',
        evidence: 'Zweiter isolierter Request · Keine Fehlalarme',
        latency: '< 200ms'
      },
      {
        num: '12',
        name: 'Universal .patch Generator Agent',
        role: 'Deterministische Code-Korrektur (.patch)',
        category: 'integrity',
        categoryLabel: 'Patch-Engine',
        desc: 'Erstellt für jeden Befund ein sofort anwendbares Unified Git Diff (.patch), anwendbar mit 1 Klick oder git apply.',
        evidence: 'Unified Diff (.patch) · Auf Live-AST geprüft',
        latency: '< 220ms'
      },
      {
        num: '13',
        name: 'Executive Dossier & Export Agent',
        role: 'Dreisprachige Berichte & Export-Pakete',
        category: 'integrity',
        categoryLabel: 'Multi-Format Export',
        desc: 'Erstellt Management-PDFs, ZIP-Pakete und SARIF 2.1.0 Berichte auf Deutsch, Englisch und Französisch.',
        evidence: 'Vektor-PDF · SARIF 2.1.0 · ZIP-Paket',
        latency: '< 280ms'
      }
    ],`;

// Insert into dictionaries if not already present
if (!code.includes("name: 'Discovery & Cartography Agent'")) {
  code = code.replace("closingTitle: 'Prêt à vérifier", frFleetData + "\n    closingTitle: 'Prêt à vérifier");
  code = code.replace("closingTitle: 'Ready to verify", enFleetData + "\n    closingTitle: 'Ready to verify");
  code = code.replace("closingTitle: 'Bereit, Ihre Plattform", deFleetData + "\n    closingTitle: 'Bereit, Ihre Plattform");
}

fs.writeFileSync(pagePath, code, 'utf8');
console.log('Successfully injected fleet dictionaries into page.tsx.');

'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Cpu,
  Zap,
  Layers,
  ShieldCheck,
  ArrowRight,
  Terminal,
  KeyRound,
  Check,
  Minus,
  Code2,
  Globe,
  Lock,
  FileCheck2,
  Activity,
  FolderArchive,
  FolderGit2,
  UploadCloud,
  X
} from 'lucide-react';
import type { SupportedLocale } from '@aua/shared';
import { PublicNavbar } from '../components/PublicNavbar';
import { VeliFactsLogo } from '../components/VeliFactsLogo';
import { usePlatform } from '../context/PlatformContext';

type ShowcaseTabId = 'cockpit' | 'auth' | 'cyber' | 'patch';
const TAB_ORDER: ShowcaseTabId[] = ['cockpit', 'auth', 'cyber', 'patch'];

const EDITORIAL_COPY: Record<
  SupportedLocale,
  {
    releaseTag: string;
    headlineLead: string;
    headlineAccent: string;
    subtitle: string;
    urlPlaceholder: string;
    ctaLaunch: string;
    ctaArchitecture: string;
    launcherTabs: {
      url: string;
      zip: string;
      github: string;
      openapi: string;
    };
    launcherPlaceholders: {
      url: string;
      github: string;
      openapi: string;
      zipDrop: string;
      zipBrowse: string;
    };
    launcherButtons: {
      url: string;
      zip: string;
      github: string;
      openapi: string;
    };
    launcherNotes: {
      url: string;
      zip: string;
      github: string;
      openapi: string;
    };
    footnote: string;
    liveEvidenceTag: string;
    showcaseTabs: Record<ShowcaseTabId, { title: string; meta: string }>;
    bentoHeader: {
      eyebrow: string;
      title: string;
      subtitle: string;
    };
    bento: {
      auth: { tag: string; title: string; desc: string; metric: string };
      cyber: { tag: string; title: string; desc: string; metric: string };
      autonomous: { tag: string; title: string; desc: string; metric: string };
      patch: { tag: string; title: string; desc: string; metric: string };
    };
    workflowHeader: {
      eyebrow: string;
      title: string;
    };
    workflowSteps: Array<{ num: string; title: string; desc: string }>;
    matrixHeader: {
      eyebrow: string;
      title: string;
      subtitle: string;
      colCapability: string;
      colAua: string;
      colLegacy: string;
    };
    matrixRows: Array<{ capability: string; aua: string; legacy: string }>;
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
    }>;
    closingTitle: string;
    closingSubtitle: string;
    closingCta: string;
  }
> = {
  fr: {
    releaseTag: 'Version 6.0 · 0 % Hallucination · 100 % Preuves Matérielles · Audit Approfondi Haute Vélocité',
    headlineLead: 'L’audit logiciel et cybersécurité,',
    headlineAccent: 'réduit à l’essentiel.',
    subtitle:
      'Un seul moteur autonome sans hallucination qui explore vos parcours publics et connectés, vérifie la sécurité HTTP/AST par preuves physiques et génère vos correctifs .patch et rapports exécutifs en français, anglais et allemand.',
    urlPlaceholder: 'https://votre-plateforme.com',
    ctaLaunch: 'Démarrer un audit',
    ctaArchitecture: 'Explorer l’architecture',
    launcherTabs: {
      url: 'Site Web',
      zip: 'Archive ZIP / Code',
      github: 'Dépôt GitHub',
      openapi: 'API OpenAPI'
    },
    launcherPlaceholders: {
      url: 'https://votre-plateforme.com',
      github: 'https://github.com/organisation/nom-du-projet',
      openapi: 'https://api.votre-domaine.com/openapi.json',
      zipDrop: 'Déposez une archive .zip (code, application, bundle) ou',
      zipBrowse: 'Parcourir les fichiers'
    },
    launcherButtons: {
      url: 'Démarrer l’audit',
      zip: 'Auditer l’archive',
      github: 'Auditer le dépôt',
      openapi: 'Auditer l’API'
    },
    launcherNotes: {
      url: 'Audit direct sans agent · Conformité RFC/W3C, SSL, DOM, performance & responsive mobile',
      zip: 'Inspection AST locale · Détection de secrets exposés (.env), dépendances & diffs .patch',
      github: 'Scan de code Git · Audit des branches, commits récents et règles de sécurité',
      openapi: 'Validation de conformité des schémas REST, codes HTTP et authentification'
    },
    footnote:
      'Audit ciblé en 15-30s · Deep Crawl Entreprise multi-pages · Zéro hallucination IA · Preuves vérifiées F1 = 1.00',
    liveEvidenceTag: '0 % Hallucination · Preuves Réelles',
    showcaseTabs: {
      cockpit: {
        title: '01. Navigation Chromium Temps Réel',
        meta: '13 agents · DOM, Réseau & Accessibilité'
      },
      auth: {
        title: '02. Session & Compte Connecté',
        meta: 'Auto-inscription · Capture JWT & Cookies'
      },
      cyber: {
        title: '03. Posture Cyber-Défense (A+)',
        meta: 'OWASP, .env/.git, SourceMaps & CVE'
      },
      patch: {
        title: '04. Diff .patch & Livrables Exécutifs',
        meta: 'Git patch unifié · PDF, SARIF & ZIP'
      }
    },
    bentoHeader: {
      eyebrow: 'INGÉNIERIE DE PRÉCISION',
      title: 'Conçu pour remplacer cinq outils fragmentés par une architecture unique.',
      subtitle:
        'Pas de tableaux de bord surchargés ni de faux positifs théoriques. Chaque anomalie est prouvée par capture navigateur et accompagnée de son correctif exact.'
    },
    bento: {
      auth: {
        tag: 'EXPLORATION AUTHENTIFIÉE',
        title: 'Auditez l’intérieur réel du compte connecté.',
        desc: 'Le moteur détecte vos formulaires d’inscription et de connexion, crée un compte de test ou injecte vos identifiants, conserve la session (JWT, cookies HTTP-only, localStorage) et vérifie vos tableaux de bord privés.',
        metric: 'Couverture complète avant & après connexion'
      },
      cyber: {
        tag: 'CYBER-DÉFENSE & SAST',
        title: 'Note de sécurité A+ à F et pare-feu SSRF natif.',
        desc: 'Contrôle passif non destructif des en-têtes CSP/HSTS, exposition .env/.git, secrets dans les bundles JS, endpoints API sans jeton (401/403) et vulnérabilités CVE via OSV.dev.',
        metric: 'Précision 100 % · Rappel 100 % sur le corpus de référence'
      },
      autonomous: {
        tag: 'ZÉRO HALLUCINATION · ARCHITECTURE À DOUBLE PORTÉE',
        title: 'Pas d’inventions d’IA : chaque faille est prouvée mathématiquement.',
        desc: 'Contrairement aux chatbots qui devinent ou hallucinent, nos 13 agents scannent le réseau réel, les en-têtes HTTP, le DOM et l’AST : 15 à 30 secondes pour une page ciblée ou une PR, et Deep Crawl complet pour les grands comptes. F1 = 1.00 sans faux positif.',
        metric: 'F1 = 1.00 · Scan Ciblé 15-30s · Deep Crawl Entreprise'
      },
      patch: {
        tag: 'REMÉDIATION IMMÉDIATE',
        title: 'Du diagnostic au correctif .patch en moins de 30 secondes.',
        desc: 'Chaque constat génère automatiquement un diff Git unifié prêt à appliquer ainsi qu’un rapport PDF exécutif, une archive ZIP et un fichier SARIF 2.1.0 en FR, EN ou DE.',
        metric: '100 % des constats incluent un diff .patch vérifié'
      }
    },
    workflowHeader: {
      eyebrow: 'FLUX OPÉRATIONNEL',
      title: 'Trois étapes. Zéro configuration complexe.'
    },
    workflowSteps: [
      {
        num: '01',
        title: 'Ciblez une URL ou déposez une archive ZIP',
        desc: 'Indiquez votre domaine de staging/production ou importez votre code source. Choisissez le mode public ou compte connecté.'
      },
      {
        num: '02',
        title: 'Orchestration parallèle des 13 agents',
        desc: 'Suivez en direct le navigateur Chromium, la matrice des contrôles exécutés et les captures haute résolution.'
      },
      {
        num: '03',
        title: 'Appliquez le .patch et partagez le PDF exécutif',
        desc: 'Téléchargez instantanément le rapport direction (FR/EN/DE), l’export CI/CD SARIF 2.1.0 ou copiez le prompt de correction.'
      }
    ],
    matrixHeader: {
      eyebrow: 'COMPARATIF ARCHITECTURAL',
      title: 'La différence entre un scanner passif et un auditeur autonome.',
      subtitle:
        'Une comparaison factuelle avec les chaînes d’outils traditionnelles composées de 4 à 5 abonnements distincts.',
      colCapability: 'Capacité technique',
      colAua: 'VeliFacts',
      colLegacy: 'Outils classiques séparés'
    },
    matrixRows: [
      {
        capability: 'Fiabilité des constats & Risque d’hallucination',
        aua: '0 % Hallucination (preuves matérielles RFC/W3C, F1 = 1.00)',
        legacy: 'Nombreux faux positifs ou suppositions d’IA sans preuve'
      },
      {
        capability: 'Vitesse & Portée d’analyse',
        aua: '15 à 30 secondes en mode ciblé / PR · Deep Crawl complet pour les grands comptes',
        legacy: '30 à 45 minutes (scanners bulldozers aveugles)'
      },
      {
        capability: 'Inscription automatique & exploration derrière login (/dashboard, /wallet)',
        aua: 'Natif (auto-signup, login, cookies/JWT)',
        legacy: 'Bloqué sur la page d’accueil publique'
      },
      {
        capability: 'Convergence UI/UX, Mobile 390px, Accessibilité, SEO, API & SAST',
        aua: '10 modules unifiés dans un seul moteur',
        legacy: 'Nécessite 5 outils et licences séparés'
      },
      {
        capability: 'Génération automatique de diffs .patch unifiés pour chaque problème',
        aua: '100 % des constats avec diff .patch',
        legacy: 'Description texte sans code correctif'
      },
      {
        capability: 'Preuves visuelles Chromium en direct + matrice Passed / Failed',
        aua: 'Miroir temps réel + captures horodatées',
        legacy: 'Journaux bruts difficiles à interpréter'
      },
      {
        capability: 'Coût de jetons IA externes par audit exécuté',
        aua: '0 € (moteur local déterministe)',
        legacy: 'Facturation variable par jeton API'
      },
      {
        capability: 'Rapports exécutifs PDF, ZIP & SARIF 2.1.0 multilingues',
        aua: 'Français, Anglais & Allemand en 1 clic',
        legacy: 'Anglais uniquement, format technique brut'
      }
    ],
        fleetHeader: {
      eyebrow: 'ARCHITECTURE MULTI-AGENTS PARALLÈLE',
      title: '13 Agents Autonomes Spécialisés. Zéro Conjectures.',
      subtitle:
        'Contrairement aux chatbots IA probabilistes qui hallucinent des vulnérabilités imaginaires, VeliFacts orchestre une flotte de 13 agents déterministes. Chaque agent maîtrise son périmètre d’inspection physique et s’exécute en parallèle pour une couverture approfondie en 15 à 30s.',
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
    ],
    closingTitle: 'Prêt à vérifier votre plateforme avec une rigueur chirurgicale ?',
    closingSubtitle:
      'Ouvrez votre espace de travail gratuit en 30 secondes et lancez votre premier audit complet sur URL ou code source.',
    closingCta: 'Créer un compte gratuit'
  },
  en: {
    releaseTag: 'Release 6.0 · 0% Hallucinations · 100% Hard Evidence · High-Velocity Deep Audit',
    headlineLead: 'Software and security auditing,',
    headlineAccent: 'distilled to perfection.',
    subtitle:
      'A single autonomous engine with zero hallucinations that navigates public and authenticated user journeys, verifies HTTP/AST security with physical evidence, and generates unified .patch diffs and executive reports in English, French, and German.',
    urlPlaceholder: 'https://your-platform.com',
    ctaLaunch: 'Start free audit',
    ctaArchitecture: 'Explore architecture',
    launcherTabs: {
      url: 'Website URL',
      zip: 'ZIP Archive / Code',
      github: 'GitHub Repo',
      openapi: 'OpenAPI Spec'
    },
    launcherPlaceholders: {
      url: 'https://your-platform.com',
      github: 'https://github.com/organization/project-name',
      openapi: 'https://api.your-domain.com/openapi.json',
      zipDrop: 'Drop a .zip archive (source code, application, bundle) or',
      zipBrowse: 'Browse files'
    },
    launcherButtons: {
      url: 'Start free audit',
      zip: 'Audit code archive',
      github: 'Audit repository',
      openapi: 'Audit API spec'
    },
    launcherNotes: {
      url: 'Agentless direct inspection · RFC/W3C compliance, SSL, DOM, performance & mobile responsiveness',
      zip: 'In-memory AST inspection · Detection of exposed secrets (.env), dependencies & .patch diffs',
      github: 'Git repository scanning · Branch inspection, commit audit & credentials check',
      openapi: 'Schema validation for REST endpoints, payload models & Bearer authentication'
    },
    footnote:
      'Targeted audit in 15-30s · Enterprise Multi-Page Deep Crawl · Zero AI hallucination · Verified evidence F1 = 1.00',
    liveEvidenceTag: '0% Hallucinations · Hard Evidence',
    showcaseTabs: {
      cockpit: {
        title: '01. Live Chromium Telemetry',
        meta: '13 agents · DOM, Network & Accessibility'
      },
      auth: {
        title: '02. Authenticated Session Crawl',
        meta: 'Auto-signup · JWT & Cookie capture'
      },
      cyber: {
        title: '03. Cyber-Defense Posture (A+)',
        meta: 'OWASP, .env/.git, SourceMaps & CVEs'
      },
      patch: {
        title: '04. Unified .patch & Executive Exports',
        meta: 'Git diff patch · PDF, SARIF & ZIP'
      }
    },
    bentoHeader: {
      eyebrow: 'PRECISION ENGINEERING',
      title: 'Engineered to replace five disconnected tools with one unified architecture.',
      subtitle:
        'No bloated dashboards or theoretical false positives. Every finding is backed by browser evidence and paired with its exact code remediation.'
    },
    bento: {
      auth: {
        tag: 'AUTHENTICATED EXPLORATION',
        title: 'Audit deep inside authenticated user accounts.',
        desc: 'The engine detects registration and login flows, provisions a test account or injects credentials, persists session state (JWT, HTTP-only cookies, localStorage), and audits private dashboards.',
        metric: 'Full coverage before & after login'
      },
      cyber: {
        tag: 'CYBER-DEFENSE & SAST',
        title: 'A+ to F security grading with a native SSRF firewall.',
        desc: 'Non-destructive verification of CSP/HSTS headers, .env/.git exposure, client JS bundle secrets, unauthenticated API replay (401/403), and live OSV.dev CVEs.',
        metric: '100% Precision · 100% Recall on benchmark corpus'
      },
      autonomous: {
        tag: 'ZERO HALLUCINATIONS · DUAL-TIER ARCHITECTURE',
        title: 'No AI guesswork: every vulnerability is mathematically proven.',
        desc: 'Unlike generic LLM chatbots that speculate or hallucinate issues, our 13 agents thoroughly inspect live network traffic, HTTP headers, the DOM, and AST: 15 to 30 seconds for targeted pages/PRs, and exhaustive Deep Crawls for enterprise platforms. F1 = 1.00 with zero false positives.',
        metric: 'F1 = 1.00 · Targeted 15-30s · Enterprise Deep Crawl'
      },
      patch: {
        tag: 'INSTANT REMEDIATION',
        title: 'From finding to unified .patch diff in under 30 seconds.',
        desc: 'Every issue automatically produces a ready-to-apply Git .patch diff alongside an executive PDF report, ZIP evidence bundle, and SARIF 2.1.0 file in EN, FR, or DE.',
        metric: '100% of findings include a verified .patch diff'
      }
    },
    workflowHeader: {
      eyebrow: 'OPERATIONAL FLOW',
      title: 'Three steps. Zero configuration overhead.'
    },
    workflowSteps: [
      {
        num: '01',
        title: 'Target a live URL or upload a source ZIP',
        desc: 'Enter your staging/production domain or upload a repository archive. Select public or authenticated exploration.'
      },
      {
        num: '02',
        title: 'Parallel orchestration of 13 specialized agents',
        desc: 'Watch the live Chromium viewport mirror, the executed checks matrix, and timestamped visual evidence.'
      },
      {
        num: '03',
        title: 'Apply the .patch diff and export executive PDFs',
        desc: 'Download board-ready PDF reports (EN/FR/DE), SARIF 2.1.0 CI/CD artifacts, or copy 1-click remediation prompts.'
      }
    ],
    matrixHeader: {
      eyebrow: 'ARCHITECTURAL COMPARISON',
      title: 'The difference between a passive scanner and an autonomous auditor.',
      subtitle:
        'A factual comparison against legacy toolchains that require stitching together 4 to 5 separate subscriptions.',
      colCapability: 'Technical capability',
      colAua: 'VeliFacts',
      colLegacy: 'Disconnected legacy tools'
    },
    matrixRows: [
      {
        capability: 'Finding reliability & Hallucination risk',
        aua: '0% Hallucinations (RFC/W3C verified hard proofs, F1 = 1.00)',
        legacy: 'High false positive rate or speculative AI guessing'
      },
      {
        capability: 'Speed & Audit Scope',
        aua: '15 to 30 seconds for targeted/PR scans · Enterprise Deep Crawl for large platforms',
        legacy: '30 to 45 minutes (sluggish brute-force scanners)'
      },
      {
        capability: 'Autonomous signup & post-login exploration (/dashboard, /wallet)',
        aua: 'Native (auto-signup, login, cookies/JWT)',
        legacy: 'Stopped at public login screen'
      },
      {
        capability: 'Unified UI/UX, 390px Mobile, Accessibility, SEO, API & SAST',
        aua: '10 modules unified in a single engine',
        legacy: 'Requires 5 separate subscriptions'
      },
      {
        capability: 'Automated unified .patch code diffs for every detected issue',
        aua: '100% of findings include a .patch diff',
        legacy: 'Generic text advice without code'
      },
      {
        capability: 'Live Chromium visual evidence + Passed / Failed check matrix',
        aua: 'Real-time mirror + timestamped captures',
        legacy: 'Raw logs difficult to verify'
      },
      {
        capability: 'External AI token cost per executed audit',
        aua: '$0.00 (deterministic local engine)',
        legacy: 'Variable per-token API billing'
      },
      {
        capability: 'Multilingual Executive PDF, ZIP & SARIF 2.1.0 exports',
        aua: 'English, French & German in 1 click',
        legacy: 'Single-language raw technical output'
      }
    ],
        fleetHeader: {
      eyebrow: 'PARALLEL MULTI-AGENT ARCHITECTURE',
      title: '13 Specialized Autonomous Agents. Zero Guesswork.',
      subtitle:
        'Unlike generic probabilistic LLM chatbots that hallucinate phantom vulnerabilities, VeliFacts dispatches a fleet of 13 deterministic agents. Each agent owns its physical inspection domain and executes in parallel for deep, rigorous coverage in 15 to 30s.',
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
    ],
    closingTitle: 'Ready to verify your platform with surgical precision?',
    closingSubtitle:
      'Create your free workspace in 30 seconds and run your first comprehensive audit on any URL or codebase.',
    closingCta: 'Create free account'
  },
  de: {
    releaseTag: 'Version 6.0 · 0 % Halluzination · 100 % Echte Beweise · High-Velocity Tiefen-Audit',
    headlineLead: 'Software- und Sicherheitsaudit,',
    headlineAccent: 'auf das Wesentliche reduziert.',
    subtitle:
      'Eine autonome Engine ohne Halluzinationen, die öffentliche und authentifizierte Nutzerpfade prüft, HTTP/AST-Sicherheit anhand echter Beweise verifiziert und .patch-Diffs sowie Executive-Berichte auf Deutsch, Französisch und Englisch erstellt.',
    urlPlaceholder: 'https://ihre-plattform.de',
    ctaLaunch: 'Audit starten',
    ctaArchitecture: 'Architektur entdecken',
    launcherTabs: {
      url: 'Webseite',
      zip: 'ZIP-Archiv / Quellcode',
      github: 'GitHub-Repo',
      openapi: 'OpenAPI-Schnittstelle'
    },
    launcherPlaceholders: {
      url: 'https://ihre-plattform.de',
      github: 'https://github.com/organisation/projekt-name',
      openapi: 'https://api.ihre-domain.de/openapi.json',
      zipDrop: 'Ziehen Sie ein .zip-Archiv hierher (Quellcode, App, Bundle) oder',
      zipBrowse: 'Dateien durchsuchen'
    },
    launcherButtons: {
      url: 'Audit starten',
      zip: 'Archiv auditieren',
      github: 'Repo auditieren',
      openapi: 'API auditieren'
    },
    launcherNotes: {
      url: 'Direktes Echtzeit-Audit · RFC/W3C-Konformität, SSL, DOM, Performance & 390px Mobil-Layout',
      zip: 'In-Memory-AST-Prüfung · Erkennung offener Secrets (.env), Abhängigkeiten & .patch-Diffs',
      github: 'Git-Codeüberprüfung · Zweige, Commits und Sicherheitsberechtigungen',
      openapi: 'Schema-Validierung für REST-Endpunkte, JSON-Modelle & Bearer-Authentifizierung'
    },
    footnote:
      'Gezieltes Audit in 15-30s · Enterprise Multi-Page Deep Crawl · Null KI-Halluzination · Verifizierte Nachweise F1 = 1.00',
    liveEvidenceTag: '0 % Halluzination · Echte Beweise',
    showcaseTabs: {
      cockpit: {
        title: '01. Live-Chromium-Telemetrie',
        meta: '13 Agenten · DOM, Netzwerk & Barrierefreiheit'
      },
      auth: {
        title: '02. Authentifizierte Sitzungs-Prüfung',
        meta: 'Auto-Registrierung · JWT- & Cookie-Erfassung'
      },
      cyber: {
        title: '03. Cyber-Defense-Bewertung (A+)',
        meta: 'OWASP, .env/.git, SourceMaps & CVEs'
      },
      patch: {
        title: '04. .patch-Diff & Executive-Exporte',
        meta: 'Git-Patch · PDF, SARIF & ZIP (DE/FR/EN)'
      }
    },
    bentoHeader: {
      eyebrow: 'PRÄZISIONS-ENGINEERING',
      title: 'Entwickelt, um fünf isolierte Tools durch eine einzige Architektur zu ersetzen.',
      subtitle:
        'Keine überladenen Dashboards oder theoretischen Fehlalarme. Jeder Befund wird durch Browser-Beweise belegt und mit seinem exakten Code-Patch geliefert.'
    },
    bento: {
      auth: {
        tag: 'AUTHENTIFIZIERTE EXPLORATION',
        title: 'Prüfen Sie das echte Innere geschützter Benutzerkonten.',
        desc: 'Die Engine erkennt Registrierungs- und Login-Formulare, legt ein Testkonto an oder nutzt Zugangsdaten, speichert die Sitzung (JWT, Cookies, localStorage) und prüft private Dashboards.',
        metric: 'Volle Abdeckung vor & nach dem Login'
      },
      cyber: {
        tag: 'CYBER-DEFENSE & SAST',
        title: 'Sicherheitsnote A+ bis F mit nativer SSRF-Firewall.',
        desc: 'Zerstörungsfreie Prüfung von CSP/HSTS-Headern, .env/.git-Lecks, JS-Bundle-Geheimnissen, ungeschützten API-Endpunkten (401/403) und OSV.dev-CVEs.',
        metric: '100 % Präzision · 100 % Recall im Benchmark'
      },
      autonomous: {
        tag: 'NULL HALLUZINATION · ZWEISTUFIGE ARCHITEKTUR',
        title: 'Keine KI-Erfindungen: Jede Schwachstelle wird mathematisch bewiesen.',
        desc: 'Im Gegensatz zu generischen LLM-Chatbots, die mutmaßen oder halluzinieren, prüfen unsere 13 Agenten Live-Netzwerkverkehr, HTTP-Header, DOM und AST: 15 bis 30 Sekunden für gezielte Seiten/PRs und Deep Crawl für Großsysteme. F1 = 1.00 ohne Fehlalarme.',
        metric: 'F1 = 1.00 · Gezielt 15-30s · Enterprise Deep Crawl'
      },
      patch: {
        tag: 'SOFORTIGE BEHEBUNG',
        title: 'Vom Befund zum fertigen .patch-Diff in unter 30 Sekunden.',
        desc: 'Jedes Problem erzeugt automatisch einen anwendbaren Git-.patch-Diff sowie einen Executive-PDF-Bericht, ein ZIP-Beweispaket und SARIF 2.1.0 auf DE, FR oder EN.',
        metric: '100 % aller Befunde enthalten einen .patch-Diff'
      }
    },
    workflowHeader: {
      eyebrow: 'ABLAUF',
      title: 'Drei Schritte. Kein Konfigurationsaufwand.'
    },
    workflowSteps: [
      {
        num: '01',
        title: 'Live-URL eingeben oder Quellcode-ZIP hochladen',
        desc: 'Geben Sie Ihre Staging-/Produktions-Domain an oder laden Sie Ihr Repository hoch. Wählen Sie öffentlichen oder authentifizierten Modus.'
      },
      {
        num: '02',
        title: 'Parallele Orchestrierung von 13 Spezialagenten',
        desc: 'Verfolgen Sie den Chromium-Live-Spiegel, die Prüfmatrix (Passed/Failed) und hochauflösende Beweisfotos.'
      },
      {
        num: '03',
        title: '.patch anwenden & Executive-PDF exportieren',
        desc: 'Laden Sie Vorstands-PDFs (DE/FR/EN), SARIF 2.1.0 CI/CD-Artefakte herunter oder kopieren Sie den Behebungs-Prompt.'
      }
    ],
    matrixHeader: {
      eyebrow: 'ARCHITEKTUR-VERGLEICH',
      title: 'Der Unterschied zwischen einem passiven Scanner und einem autonomen Auditor.',
      subtitle:
        'Ein sachlicher Vergleich mit herkömmlichen Toolchains aus 4 bis 5 getrennten Abonnements.',
      colCapability: 'Technische Fähigkeit',
      colAua: 'VeliFacts',
      colLegacy: 'Isolierte Einzel-Tools'
    },
    matrixRows: [
      {
        capability: 'Befund-Zuverlässigkeit & Halluzinationsrisiko',
        aua: '0 % Halluzination (verifizierte RFC/W3C-Beweise, F1 = 1.00)',
        legacy: 'Hohe Fehlalarmrate oder spekulative KI-Vermutungen'
      },
      {
        capability: 'Geschwindigkeit & Prüfumfang',
        aua: '15 bis 30 Sekunden für gezielte Scans · Enterprise Deep Crawl für Großplattformen',
        legacy: '30 bis 45 Minuten (schwere Bulldozer-Scanner)'
      },
      {
        capability: 'Automatische Registrierung & Prüfung nach dem Login (/dashboard, /wallet)',
        aua: 'Nativ (Auto-Signup, Login, Cookies/JWT)',
        legacy: 'Stoppt an der öffentlichen Login-Seite'
      },
      {
        capability: 'Vereinte Prüfung: UI/UX, 390px Mobil, Barrierefreiheit, SEO, API & SAST',
        aua: '10 Module in einer einzigen Engine',
        legacy: 'Erfordert 5 separate Abonnements'
      },
      {
        capability: 'Automatische .patch-Code-Diffs für jedes erkannte Problem',
        aua: '100 % der Befunde mit .patch-Diff',
        legacy: 'Nur allgemeiner Hinweis ohne Code'
      },
      {
        capability: 'Visuelle Chromium-Beweise + Passed / Failed Prüfmatrix',
        aua: 'Echtzeit-Spiegel + Beweisfotos',
        legacy: 'Schwer lesbare Rohprotokolle'
      },
      {
        capability: 'Externe KI-Token-Kosten pro ausgeführtem Audit',
        aua: '0,00 € (deterministische lokale Engine)',
        legacy: 'Variable API-Gebühren pro Token'
      },
      {
        capability: 'Mehrsprachige Executive-PDF-, ZIP- & SARIF-2.1.0-Exporte',
        aua: 'Deutsch, Französisch & Englisch mit 1 Klick',
        legacy: 'Einsprachige technische Rohdaten'
      }
    ],
        fleetHeader: {
      eyebrow: 'PARALLELE MULTI-AGENTEN-ARCHITEKTUR',
      title: '13 spezialisierte autonome Agenten. Null Mutmaßungen.',
      subtitle:
        'Im Gegensatz zu probabilistischen LLM-Chatbots, die Phantom-Schwachstellen halluzinieren, setzt VeliFacts eine Flotte von 13 deterministischen Agenten ein. Jeder Agent beherrscht seinen Prüfbereich und arbeitet parallel für gründliche, lückenlose Abdeckung in 15 bis 30s.',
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
    ],
    closingTitle: 'Bereit, Ihre Plattform mit chirurgischer Präzision zu prüfen?',
    closingSubtitle:
      'Erstellen Sie Ihren kostenlosen Workspace in 30 Sekunden und starten Sie Ihr erstes Komplett-Audit.',
    closingCta: 'Kostenloses Konto erstellen'
  }
};

const STANDARDS_TICKER = [
  'Playwright Chromium Headless',
  'OWASP Top 10 Verification',
  'Authenticated Session Crawler',
  'Unified Git .patch Engine',
  'OSV.dev Real-Time CVE Feed',
  'SARIF 2.1.0 CI/CD Standard',
  'WCAG 2.1 AA axe-core',
  '390×844 Mobile Zero-Overflow',
  'Zero-Trust SSRF Firewall',
  'Executive PDF (FR / EN / DE)'
];

export default function HomePage() {
  const { locale, user } = usePlatform();
  const router = useRouter();
  const copy = EDITORIAL_COPY[locale] || EDITORIAL_COPY.en;

  const [agentCategoryFilter, setAgentCategoryFilter] = useState<'all' | 'recon' | 'security' | 'browser' | 'integrity'>('all');
  const displayedAgents = (copy.fleetAgents || []).filter(a => agentCategoryFilter === 'all' || a.category === agentCategoryFilter);

  const [showcaseTab, setShowcaseTab] = useState<ShowcaseTabId>('cockpit');
  const [autoPlayPaused, setAutoPlayPaused] = useState(false);
  const [heroUrl, setHeroUrl] = useState('');
  type LauncherMode = 'url' | 'zip' | 'github' | 'openapi';
  const [launcherMode, setLauncherMode] = useState<LauncherMode>('url');
  const [targetInput, setTargetInput] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  };

  const handleHeroLauncherSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(
          'pending_audit_target',
          JSON.stringify({
            mode: launcherMode,
            target: launcherMode === 'zip' ? (selectedFile ? selectedFile.name : '') : targetInput,
            createdAt: new Date().toISOString()
          })
        );
      } catch {}
    }

    if (user) {
      if (launcherMode === 'zip' || launcherMode === 'github' || launcherMode === 'openapi') {
        router.push('/projects/new');
      } else {
        router.push(targetInput ? `/audits/new?targetUrl=${encodeURIComponent(targetInput)}` : '/dashboard');
      }
    } else {
      router.push('/auth?mode=register');
    }
  };

  // Auto-advance the 4 product showcase tabs every 6.5s unless hovered/interacted
  useEffect(() => {
    if (autoPlayPaused) return;
    const timer = setInterval(() => {
      setShowcaseTab((prev) => {
        const nextIndex = (TAB_ORDER.indexOf(prev) + 1) % TAB_ORDER.length;
        return TAB_ORDER[nextIndex];
      });
    }, 6500);
    return () => clearInterval(timer);
  }, [autoPlayPaused]);

  // Scroll-reveal choreography via IntersectionObserver
  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;
    const elements = Array.from(root.querySelectorAll('.aua-reveal'));
    if (typeof IntersectionObserver === 'undefined') {
      elements.forEach((el) => el.classList.add('aua-reveal-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('aua-reveal-visible');
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const handleCardMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mouse-x', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--mouse-y', `${e.clientY - rect.top}px`);
  };

  const handleHeroQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (user) {
      router.push('/dashboard');
    } else {
      router.push('/auth?mode=register');
    }
  };

  return (
    <div ref={pageRef} className="min-h-screen flex flex-col aua-grid-bg selection:bg-zinc-900 selection:text-white dark:selection:bg-white dark:selection:text-zinc-950">
      <PublicNavbar />

      <main className="flex-1">
        {/* CHAPTER I — ARCHITECTURAL HERO & INTERACTIVE PRODUCT STAGE */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 sm:pt-20 pb-20">
          <div className="max-w-3xl mx-auto text-center">
            {/* Minimalist release pill */}
            <Link
              href="/features"
              className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border border-zinc-200/90 dark:border-white/10 bg-white/80 dark:bg-white/[0.03] backdrop-blur-md text-[12px] font-medium text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-white/25 transition mb-8"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{copy.releaseTag}</span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-400" />
            </Link>

            {/* Swiss Editorial Headline */}
            <h1 className="text-4xl sm:text-6xl lg:text-[64px] font-semibold tracking-[-0.04em] leading-[1.05] text-zinc-950 dark:text-white">
              {copy.headlineLead}{' '}
              <span className="text-zinc-500 dark:text-zinc-400 font-normal">
                {copy.headlineAccent}
              </span>
            </h1>

            {/* Restrained Subtitle */}
            <p className="mt-6 text-base sm:text-[18px] text-zinc-600 dark:text-zinc-400 max-w-2xl mx-auto leading-[1.65] font-normal">
              {copy.subtitle}
            </p>

            {/* Intelligent Multi-Target Audit Launcher */}
            <div className="mt-9 max-w-xl mx-auto space-y-3">
              {/* Segmented Mode Selector */}
              <div className="flex items-center justify-center">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-zinc-200/90 dark:border-white/10 bg-zinc-100/80 dark:bg-white/[0.04] backdrop-blur-md text-[12px]">
                  <button
                    type="button"
                    onClick={() => setLauncherMode('url')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                      launcherMode === 'url'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-2xs font-semibold'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>{copy.launcherTabs.url}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLauncherMode('zip')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                      launcherMode === 'zip'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-2xs font-semibold'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    <FolderArchive className="w-3.5 h-3.5" />
                    <span>{copy.launcherTabs.zip}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLauncherMode('github')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                      launcherMode === 'github'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-2xs font-semibold'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    <FolderGit2 className="w-3.5 h-3.5" />
                    <span>{copy.launcherTabs.github}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLauncherMode('openapi')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                      launcherMode === 'openapi'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-2xs font-semibold'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>{copy.launcherTabs.openapi}</span>
                  </button>
                </div>
              </div>

              {/* Adaptive Command Bar Form */}
              <form
                onSubmit={handleHeroLauncherSubmit}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-1.5 rounded-2xl border border-zinc-200/90 dark:border-white/10 bg-white/90 dark:bg-[#0a0e17]/90 shadow-lg shadow-zinc-950/[0.04] dark:shadow-black/40 backdrop-blur-md transition-all duration-200"
              >
                {launcherMode === 'zip' ? (
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => !selectedFile && fileInputRef.current?.click()}
                    className={`flex-1 min-h-[44px] px-3.5 py-2 flex items-center justify-between gap-3 rounded-xl border border-dashed transition cursor-pointer ${
                      isDragging
                        ? 'border-sky-500 bg-sky-500/10'
                        : selectedFile
                          ? 'border-emerald-500/40 bg-emerald-500/[0.04]'
                          : 'border-zinc-300 dark:border-white/15 hover:border-zinc-400 dark:hover:border-white/25'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".zip,.tar.gz,.tar,.json"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    {selectedFile ? (
                      <div className="flex items-center gap-2.5 truncate">
                        <FolderArchive className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span className="text-xs font-mono font-medium text-zinc-900 dark:text-white truncate">
                          {selectedFile.name}
                        </span>
                        <span className="text-[11px] text-zinc-400 font-mono shrink-0">
                          ({formatFileSize(selectedFile.size)})
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        <UploadCloud className="w-4 h-4 text-zinc-400 shrink-0" />
                        <span className="truncate">{copy.launcherPlaceholders.zipDrop}</span>
                        <span className="font-semibold text-zinc-900 dark:text-white underline underline-offset-2 shrink-0">
                          {copy.launcherPlaceholders.zipBrowse}
                        </span>
                      </div>
                    )}

                    {selectedFile && (
                      <button
                        type="button"
                        aria-label="Remove file"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="w-5 h-5 rounded-full hover:bg-zinc-200 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex-1 flex items-center gap-2.5 px-3.5 py-2">
                    {launcherMode === 'url' && <Globe className="w-4 h-4 text-zinc-400 shrink-0" />}
                    {launcherMode === 'github' && <FolderGit2 className="w-4 h-4 text-zinc-400 shrink-0" />}
                    {launcherMode === 'openapi' && <Code2 className="w-4 h-4 text-zinc-400 shrink-0" />}
                    <input
                      type="text"
                      value={targetInput}
                      onChange={(e) => setTargetInput(e.target.value)}
                      placeholder={
                        launcherMode === 'url'
                          ? copy.launcherPlaceholders.url
                          : launcherMode === 'github'
                            ? copy.launcherPlaceholders.github
                            : copy.launcherPlaceholders.openapi
                      }
                      aria-label="Audit target"
                      className="w-full bg-transparent text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none font-mono"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  data-testid="hero-cta-submit"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-sm font-medium hover:opacity-90 transition flex items-center justify-center gap-2 shrink-0 shadow-sm"
                >
                  <span>
                    {launcherMode === 'url'
                      ? copy.launcherButtons.url
                      : launcherMode === 'zip'
                        ? copy.launcherButtons.zip
                        : launcherMode === 'github'
                          ? copy.launcherButtons.github
                          : copy.launcherButtons.openapi}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {/* Subtle Mode Micro-Notice */}
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 text-center font-normal">
                {launcherMode === 'url' && copy.launcherNotes.url}
                {launcherMode === 'zip' && copy.launcherNotes.zip}
                {launcherMode === 'github' && copy.launcherNotes.github}
                {launcherMode === 'openapi' && copy.launcherNotes.openapi}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[12px] text-zinc-500 dark:text-zinc-400">
              <span>{copy.footnote}</span>
              <Link
                href="/features"
                className="font-medium text-zinc-900 dark:text-zinc-200 underline underline-offset-4 hover:opacity-80 transition"
              >
                {copy.ctaArchitecture}
              </Link>
            </div>
          </div>

          {/* Interactive 4-Mode Product Stage */}
          <div
            data-testid="hero-interactive-showcase"
            onMouseEnter={() => setAutoPlayPaused(true)}
            onMouseLeave={() => setAutoPlayPaused(false)}
            className="mt-14 rounded-2xl border border-zinc-200/90 dark:border-white/[0.09] bg-[#070a12] text-zinc-100 shadow-[0_32px_80px_-20px_rgba(0,0,0,0.35)] dark:shadow-[0_36px_90px_-20px_rgba(0,0,0,0.85)] overflow-hidden"
          >
            {/* Minimalist Browser / Engine Chrome */}
            <div className="px-4 sm:px-6 py-3.5 bg-[#0b101b] border-b border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
                <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
                <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
                <div className="ml-2 px-3 py-1 rounded-md bg-white/[0.04] border border-white/[0.06] text-[11px] font-mono text-zinc-300 flex items-center gap-2">
                  <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span className="truncate">engine://chromium-worker-01 · target: production-app.io</span>
                </div>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-mono text-zinc-400">
                <span className="inline-flex items-center gap-1.5 text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  13/13 AGENTS ACTIVE
                </span>
                <span className="hidden sm:inline text-zinc-600">|</span>
                <span className="hidden sm:inline text-sky-400 font-semibold">{copy.liveEvidenceTag}</span>
                <span className="hidden sm:inline text-zinc-600">|</span>
                <span className="hidden sm:inline text-zinc-300">F1 = 1.00</span>
              </div>
            </div>

            {/* 4-Mode Interactive Selector Bar with Auto-Progress Hairline */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-b border-white/[0.07] bg-[#090d16]">
              {(
                [
                  { id: 'cockpit', icon: Terminal },
                  { id: 'auth', icon: KeyRound },
                  { id: 'cyber', icon: ShieldCheck },
                  { id: 'patch', icon: Code2 }
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = showcaseTab === tab.id;
                const info = copy.showcaseTabs[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`showcase-tab-${tab.id}`}
                    onClick={() => {
                      setShowcaseTab(tab.id);
                      setAutoPlayPaused(true);
                    }}
                    className={`relative text-left px-5 py-4 transition-colors border-b sm:border-b-0 sm:border-r border-white/[0.06] last:border-r-0 ${
                      active ? 'bg-white/[0.04]' : 'hover:bg-white/[0.02] opacity-65 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-semibold text-white">
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-sky-400' : 'text-zinc-500'}`} />
                      <span className="truncate">{info.title}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-400 truncate">{info.meta}</p>
                    {active && (
                      <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-white/10 overflow-hidden">
                        <div
                          key={`${tab.id}-${autoPlayPaused ? 'paused' : 'play'}`}
                          className={`h-full bg-sky-400 ${autoPlayPaused ? 'w-full' : 'aua-tab-progress'}`}
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Stage Viewport Content */}
            <div className="p-5 sm:p-8 bg-[#070a12] min-h-[340px] flex flex-col justify-between">
              {showcaseTab === 'cockpit' && (
                <div key="cockpit" className="aua-stage-panel grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-7 rounded-xl border border-white/[0.08] bg-[#0b101d] p-5 relative overflow-hidden flex flex-col justify-between">
                    <div className="aua-scanline pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-sky-500/10 via-sky-400/5 to-transparent" />
                    <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 pb-3 border-b border-white/[0.06]">
                      <span>VIEWPORT MIRROR · 1440×900 & 390×844</span>
                      <span className="text-emerald-400">DOM + HAR CAPTURED</span>
                    </div>
                    <div className="my-4 grid grid-cols-3 gap-3">
                      <div className="p-3.5 rounded-lg bg-white/[0.02] border border-white/[0.06]">
                        <div className="text-[10px] font-mono text-zinc-400 uppercase">Functionality</div>
                        <div className="text-2xl font-semibold text-white mt-1">92<span className="text-xs text-zinc-500">/100</span></div>
                        <div className="text-[11px] text-emerald-400 mt-1">18 routes verified</div>
                      </div>
                      <div className="p-3.5 rounded-lg bg-white/[0.02] border border-white/[0.06]">
                        <div className="text-[10px] font-mono text-zinc-400 uppercase">Security Posture</div>
                        <div className="text-2xl font-semibold text-emerald-400 mt-1">A+</div>
                        <div className="text-[11px] text-zinc-400 mt-1">Zero critical leaks</div>
                      </div>
                      <div className="p-3.5 rounded-lg bg-white/[0.02] border border-white/[0.06]">
                        <div className="text-[10px] font-mono text-zinc-400 uppercase">Mobile 390px</div>
                        <div className="text-2xl font-semibold text-white mt-1">0px</div>
                        <div className="text-[11px] text-sky-400 mt-1">Horizontal overflow</div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 pt-3 border-t border-white/[0.06]">
                      <span>Checks executed: 16/16 deterministic rules</span>
                      <span className="text-zinc-200">Evidence: 6 PNGs</span>
                    </div>
                  </div>

                  <div className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-[#0b101d] p-5 font-mono text-xs flex flex-col justify-between">
                    <div className="text-[11px] text-zinc-400 pb-3 border-b border-white/[0.06] flex items-center justify-between">
                      <span>AGENT TELEMETRY STREAM</span>
                      <Activity className="w-3.5 h-3.5 text-sky-400" />
                    </div>
                    <div className="space-y-2.5 my-3 text-[11px] leading-relaxed">
                      <div className="text-emerald-400">✓ [crawler] Discovered 18 routes + 4 forms</div>
                      <div className="text-emerald-400">✓ [mobile-390] Viewport overflow delta: 0px</div>
                      <div className="text-amber-300">! [sec-headers] SEC_MISSING_CSP on /checkout</div>
                      <div className="text-emerald-400">✓ [api-replay] Protected /api/v1/orders → 401</div>
                      <div className="text-sky-300">✓ [patch-engine] Generated unified .patch diffs</div>
                    </div>
                    <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-zinc-400">
                      <span>Duration: 11.4s</span>
                      <span className="text-emerald-400">Token cost: $0.00</span>
                    </div>
                  </div>
                </div>
              )}

              {showcaseTab === 'auth' && (
                <div key="auth" className="aua-stage-panel grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 rounded-xl border border-white/[0.08] bg-[#0b101d] p-5 font-mono text-xs space-y-3">
                    <div className="flex items-center justify-between text-[11px] text-zinc-400 pb-3 border-b border-white/[0.06]">
                      <span>AUTHENTICATED SESSION ORCHESTRATOR</span>
                      <span className="text-emerald-400">SESSION PERSISTED</span>
                    </div>
                    <div className="p-3 rounded-lg bg-white/[0.02] border border-white/[0.06] text-[11px]">
                      <div className="text-zinc-400">Step 1 · Form Discovery & Account Provisioning</div>
                      <div className="text-white mt-1">POST /register → qa-audit-bot@isolated.local (HTTP 201)</div>
                    </div>
                    <div className="p-3 rounded-lg bg-white/[0.02] border border-white/[0.06] text-[11px]">
                      <div className="text-zinc-400">Step 2 · Credential Handshake & Token Capture</div>
                      <div className="text-emerald-400 mt-1">Captured HttpOnly Cookie + Bearer JWT in storageState</div>
                    </div>
                    <div className="p-3 rounded-lg bg-white/[0.02] border border-white/[0.06] text-[11px]">
                      <div className="text-zinc-400">Step 3 · Deep Authenticated Route Exploration</div>
                      <div className="text-sky-300 mt-1">Audited /dashboard, /wallet, /settings/billing, /admin</div>
                    </div>
                  </div>

                  <div className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-[#0b101d] p-5 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-widest text-sky-400">
                        4 Auth Modes Supported
                      </span>
                      <h3 className="text-base font-semibold text-white mt-1">
                        Full visibility behind login walls
                      </h3>
                      <ul className="mt-4 space-y-2.5 text-xs text-zinc-300">
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>Auto-Register & Sign-In (`register_and_login`)</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>Dedicated Test Account (`login_with_credentials`)</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>Bearer JWT / Session Cookie Injection (`session_token_headers`)</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>Automatic OTP / Captcha Blocker Detection</span>
                        </li>
                      </ul>
                    </div>
                    <div className="mt-4 pt-3 border-t border-white/[0.06] text-[11px] font-mono text-zinc-400">
                      100% isolated browser context per audit
                    </div>
                  </div>
                </div>
              )}

              {showcaseTab === 'cyber' && (
                <div key="cyber" className="aua-stage-panel grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-4 rounded-xl border border-white/[0.08] bg-[#0b101d] p-5 flex flex-col justify-between">
                    <div className="text-[11px] font-mono text-zinc-400">CYBER-DEFENSE RATING</div>
                    <div className="my-4 flex items-baseline gap-4">
                      <span className="text-5xl font-semibold tracking-tight text-emerald-400">A+</span>
                      <div className="text-xs text-zinc-400">
                        <div className="text-white font-medium">96 / 100 Posture</div>
                        <div>SSRF Firewall Active</div>
                      </div>
                    </div>
                    <div className="text-[11px] font-mono text-zinc-400 pt-3 border-t border-white/[0.06]">
                      RFC 1918 & Cloud Metadata Blocked
                    </div>
                  </div>

                  <div className="lg:col-span-8 rounded-xl border border-white/[0.08] bg-[#0b101d] p-5 font-mono text-xs">
                    <div className="text-[11px] text-zinc-400 pb-3 border-b border-white/[0.06] flex items-center justify-between">
                      <span>EXECUTED SECURITY & SAST MATRIX</span>
                      <span className="text-emerald-400">NON-DESTRUCTIVE</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3.5 text-[11px]">
                      <div className="p-2.5 rounded bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
                        <span>/.env & /.git/HEAD Exposure</span>
                        <span className="text-emerald-400">PASSED</span>
                      </div>
                      <div className="p-2.5 rounded bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
                        <span>JS Bundle Secrets & .js.map</span>
                        <span className="text-emerald-400">PASSED</span>
                      </div>
                      <div className="p-2.5 rounded bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
                        <span>Unauthenticated API Replay</span>
                        <span className="text-emerald-400">PASSED (401)</span>
                      </div>
                      <div className="p-2.5 rounded bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
                        <span>OSV.dev Dependency CVEs</span>
                        <span className="text-emerald-400">0 VULNS</span>
                      </div>
                      <div className="p-2.5 rounded bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
                        <span>AST SQLi & eval() Sinks</span>
                        <span className="text-emerald-400">PASSED</span>
                      </div>
                      <div className="p-2.5 rounded bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
                        <span>CSP / HSTS / X-Frame Policy</span>
                        <span className="text-amber-300">1 PATCH READY</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {showcaseTab === 'patch' && (
                <div key="patch" className="aua-stage-panel grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 rounded-xl border border-white/[0.08] bg-[#0b101d] p-5 font-mono text-[11px] leading-relaxed">
                    <div className="flex items-center justify-between text-zinc-400 pb-3 border-b border-white/[0.06] mb-3">
                      <span>UNIFIED GIT DIFF · SEC_MISSING_CSP.patch</span>
                      <span className="text-emerald-400">100% FINDINGS COVERED</span>
                    </div>
                    <div className="text-zinc-500">--- a/apps/api/src/app.ts</div>
                    <div className="text-zinc-500">+++ b/apps/api/src/app.ts</div>
                    <div className="text-sky-400">@@ -18,4 +18,9 @@ export function configureSecurityHeaders(res) &#123;</div>
                    <div className="text-rose-400">-  // Missing strict Content-Security-Policy header</div>
                    <div className="text-emerald-400">+  res.setHeader(</div>
                    <div className="text-emerald-400">+    &apos;Content-Security-Policy&apos;,</div>
                    <div className="text-emerald-400">+    &quot;default-src &apos;self&apos;; frame-ancestors &apos;none&apos;; object-src &apos;none&apos;&quot;</div>
                    <div className="text-emerald-400">+  );</div>
                  </div>

                  <div className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-[#0b101d] p-5 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-widest text-sky-400">
                        Executive & CI/CD Deliverables
                      </span>
                      <h3 className="text-base font-semibold text-white mt-1">
                        Instant Exports in FR · EN · DE
                      </h3>
                      <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                        <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.06] flex items-center gap-2">
                          <FileCheck2 className="w-4 h-4 text-sky-400 shrink-0" />
                          <span>Executive PDF</span>
                        </div>
                        <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.06] flex items-center gap-2">
                          <Code2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span>SARIF 2.1.0</span>
                        </div>
                        <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.06] flex items-center gap-2">
                          <Terminal className="w-4 h-4 text-amber-300 shrink-0" />
                          <span>1-Click AI Prompt</span>
                        </div>
                        <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.06] flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-purple-400 shrink-0" />
                          <span>Signed ZIP Bundle</span>
                        </div>
                      </div>
                    </div>
                    <div className="mt-4 pt-3 border-t border-white/[0.06] text-[11px] font-mono text-zinc-400">
                      Ready for GitHub Code Scanning & GitLab SAST
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* INFINITE ENGINEERING TELEMETRY TICKER */}
        <div className="border-y border-zinc-200/80 dark:border-white/[0.06] bg-white/50 dark:bg-white/[0.01] py-4 overflow-hidden">
          <div className="aua-marquee-track items-center gap-10">
            {[...STANDARDS_TICKER, ...STANDARDS_TICKER].map((item, idx) => (
              <div
                key={idx}
                className="flex items-center gap-3 text-[12px] font-mono text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 dark:bg-zinc-600" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

                {/* CHAPTER II — THE 13 AUTONOMOUS SPECIALIZED AGENTS FLEET */}
        <section
          id="agents-fleet"
          data-testid="autonomous-agents-fleet-section"
          className="border-t border-zinc-200/80 dark:border-white/[0.06] bg-gradient-to-b from-zinc-50/70 via-white to-zinc-50/50 dark:from-[#070b13] dark:via-[#090e18] dark:to-[#070b13] py-24 sm:py-32"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 aua-reveal">
              <div className="max-w-3xl">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 dark:bg-sky-400/10 text-sky-700 dark:text-sky-300 border border-sky-500/20 text-[11px] font-mono uppercase tracking-[0.15em] mb-4">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-ping" />
                  {copy.fleetHeader?.eyebrow || 'PARALLEL MULTI-AGENT ARCHITECTURE'}
                </div>
                <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white leading-tight">
                  {copy.fleetHeader?.title || '13 Specialized Autonomous Agents. Zero Guesswork.'}
                </h2>
                <p className="mt-4 text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {copy.fleetHeader?.subtitle || 'Unlike generic black-box LLMs that hallucinate, VeliFacts dispatches a fleet of deterministic parallel workers. Each agent owns a dedicated diagnostic domain and executes in parallel in < 2 seconds.'}
                </p>
              </div>

              {/* Status Pill */}
              <div className="shrink-0 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-zinc-200/80 dark:border-white/[0.08] shadow-sm">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
                <div className="text-xs">
                  <div className="font-semibold text-zinc-900 dark:text-white font-mono">13/13 PARALLEL WORKERS</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Zero-Hallucination Pipeline · F1=1.00</div>
                </div>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="mt-10 flex flex-wrap gap-2 pt-6 border-t border-zinc-200/80 dark:border-white/[0.06]">
              {[
                { id: 'all', label: copy.fleetHeader?.filterAll || 'All 13 agents', count: 13 },
                { id: 'recon', label: locale === 'fr' ? 'Reconnaissance & Réseau' : locale === 'de' ? 'Erkundung & Netzwerk' : 'Recon & Network', count: 3 },
                { id: 'security', label: locale === 'fr' ? 'Sécurité OWASP & AST' : locale === 'de' ? 'OWASP-Sicherheit & AST' : 'OWASP Security & AST', count: 3 },
                { id: 'browser', label: locale === 'fr' ? 'Navigateur Chromium & Mobile' : locale === 'de' ? 'Chromium-Browser & Mobil' : 'Chromium Browser & Mobile', count: 3 },
                { id: 'integrity', label: locale === 'fr' ? 'Zéro-Hallucination & Patchs' : locale === 'de' ? 'Zero-Halluzination & Patches' : 'Zero-Hallucination & Patches', count: 4 }
              ].map((tab) => {
                const active = agentCategoryFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAgentCategoryFilter(tab.id as any)}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      active
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-sm'
                        : 'bg-white dark:bg-white/[0.03] text-zinc-600 dark:text-zinc-400 border border-zinc-200/80 dark:border-white/[0.06] hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      active ? 'bg-white/20 dark:bg-black/20 text-white dark:text-zinc-950' : 'bg-zinc-100 dark:bg-white/[0.06] text-zinc-500 dark:text-zinc-400'
                    }`}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 13-Agent Interactive Grid */}
            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {displayedAgents.map((ag) => (
                <div
                  key={ag.num}
                  className="group relative rounded-2xl bg-white dark:bg-[#0b101d] border border-zinc-200/90 dark:border-white/[0.08] p-6 shadow-sm hover:shadow-md transition-all duration-200 hover:border-sky-500/40 dark:hover:border-sky-400/30 flex flex-col justify-between"
                >
                  <div>
                    {/* Top Agent Metadata Row */}
                    <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-zinc-100 dark:border-white/[0.06]">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-sky-600 dark:text-sky-400">
                          AGENT {ag.num}
                        </span>
                        <span className="text-zinc-300 dark:text-zinc-700">·</span>
                        <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 uppercase">
                          {ag.categoryLabel}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-white/[0.05] text-[10px] font-mono font-semibold text-zinc-600 dark:text-zinc-300">
                        {ag.latency}
                      </span>
                    </div>

                    {/* Agent Name & Smart Role */}
                    <h3 className="text-base font-semibold text-zinc-950 dark:text-white tracking-[-0.01em] group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                      {ag.name}
                    </h3>
                    <div className="mt-1 text-xs font-medium text-sky-700 dark:text-sky-300">
                      {ag.role}
                    </div>

                    {/* What it does so cleverly */}
                    <p className="mt-3 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {ag.desc}
                    </p>
                  </div>

                  {/* Physical Evidence Chip Footer */}
                  <div className="mt-5 pt-3.5 border-t border-zinc-100 dark:border-white/[0.06] flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 truncate max-w-[85%] font-mono">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span className="truncate">{ag.evidence}</span>
                    </div>
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold shrink-0">✓</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Callout Banner */}
            <div className="mt-10 p-5 rounded-2xl bg-sky-500/[0.04] dark:bg-sky-400/[0.02] border border-sky-500/15 dark:border-sky-400/10 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-sky-500/10 dark:bg-sky-400/10 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0 font-bold">
                  ⚡
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  <strong className="text-zinc-900 dark:text-white">{locale === 'fr' ? 'Orchestration déterministe sans appel d\'API LLM externe :' : locale === 'de' ? 'Deterministische Orchestrierung ohne externe LLM-API-Aufrufe:' : 'Deterministic orchestration without external LLM API dependencies:'}</strong> {locale === 'fr' ? 'Les 13 agents exécutent des sondes physiques en parallèle en RAM. Aucun risque d\'hallucination, 0,00 € de coût de jetons, et audit approfondi complet en 15 à 30 secondes.' : locale === 'de' ? 'Die 13 Agenten führen physische Sonden parallel im RAM aus. Kein Halluzinationsrisiko, 0,00 € Token-Kosten und gründliche Gesamtanalyse in 15 bis 30 Sekunden.' : 'All 13 agents execute physical probes in parallel in RAM. Zero hallucination risk, $0.00 token overhead, and full deep diagnostic completed in 15 to 30 seconds.'}
                </p>
              </div>
              <Link
                href="/features"
                className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300"
              >
                <span>{locale === 'fr' ? 'Voir l’architecture technique' : locale === 'de' ? 'Technische Architektur ansehen' : 'Explore technical architecture'}</span>
                <span>→</span>
              </Link>
            </div>
          </div>
        </section>

        {/* CHAPTER III — ASYMMETRIC ARCHITECTURAL BENTO GRID ("LESS IS MORE") */}
        <section
          data-testid="commercial-bento-grid"
          className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-24 sm:py-32"
        >
          <div className="max-w-3xl aua-reveal">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
              {copy.bentoHeader.eyebrow}
            </div>
            <h2 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white leading-tight">
              {copy.bentoHeader.title}
            </h2>
            <p className="mt-4 text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {copy.bentoHeader.subtitle}
            </p>
          </div>

          <div className="mt-14 grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Card 1 — 7 cols: Authenticated Exploration */}
            <article
              onMouseMove={handleCardMouseMove}
              className="lg:col-span-7 aua-spotlight-card p-7 sm:p-9 flex flex-col justify-between aua-reveal"
            >
              <div>
                <div className="text-[11px] font-mono uppercase tracking-widest text-zinc-400">
                  {copy.bento.auth.tag}
                </div>
                <h3 className="mt-2.5 text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">
                  {copy.bento.auth.title}
                </h3>
                <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {copy.bento.auth.desc}
                </p>
              </div>

              {/* Minimalist architectural flow diagram */}
              <div className="mt-8 pt-6 border-t border-zinc-200/80 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <span className="px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-white/[0.05] text-zinc-800 dark:text-zinc-200">
                    /register
                  </span>
                  <span className="text-zinc-400">→</span>
                  <span className="px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-white/[0.05] text-zinc-800 dark:text-zinc-200">
                    JWT / Cookie
                  </span>
                  <span className="text-zinc-400">→</span>
                  <span className="px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                    /dashboard ✓
                  </span>
                </div>
                <span className="text-xs font-medium text-zinc-900 dark:text-zinc-200">
                  {copy.bento.auth.metric}
                </span>
              </div>
            </article>

            {/* Card 2 — 5 cols: Cyber-Defense & SAST */}
            <article
              onMouseMove={handleCardMouseMove}
              className="lg:col-span-5 aua-spotlight-card p-7 sm:p-9 flex flex-col justify-between aua-reveal aua-delay-1"
            >
              <div>
                <div className="text-[11px] font-mono uppercase tracking-widest text-zinc-400">
                  {copy.bento.cyber.tag}
                </div>
                <h3 className="mt-2.5 text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">
                  {copy.bento.cyber.title}
                </h3>
                <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {copy.bento.cyber.desc}
                </p>
              </div>

              <div className="mt-8 pt-6 border-t border-zinc-200/80 dark:border-white/[0.07] flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  {copy.bento.cyber.metric}
                </span>
              </div>
            </article>

            {/* Card 3 — 5 cols: 100% Autonomous ($0 Token Cost) */}
            <article
              onMouseMove={handleCardMouseMove}
              className="lg:col-span-5 aua-spotlight-card p-7 sm:p-9 flex flex-col justify-between aua-reveal"
            >
              <div>
                <div className="text-[11px] font-mono uppercase tracking-widest text-zinc-400">
                  {copy.bento.autonomous.tag}
                </div>
                <h3 className="mt-2.5 text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">
                  {copy.bento.autonomous.title}
                </h3>
                <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {copy.bento.autonomous.desc}
                </p>
              </div>

              <div className="mt-8 pt-6 border-t border-zinc-200/80 dark:border-white/[0.07] flex items-center justify-between">
                <span className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white font-mono">
                  $0.00
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {copy.bento.autonomous.metric}
                </span>
              </div>
            </article>

            {/* Card 4 — 7 cols: Unified .patch & Trilingual Exports */}
            <article
              onMouseMove={handleCardMouseMove}
              className="lg:col-span-7 aua-spotlight-card p-7 sm:p-9 flex flex-col justify-between aua-reveal aua-delay-1"
            >
              <div>
                <div className="text-[11px] font-mono uppercase tracking-widest text-zinc-400">
                  {copy.bento.patch.tag}
                </div>
                <h3 className="mt-2.5 text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">
                  {copy.bento.patch.title}
                </h3>
                <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {copy.bento.patch.desc}
                </p>
              </div>

              <div className="mt-8 pt-6 border-t border-zinc-200/80 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className="px-2.5 py-1 rounded-md bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 font-semibold">
                    .patch
                  </span>
                  <span className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300">
                    PDF (FR/EN/DE)
                  </span>
                  <span className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300">
                    SARIF 2.1.0
                  </span>
                </div>
                <span className="text-xs font-medium text-zinc-900 dark:text-zinc-200">
                  {copy.bento.patch.metric}
                </span>
              </div>
            </article>
          </div>
        </section>

        {/* CHAPTER IV — 3-STEP ARCHITECTURAL FLOW */}
        <section className="border-y border-zinc-200/80 dark:border-white/[0.06] bg-white/60 dark:bg-white/[0.01] py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl aua-reveal">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                {copy.workflowHeader.eyebrow}
              </div>
              <h2 className="mt-2.5 text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white">
                {copy.workflowHeader.title}
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-8">
              {copy.workflowSteps.map((step, idx) => (
                <div
                  key={step.num}
                  className={`aua-reveal aua-delay-${idx + 1} pt-6 border-t border-zinc-200 dark:border-white/10`}
                >
                  <div className="text-xs font-mono text-zinc-400">{step.num}</div>
                  <h3 className="mt-3 text-lg font-semibold text-zinc-950 dark:text-white tracking-[-0.015em]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CHAPTER IV — EXECUTIVE COMPARISON MATRIX */}
        <section
          data-testid="comparison-matrix-section"
          className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-24 sm:py-32"
        >
          <div className="max-w-3xl aua-reveal">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
              {copy.matrixHeader.eyebrow}
            </div>
            <h2 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white leading-tight">
              {copy.matrixHeader.title}
            </h2>
            <p className="mt-3 text-base text-zinc-600 dark:text-zinc-400">
              {copy.matrixHeader.subtitle}
            </p>
          </div>

          <div className="mt-12 aua-card overflow-hidden aua-reveal">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200/90 dark:border-white/[0.08] text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <th className="py-4 px-5 sm:px-7">{copy.matrixHeader.colCapability}</th>
                    <th className="py-4 px-5 sm:px-7 text-zinc-950 dark:text-white font-semibold">
                      {copy.matrixHeader.colAua}
                    </th>
                    <th className="py-4 px-5 sm:px-7">{copy.matrixHeader.colLegacy}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-white/[0.06] text-sm">
                  {copy.matrixRows.map((row, idx) => (
                    <tr
                      key={idx}
                      className="hover:bg-zinc-100/50 dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-4 px-5 sm:px-7 font-medium text-zinc-900 dark:text-zinc-200">
                        {row.capability}
                      </td>
                      <td className="py-4 px-5 sm:px-7 font-medium text-zinc-950 dark:text-white">
                        <span className="inline-flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span>{row.aua}</span>
                        </span>
                      </td>
                      <td className="py-4 px-5 sm:px-7 text-zinc-500 dark:text-zinc-400">
                        <span className="inline-flex items-center gap-2">
                          <Minus className="w-4 h-4 text-zinc-400 shrink-0" />
                          <span>{row.legacy}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Minimalist High-Contrast Executive Conversion Block */}
          <div className="mt-24 rounded-2xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 p-8 sm:p-14 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 aua-reveal">
            <div className="max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] leading-tight">
                {copy.closingTitle}
              </h2>
              <p className="mt-3 text-sm sm:text-base text-zinc-400 dark:text-zinc-600 leading-relaxed">
                {copy.closingSubtitle}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto shrink-0">
              <Link
                href={user ? '/dashboard' : '/auth?mode=register'}
                className="min-h-[48px] px-7 py-3.5 rounded-xl bg-white text-zinc-950 dark:bg-zinc-950 dark:text-white font-semibold text-sm hover:opacity-90 transition flex items-center justify-center gap-2"
              >
                <span>{copy.closingCta}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/pricing"
                className="min-h-[48px] px-6 py-3.5 rounded-xl border border-white/15 dark:border-zinc-300 text-sm font-medium hover:bg-white/10 dark:hover:bg-zinc-100 transition flex items-center justify-center"
              >
                {locale === 'fr' ? 'Voir les tarifs' : locale === 'de' ? 'Preise ansehen' : 'View pricing'}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200/80 dark:border-white/[0.06] py-10 text-xs text-zinc-500 dark:text-zinc-400">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <VeliFactsLogo size="xs" showBadge={false} />
            <span>· © {new Date().getFullYear()}</span>
          </div>
          <div className="flex items-center gap-6">
            <Link href="/features" className="hover:text-zinc-900 dark:hover:text-white transition">
              Features
            </Link>
            <Link href="/pricing" className="hover:text-zinc-900 dark:hover:text-white transition">
              Pricing
            </Link>
            <Link href="/help" className="hover:text-zinc-900 dark:hover:text-white transition">
              Documentation
            </Link>
            <Link href="/auth" className="hover:text-zinc-900 dark:hover:text-white transition">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

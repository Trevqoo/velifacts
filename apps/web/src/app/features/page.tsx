'use client';

import React from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Lock
} from 'lucide-react';
import { AUDIT_MODULES, AUDIT_PILLARS, type SupportedLocale } from '@aua/shared';
import { PublicNavbar } from '../../components/PublicNavbar';
import { VeliFactsLogo } from '../../components/VeliFactsLogo';
import { usePlatform } from '../../context/PlatformContext';

const FEATURES_LOCALIZED: Record<
  SupportedLocale,
  {
    badge: string;
    subtitle: string;
    pillarsSectionTitle: string;
    modulesSectionTitle: string;
    agentsSectionTitle: string;
    agentsSectionSubtitle: string;
    securityVaultBadge: string;
    securityVaultTitle: string;
    securityVaultItems: string[];
    agents: Array<{ num: string; name: string; desc: string }>;
  }
> = {
  fr: {
    badge: 'ARCHITECTURE TECHNIQUE & AUDIT SANS HALLUCINATION V6',
    subtitle:
      'Une architecture autonome chirurgicale garantissant 0 % d’hallucination et 100 % de preuves réelles en 15 à 30 secondes : navigateur Chromium, analyse AST, contrôle passif DAST et génération automatique de correctifs .patch.',
    pillarsSectionTitle: 'Les 3 Grands Piliers Universels de Notation',
    modulesSectionTitle: '10 Modules d’Audit Spécialisés & Complémentaires',
    agentsSectionTitle: 'Pipeline d’Orchestration des 13 Agents Autonomes',
    agentsSectionSubtitle:
      'Chaque audit mobilise 13 agents spécialisés qui croisent leurs preuves HTTP, DOM, code source et captures d’écran avant de confirmer un constat (F1 = 1.00).',
    securityVaultBadge: 'AUTO-PROTECTION & ARCHITECTURE ZERO-TRUST',
    securityVaultTitle: 'Sécurité de Niveau Bancaire & Preuves Déterministes',
    securityVaultItems: [
      'Preuves déterministes certifiées RFC/W3C : chaque faille est appuyée par une preuve physique (en-tête, DOM, AST) éliminant tout faux positif.',
      'Pare-feu SSRF temps réel attaché à chaque contexte Chromium (blocage RFC1918, localhost et métadonnées cloud 169.254.169.254).',
      'Coffre-fort Smart Test Access chiffré en AES-256-GCM avec rotation et révocation instantanée.',
      'Authentification multi-facteurs TOTP (RFC 6238), contrôle d’accès RBAC (Owner, Admin, Auditor, Developer, Viewer) et isolation multi-tenant.',
      'Protection Anti-Zip-Slip et Anti-Zip-Bomb lors de l’inspection d’archives de code source.'
    ],
    agents: [
      {
        num: '01',
        name: 'Agent Découverte & Cartographie',
        desc: 'Empreinte technologique HTTP/DOM, extraction robots.txt, sitemap.xml, security.txt et arbre des fichiers ZIP/Git.'
      },
      {
        num: '02',
        name: 'Agent Cyber-Défense & En-têtes',
        desc: 'CSP (et détection unsafe-inline), HSTS, XFO, XCTO, CORS, cookies, sonde /.env & /.git/HEAD, bundles JS, SourceMaps .js.map et CVE OSV.dev.'
      },
      {
        num: '03',
        name: 'Agent Analyse Statique du Code (SAST)',
        desc: 'Détection multi-lignes des injections SQL, eval/innerHTML, cryptographie faible (MD5/SHA1/Math.random) et blocs catch silencieux.'
      },
      {
        num: '04',
        name: 'Agent Parcours Fonctionnels & Authentification',
        desc: 'Création autonome de compte test (wizards de 2 à 6 étapes), connexion auto, exploration des dossiers privés, clic sur les boutons morts et intégrité du texte (NaN €).'
      },
      {
        num: '05',
        name: 'Agent Performance & Core Vitals',
        desc: 'Mesure réelle dans Chromium des temps TTFB, First Contentful Paint (FCP), DOMContentLoaded, Load complet et poids réseau.'
      },
      {
        num: '06',
        name: 'Agent Compatibilité Mobile (390×844)',
        desc: 'Émulation smartphone dédiée, détection des débordements horizontaux, balise viewport et dimensionnement tactile (44×44 px).'
      },
      {
        num: '07',
        name: 'Agent UX, Accessibilité WCAG & SEO',
        desc: 'Audit @axe-core/playwright WCAG 2.1 Niveau A/AA, hiérarchie sémantique des titres, labels de formulaires et métadonnées SEO.'
      },
      {
        num: '08',
        name: 'Agent API, Flux Réseau & Rejeu AuthZ',
        desc: 'Validation OpenAPI, observation des appels JSON en direct, détection de fuites de secrets et rejeu sans authentification des routes privées.'
      },
      {
        num: '09',
        name: 'Agent Infrastructure & Résilience',
        desc: 'Hygiène des bannières serveur, politiques Cache-Control et vérification des Dockerfiles (utilisateur non-root, tags épinglés).'
      },
      {
        num: '10',
        name: 'Agent Comparaison & Non-Régression',
        desc: 'Calcul différentiel par empreinte SHA-256 face à un audit de référence (Nouveaux constats, Résolus, Persistants, Delta de score).'
      },
      {
        num: '11',
        name: 'Agent de Contre-Vérification Indépendante',
        desc: 'Dédoublonnage et contre-vérification secondaire pour séparer avec certitude les constats CONFIRMÉS des constats SUSPECTÉS.'
      },
      {
        num: '12',
        name: 'Agent Générateur de Correctifs (.patch)',
        desc: 'Génération universelle de diffs unifiés .patch (100 % des constats) et préparation des Prompts IA 1-Clic pour Cursor / Claude.'
      },
      {
        num: '13',
        name: 'Agent Dossier Exécutif & Exports Trilingues',
        desc: 'Compilation de la matrice des 14+ contrôles vérifiés et export à la demande en PDF Exécutif, JSON, SARIF 2.1.0, ZIP et .patch (FR/EN/DE).'
      }
    ]
  },
  en: {
    badge: 'V6 TECHNICAL ARCHITECTURE & ZERO-HALLUCINATION AUDITING',
    subtitle:
      'A surgical autonomous architecture ensuring 0% hallucinations and 100% hard evidence in 15 to 30 seconds: real Chromium execution, AST static analysis, non-destructive DAST, and automated .patch generation.',
    pillarsSectionTitle: 'The 3 Universal Scoring Pillars',
    modulesSectionTitle: '10 Specialized & Complementary Audit Modules',
    agentsSectionTitle: '13-Agent Autonomous Orchestration Pipeline',
    agentsSectionSubtitle:
      'Every audit coordinates 13 specialized agents that cross-verify HTTP, DOM, source code, and screenshot evidence before confirming any finding (F1 = 1.00).',
    securityVaultBadge: 'SELF-DEFENSE & ZERO-TRUST ARCHITECTURE',
    securityVaultTitle: 'Bank-Grade Security & Deterministic Evidence',
    securityVaultItems: [
      'RFC/W3C certified deterministic verification: every finding is proven via physical evidence (headers, DOM, AST) with zero false positives.',
      'Real-time Playwright Chromium SSRF firewall blocking RFC1918 private networks, localhost, and cloud metadata (169.254.169.254).',
      'AES-256-GCM encrypted Smart Test Access vault with 1-click credential rotation and instant revocation.',
      'RFC 6238 TOTP Multi-Factor Authentication, 5-role RBAC (Owner, Admin, Auditor, Developer, Viewer), and strict multi-tenant isolation.',
      'Anti-Zip-Slip and Anti-Zip-Bomb extraction guards for uploaded source archives.'
    ],
    agents: [
      {
        num: '01',
        name: 'Project Discovery & Sitemap Agent',
        desc: 'HTTP/DOM stack fingerprinting, robots.txt, sitemap.xml, security.txt parsing, and ZIP/Git file tree inspection.'
      },
      {
        num: '02',
        name: 'Cyber-Defense & Security Agent',
        desc: 'CSP quality, HSTS, XFO, XCTO, CORS, cookies, /.env & /.git/HEAD probes, JS bundle secrets, .js.map SourceMaps, and live OSV.dev CVEs.'
      },
      {
        num: '03',
        name: 'Static Code Analysis Agent (SAST)',
        desc: 'Multi-line SQL injection detection, eval/innerHTML sinks, weak cryptography (MD5/SHA1/Math.random), and silent catch blocks.'
      },
      {
        num: '04',
        name: 'Functional Journeys & Auth Agent',
        desc: 'Autonomous multi-step signup (2–6 step wizards), auto-login, authenticated inner folder crawl, dead-button probing, and UI text integrity (NaN €).'
      },
      {
        num: '05',
        name: 'Performance & Web Vitals Agent',
        desc: 'Real Chromium Navigation & Resource Timing (TTFB, FCP, DOMContentLoaded, Load Event, and transfer byte weight).'
      },
      {
        num: '06',
        name: 'Mobile Compatibility Agent (390×844)',
        desc: 'Dedicated smartphone viewport rendering, horizontal overflow detection, viewport meta verification, and 44×44 px tap target sizing.'
      },
      {
        num: '07',
        name: 'UX, WCAG Accessibility & SEO Agent',
        desc: '@axe-core/playwright WCAG 2.1 Level A/AA verification, semantic heading hierarchy, form labels, and technical SEO metadata.'
      },
      {
        num: '08',
        name: 'API, Network Contract & AuthZ Replay Agent',
        desc: 'OpenAPI validation, live JSON traffic inspection, sensitive field leak detection, and unauthenticated replay of private API routes.'
      },
      {
        num: '09',
        name: 'Infrastructure & Operational Hygiene Agent',
        desc: 'Server banner disclosure checks, Cache-Control policies, and Dockerfile non-root user & pinned-tag verification.'
      },
      {
        num: '10',
        name: 'Regression Diffing Agent',
        desc: 'Deterministic SHA-256 fingerprint comparison against baseline audits (New, Resolved, Persistent findings, and Score Delta).'
      },
      {
        num: '11',
        name: 'Independent Verification Agent',
        desc: 'Deduplication and second-pass HTTP/DOM verification separating CONFIRMED vs. SUSPECTED findings with confidence scores.'
      },
      {
        num: '12',
        name: 'Universal Fix & .patch Agent',
        desc: 'Generates ready-to-apply unified .patch diffs for 100% of findings and prepares 1-click AI Fix Prompts for Cursor / Claude.'
      },
      {
        num: '13',
        name: 'Executive Dossier & Trilingual Export Agent',
        desc: 'Compiles the 14+ executed checks matrix and exports Executive PDF, JSON, SARIF 2.1.0, ZIP, and .patch bundles in EN, FR, and DE.'
      }
    ]
  },
  de: {
    badge: 'TECHNISCHE ARCHITEKTUR & HALLUZINATIONSFREIE AUDITS V6',
    subtitle:
      'Eine chirurgische autonome Architektur mit 0 % Halluzination und 100 % echten Beweisen in 15 bis 30 Sekunden: Chromium-Ausführung, AST-Codeanalyse, zerstörungsfreie DAST und automatische .patch-Generierung.',
    pillarsSectionTitle: 'Die 3 Universellen Bewertungssäulen',
    modulesSectionTitle: '10 Spezialisierte & Komplementäre Audit-Module',
    agentsSectionTitle: 'Autonome Orchestrierungs-Pipeline mit 13 Agenten',
    agentsSectionSubtitle:
      'Jedes Audit koordiniert 13 spezialisierte Agenten, die HTTP-, DOM-, Quellcode- und Screenshot-Beweise abgleichen (F1 = 1.00).',
    securityVaultBadge: 'SELBSTSCHUTZ & ZERO-TRUST-ARCHITEKTUR',
    securityVaultTitle: 'Banken-Sicherheit & Deterministische Beweise',
    securityVaultItems: [
      'RFC/W3C-zertifizierte deterministische Verifikation: Jeder Befund stützt sich auf physische Beweise (Header, DOM, AST) ohne Fehlalarme.',
      'Echtzeit-Playwright-Chromium-SSRF-Firewall blockiert private RFC1918-Netze, Localhost und Cloud-Metadaten (169.254.169.254).',
      'AES-256-GCM verschlüsselter Smart Test Access Tresor mit sofortiger Schlüsselrotation und Widerruf.',
      'RFC 6238 TOTP-Zwei-Faktor-Authentifizierung, 5-Rollen-RBAC und strikte Mandantentrennung.',
      'Anti-Zip-Slip- und Anti-Zip-Bomb-Schutz bei der Prüfung hochgeladener Quellcode-Archive.'
    ],
    agents: [
      {
        num: '01',
        name: 'Entdeckungs- & Sitemap-Agent',
        desc: 'HTTP/DOM-Stack-Erkennung, robots.txt, sitemap.xml, security.txt Analyse sowie ZIP/Git-Dateibaumprüfung.'
      },
      {
        num: '02',
        name: 'Cyber-Abwehr- & Header-Agent',
        desc: 'CSP-Qualität, HSTS, XFO, XCTO, CORS, Cookies, /.env & /.git/HEAD Sonden, JS-Bundles, .js.map SourceMaps und OSV.dev CVEs.'
      },
      {
        num: '03',
        name: 'Statischer Code-Analyse-Agent (SAST)',
        desc: 'Mehrzeilige SQL-Injection-Erkennung, eval/innerHTML, schwache Kryptographie (MD5/SHA1/Math.random) und leere Catch-Blöcke.'
      },
      {
        num: '04',
        name: 'Funktions- & Authentifizierungs-Agent',
        desc: 'Autonome Kontoerstellung (2–6-stufige Wizards), Auto-Login, Prüfung geschützter Ordner, Erkennung toter Buttons und defekter Texte (NaN €).'
      },
      {
        num: '05',
        name: 'Performance- & Web-Vitals-Agent',
        desc: 'Echte Chromium-Messung von TTFB, First Contentful Paint (FCP), DOMContentLoaded, Gesamtladezeit und Datenvolumen.'
      },
      {
        num: '06',
        name: 'Mobil-Kompatibilitäts-Agent (390×844)',
        desc: 'Smartphone-Rendering, Erkennung horizontaler Überläufe, Viewport-Prüfung und 44×44 px Touch-Zielgrößen.'
      },
      {
        num: '07',
        name: 'UX-, WCAG-Barrierefreiheits- & SEO-Agent',
        desc: '@axe-core/playwright WCAG 2.1 Level A/AA Prüfung, Überschriftenhierarchie, Formular-Labels und SEO-Metadaten.'
      },
      {
        num: '08',
        name: 'API-, Vertrags- & AuthZ-Replay-Agent',
        desc: 'OpenAPI-Validierung, Live-JSON-Inspektion, Erkennung von Datenlecks und unauthentifiziertes Replay privater API-Routen.'
      },
      {
        num: '09',
        name: 'Infrastruktur- & Resilienz-Agent',
        desc: 'Server-Banner-Hygiene, Cache-Control-Richtlinien und Dockerfile-Prüfung (Non-Root-User & feste Image-Tags).'
      },
      {
        num: '10',
        name: 'Regressions-Vergleichs-Agent',
        desc: 'Deterministischer SHA-256-Abgleich mit Referenz-Audits (Neue, Gelöste, Bestehende Befunde und Score-Delta).'
      },
      {
        num: '11',
        name: 'Unabhängiger Verifikations-Agent',
        desc: 'Deduplizierung und Zweitprüfung zur präzisen Trennung zwischen BESTÄTIGTEN und VERMUTETEN Befunden.'
      },
      {
        num: '12',
        name: 'Universal-Patch- & KI-Korrektur-Agent',
        desc: 'Erzeugt Unified .patch Diffs für 100 % aller Befunde sowie 1-Klick KI-Korrektur-Prompts für Cursor / Claude.'
      },
      {
        num: '13',
        name: 'Executive-Dossier- & Export-Agent',
        desc: 'Erstellt die Matrix mit 14+ Prüfungen und exportiert Executive-PDF, JSON, SARIF 2.1.0, ZIP und .patch auf DE, EN und FR.'
      }
    ]
  }
};

export default function FeaturesPage() {
  const { locale, t } = usePlatform();
  const copy = FEATURES_LOCALIZED[locale] || FEATURES_LOCALIZED.en;

  return (
    <div className="min-h-screen flex flex-col aua-grid-bg">
      <PublicNavbar />
      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 space-y-24">
        {/* Header */}
        <div className="max-w-3xl space-y-4">
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
            {copy.badge}
          </div>
          <h1 className="text-4xl sm:text-5xl font-semibold tracking-[-0.035em] text-zinc-950 dark:text-white leading-tight">
            {t.nav.features}
          </h1>
          <p className="text-zinc-600 dark:text-zinc-400 text-base sm:text-lg leading-relaxed">
            {copy.subtitle}
          </p>
        </div>

        {/* 1. The 3 Universal Pillars */}
        <section className="space-y-8">
          <h2 className="text-2xl font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white">
            {copy.pillarsSectionTitle}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {AUDIT_PILLARS.map((pillar, idx) => (
              <div
                key={pillar.id}
                className="aua-spotlight-card p-7 space-y-3"
              >
                <span className="font-mono text-[11px] uppercase tracking-widest text-zinc-400">
                  0{idx + 1} · PILLAR
                </span>
                <h3 className="font-semibold text-lg tracking-[-0.015em] text-zinc-950 dark:text-white">
                  {pillar.title[locale]}
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {pillar.subtitle[locale]}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 2. 10 Specialized Audit Modules */}
        <section className="space-y-8">
          <h2 className="text-2xl font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white">
            {copy.modulesSectionTitle}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {AUDIT_MODULES.map((m, idx) => (
              <div key={m.id} className="aua-card p-6 space-y-2.5">
                <div className="text-[11px] font-mono text-zinc-400">
                  MODULE {String(idx + 1).padStart(2, '0')}
                </div>
                <h3 className="font-semibold text-base text-zinc-950 dark:text-white">{m.name[locale]}</h3>
                <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  {m.shortDescription[locale]}
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {m.detailedExplanation[locale]}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 3. 13-Agent Autonomous Orchestration Engine */}
        <section className="space-y-8">
          <div>
            <h2 className="text-2xl font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white">
              {copy.agentsSectionTitle}
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5">{copy.agentsSectionSubtitle}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {copy.agents.map((ag) => (
              <div key={ag.num} className="aua-card p-6 space-y-2">
                <span className="font-mono text-[11px] text-zinc-400">
                  AGENT {ag.num}
                </span>
                <h3 className="font-semibold text-sm sm:text-base text-zinc-950 dark:text-white">{ag.name}</h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{ag.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Zero-Trust Self-Defense Card */}
        <section className="aua-card p-8 sm:p-10 space-y-6">
          <div className="space-y-2">
            <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>{copy.securityVaultBadge}</span>
            </span>
            <h2 className="text-2xl font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white">
              {copy.securityVaultTitle}
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {copy.securityVaultItems.map((item, i) => (
              <div
                key={i}
                className="p-4 rounded-xl border border-zinc-200/80 dark:border-white/[0.07] bg-zinc-50/50 dark:bg-white/[0.02] flex items-start gap-3 text-sm text-zinc-700 dark:text-zinc-300"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </section>

        <div className="pt-2 pb-8 flex items-center justify-between border-t border-zinc-200/80 dark:border-white/[0.07]">
          <div className="flex items-center gap-2">
            <VeliFactsLogo size="xs" showBadge={true} />
          </div>
          <Link
            href="/auth?mode=register"
            className="inline-flex min-h-[48px] items-center gap-2 px-7 py-3.5 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-semibold text-sm hover:opacity-90 transition"
          >
            <span>{t.hero.ctaPrimary}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </main>
    </div>
  );
}

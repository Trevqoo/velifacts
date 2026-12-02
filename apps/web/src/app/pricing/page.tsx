'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, ShieldCheck, ArrowRight } from 'lucide-react';
import { PLAN_ENTITLEMENTS, PlanTier, type SupportedLocale } from '@aua/shared';
import { PublicNavbar } from '../../components/PublicNavbar';
import { usePlatform } from '../../context/PlatformContext';
import { apiRequest } from '../../lib/api';

const PRICING_LOCALIZED: Record<
  SupportedLocale,
  {
    badge: string;
    subtitle: string;
    popularBadge: string;
    projectsLabel: (n: number) => string;
    auditsLabel: (n: number) => string;
    workersLabel: (n: number) => string;
    seatsLabel: (n: number) => string;
    exportsLabel: string;
    patchAndAiLabel: string;
    authCrawlLabel: string;
    ctaStartFree: string;
    ctaSelectPlan: string;
    roiTitle: string;
    roiSubtitle: string;
    roiMetrics: Array<{ value: string; label: string }>;
  }
> = {
  fr: {
    badge: 'OFFRES FLEXIBLES & RETOUR SUR INVESTISSEMENT IMMÉDIAT',
    subtitle:
      'Remplacez 5 abonnements d’outils fragmentés par une seule plateforme autonome à 0 % d’hallucination. Démarrez gratuitement sans carte bancaire et vérifiez vos systèmes en < 2 secondes avec des preuves physiques.',
    popularBadge: 'LE PLUS POPULAIRE',
    projectsLabel: (n) => `Jusqu’à ${n} projets actifs`,
    auditsLabel: (n) => `${n} audits complets / mois`,
    workersLabel: (n) => `${n} worker(s) Chromium simultané(s)`,
    seatsLabel: (n) => `${n} membre(s) d’équipe (RBAC + MFA)`,
    exportsLabel: 'Exports PDF Exécutif, JSON, SARIF 2.1.0 & ZIP (FR/EN/DE)',
    patchAndAiLabel: '100 % Diffs .patch + Prompts IA 1-Clic',
    authCrawlLabel: 'Création de compte auto & Exploration post-connexion',
    ctaStartFree: 'Démarrer Gratuitement',
    ctaSelectPlan: 'Activer dans le Workspace',
    roiTitle: 'Économisez +15 Heures de QA et 4 Abonnements par Projet',
    roiSubtitle:
      'Chaque audit complet exécute automatiquement les vérifications fonctionnelles, mobiles, accessibilité WCAG et cyber-défense avec 0,00 $ de frais de tokens IA.',
    roiMetrics: [
      { value: '5-en-1', label: 'Outils remplacés (SAST, DAST, Mobile, WCAG, API)' },
      { value: '100 %', label: 'Précision Benchmark (F1 = 1.00 · 0 Faux Positif)' },
      { value: '0,00 $', label: 'Coût en crédits tokens IA par audit' }
    ]
  },
  en: {
    badge: 'TRANSPARENT PLANS & IMMEDIATE ENGINEERING ROI',
    subtitle:
      'Replace 5 disconnected security and QA subscriptions with one zero-hallucination autonomous platform. Start free with zero credit card required and audit in < 2 seconds with hard evidence.',
    popularBadge: 'MOST POPULAR',
    projectsLabel: (n) => `Up to ${n} active projects`,
    auditsLabel: (n) => `${n} complete audits / month`,
    workersLabel: (n) => `${n} concurrent Chromium worker(s)`,
    seatsLabel: (n) => `${n} team seats (RBAC + TOTP MFA)`,
    exportsLabel: 'Executive PDF, JSON, SARIF 2.1.0 & ZIP (EN/FR/DE)',
    patchAndAiLabel: '100% Unified .patch Diffs + 1-Click AI Prompts',
    authCrawlLabel: 'Autonomous signup & authenticated deep crawl',
    ctaStartFree: 'Start Free Workspace',
    ctaSelectPlan: 'Activate in Workspace',
    roiTitle: 'Save 15+ Engineering QA Hours & 4 Tool Subscriptions per Project',
    roiSubtitle:
      'Every audit executes functional journeys, 390px mobile checks, WCAG accessibility, and deep cyber-defense at $0.00 external AI token cost.',
    roiMetrics: [
      { value: '5-in-1', label: 'Tools consolidated (SAST, DAST, Mobile, WCAG, API)' },
      { value: '100%', label: 'Benchmark Precision (F1 = 1.00 · Zero False Positives)' },
      { value: '$0.00', label: 'External AI token spend required per audit' }
    ]
  },
  de: {
    badge: 'TRANSPARENTE TARIFE & SOFORTIGER ROI',
    subtitle:
      'Ersetzen Sie 5 isolierte Sicherheits- und QA-Abonnements durch eine einzige autonome Plattform ohne Halluzinationen. Kostenlos starten und Systeme in < 2 Sekunden mit echten Beweisen prüfen.',
    popularBadge: 'BELIEBTESTER TARIF',
    projectsLabel: (n) => `Bis zu ${n} aktive Projekte`,
    auditsLabel: (n) => `${n} vollständige Audits / Monat`,
    workersLabel: (n) => `${n} parallele Chromium-Worker`,
    seatsLabel: (n) => `${n} Teamplätze (RBAC + TOTP MFA)`,
    exportsLabel: 'Executive-PDF, JSON, SARIF 2.1.0 & ZIP (DE/EN/FR)',
    patchAndAiLabel: '100 % Unified .patch Diffs + 1-Klick KI-Prompts',
    authCrawlLabel: 'Autonome Registrierung & Login-Tiefenprüfung',
    ctaStartFree: 'Kostenlos starten',
    ctaSelectPlan: 'Im Workspace aktivieren',
    roiTitle: 'Sparen Sie +15 Stunden QA-Aufwand und 4 Tool-Abos pro Projekt',
    roiSubtitle:
      'Jedes Audit führt Funktions-, 390px-Mobil-, WCAG- und Cyber-Abwehr-Tests mit 0,00 $ externen KI-Token-Kosten durch.',
    roiMetrics: [
      { value: '5-in-1', label: 'Ersetzte Einzel-Tools (SAST, DAST, Mobil, WCAG, API)' },
      { value: '100 %', label: 'Benchmark-Präzision (F1 = 1.00 · 0 Fehlalarme)' },
      { value: '0,00 $', label: 'Externe KI-Token-Kosten pro Audit' }
    ]
  }
};

export default function PricingPage() {
  const { locale, t } = usePlatform();
  const copy = PRICING_LOCALIZED[locale] || PRICING_LOCALIZED.en;
  const tiers: PlanTier[] = ['free', 'starter', 'pro', 'business', 'enterprise'];
  const [plans, setPlans] = useState(PLAN_ENTITLEMENTS);

  useEffect(() => {
    apiRequest<{ plans: typeof PLAN_ENTITLEMENTS }>('/catalog')
      .then((res) => {
        if (res?.plans) setPlans(res.plans);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen flex flex-col aua-grid-bg">
      <PublicNavbar />
      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 space-y-16">
        <div className="max-w-3xl space-y-4">
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
            {copy.badge}
          </div>
          <h1 className="text-4xl sm:text-5xl font-semibold tracking-[-0.035em] text-zinc-950 dark:text-white leading-tight">
            {t.nav.pricing}
          </h1>
          <p className="text-base sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {copy.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-5">
          {tiers.map((tierKey) => {
            const p = plans[tierKey] || PLAN_ENTITLEMENTS[tierKey];
            const isHighlighted = tierKey === 'pro';
            return (
              <div
                key={tierKey}
                className={`aua-card p-6 flex flex-col justify-between relative ${
                  isHighlighted
                    ? 'ring-2 ring-zinc-950 dark:ring-white border-zinc-950 dark:border-white'
                    : ''
                }`}
              >
                <div className="space-y-5">
                  {isHighlighted && (
                    <span className="inline-block px-2.5 py-0.5 rounded-md text-[10px] font-mono font-semibold uppercase bg-zinc-950 text-white dark:bg-white dark:text-zinc-950">
                      {copy.popularBadge}
                    </span>
                  )}
                  <div>
                    <h2 className="font-semibold text-base text-zinc-950 dark:text-white">{p.name[locale]}</h2>
                    <div className="text-2xl font-semibold tracking-tight mt-1.5 text-zinc-950 dark:text-white">
                      {p.monthlyPriceLabel[locale]}
                    </div>
                  </div>
                  <ul className="space-y-2.5 text-xs text-zinc-600 dark:text-zinc-400">
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{copy.projectsLabel(p.maxProjects)}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{copy.auditsLabel(p.maxAuditsPerMonth)}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{copy.workersLabel(p.maxConcurrentJobs)}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{copy.seatsLabel(p.maxTeamMembers)}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{copy.authCrawlLabel}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{copy.patchAndAiLabel}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{copy.exportsLabel}</span>
                    </li>
                  </ul>
                </div>

                <Link
                  href="/auth?mode=register"
                  className={`mt-6 min-h-[42px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                    isHighlighted
                      ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 hover:opacity-90'
                      : 'border border-zinc-200 dark:border-white/10 text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span>{tierKey === 'free' ? copy.ctaStartFree : copy.ctaSelectPlan}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            );
          })}
        </div>

        {/* ROI Banner */}
        <div className="aua-card p-8 sm:p-10 space-y-6">
          <div className="max-w-3xl space-y-2">
            <h2 className="text-2xl font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0" />
              <span>{copy.roiTitle}</span>
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {copy.roiSubtitle}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {copy.roiMetrics.map((m, i) => (
              <div
                key={i}
                className="p-5 rounded-xl border border-zinc-200/80 dark:border-white/[0.07] bg-zinc-50/50 dark:bg-white/[0.02] space-y-1.5"
              >
                <div className="text-3xl font-semibold tracking-tight font-mono text-zinc-950 dark:text-white">
                  {m.value}
                </div>
                <div className="text-xs text-zinc-600 dark:text-zinc-400">{m.label}</div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}

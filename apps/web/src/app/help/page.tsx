'use client';

import React from 'react';
import { PublicNavbar } from '../../components/PublicNavbar';
import { usePlatform } from '../../context/PlatformContext';

export default function HelpCenterPage() {
  const { t } = usePlatform();

  const faqs = [
    {
      q: 'What is the difference between a Website URL audit and a GitHub / ZIP audit?',
      a: 'A Website URL audit inspects live HTTP headers, TLS, cookies, browser behavior, WCAG accessibility (@axe-core), mobile layout (390px), and performance. Connecting a GitHub repo or ZIP archive additionally unlocks static source-code analysis, live OSV.dev dependency CVE lookups, Dockerfile checks, and unified .patch generation.'
    },
    {
      q: 'How are CONFIRMED vs. SUSPECTED findings determined?',
      a: 'Our Finding Verification Agent performs independent re-checks and validates concrete DOM/HTTP/advisory proof before marking a defect CONFIRMED. Heuristic static code matches that depend on runtime input paths are labeled SUSPECTED with explicit confidence scores.'
    },
    {
      q: 'Can I generate reports in English, French, or German without rerunning the audit?',
      a: 'Yes. Canonical technical evidence (snippets, headers, selectors, URLs) is stored separately from localized EN / FR / DE explanations, enabling instant multi-language PDF, JSON, SARIF, and ZIP exports.'
    },
    {
      q: 'How are test credentials protected?',
      a: 'Smart Test Access encrypts credentials using AES-256-GCM with random IVs and authentication tags, never echoes secrets back to clients or reports, and supports instant rotation or revocation.'
    }
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <PublicNavbar />
      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
        <h1 className="text-3xl font-extrabold">{t.nav.help}</h1>
        <div className="space-y-4">
          {faqs.map((item) => (
            <div key={item.q} className="aua-card p-6 space-y-2">
              <h2 className="font-bold text-base">{item.q}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

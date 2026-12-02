'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '../../components/AppShell';
import { usePlatform } from '../../context/PlatformContext';
import { apiRequest } from '../../lib/api';

export default function FindingsExplorerPage() {
  const { locale, t } = usePlatform();
  const [findings, setFindings] = useState<any[]>([]);
  const [severity, setSeverity] = useState('');
  const [verification, setVerification] = useState('');

  useEffect(() => {
    const qs = new URLSearchParams({ locale });
    if (severity) qs.set('severity', severity);
    if (verification) qs.set('verification', verification);
    apiRequest(`/findings?${qs.toString()}`)
      .then((res) => setFindings(res.findings || []))
      .catch(() => {});
  }, [locale, severity, verification]);

  return (
    <AppShell
      title={t.nav.findings}
      subtitle="Canonical technical evidence paired with localized EN / FR / DE explanations."
    >
      <div className="flex flex-wrap gap-3">
        <select
          aria-label="Filter by severity"
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
        >
          <option value="">All Severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          aria-label="Filter by verification"
          value={verification}
          onChange={(e) => setVerification(e.target.value)}
          className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
        >
          <option value="">Confirmed & Suspected</option>
          <option value="confirmed">{t.common.confirmed}</option>
          <option value="suspected">{t.common.suspected}</option>
        </select>
      </div>

      <div className="space-y-3">
        {findings.length === 0 ? (
          <div className="aua-card p-8 text-center text-xs text-slate-500">
            No findings match the current filter.
          </div>
        ) : (
          findings.map((f) => (
            <Link
              key={f.id}
              href={`/findings/${f.id}`}
              className="aua-card p-4 block space-y-1.5 hover:border-brand-500"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded font-bold uppercase bg-rose-500/15 text-rose-500">
                    {f.severity}
                  </span>
                  <span className="px-2 py-0.5 rounded font-bold uppercase bg-brand-500/15 text-brand-500">
                    {f.verification_status}
                  </span>
                  <span className="font-mono text-slate-400">{f.canonical_code}</span>
                </div>
                <span className="text-slate-400">{f.project_name}</span>
              </div>
              <div className="font-bold text-sm">{f.localized.title}</div>
              <p className="text-xs text-slate-500 line-clamp-2">{f.localized.explanation}</p>
            </Link>
          ))
        )}
      </div>
    </AppShell>
  );
}

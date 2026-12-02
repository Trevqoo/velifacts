'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, Radio } from 'lucide-react';
import { AppShell } from '../../../components/AppShell';
import { usePlatform } from '../../../context/PlatformContext';
import { apiRequest } from '../../../lib/api';

export default function LiveAuditsPage() {
  const { locale, t } = usePlatform();
  const [audits, setAudits] = useState<any[]>([]);

  useEffect(() => {
    const fetchAudits = () => {
      apiRequest('/audits')
        .then((res) => setAudits(res.audits || []))
        .catch(() => {});
    };
    fetchAudits();
    const id = setInterval(fetchAudits, 2000);
    return () => clearInterval(id);
  }, []);

  return (
    <AppShell
      title={t.nav.liveProgress}
      subtitle={t.v3.cockpitSubtitle}
    >
      <div className="space-y-3">
        {audits.length === 0 ? (
          <div className="aua-card p-8 text-center text-sm text-slate-500">
            {locale === 'fr'
              ? 'Aucun audit lancé pour le moment.'
              : locale === 'de'
                ? 'Noch keine Audits gestartet.'
                : 'No audit jobs queued yet.'}{' '}
            <Link href="/audits/new" className="text-brand-500 font-semibold underline">
              {t.nav.newAudit}
            </Link>
          </div>
        ) : (
          audits.map((a) => {
            const active = ['queued', 'preparing', 'running', 'verifying', 'generating_report'].includes(
              a.status
            );
            return (
              <Link
                key={a.id}
                href={`/audits/${a.id}`}
                className={`aua-card p-5 block space-y-2.5 hover:border-brand-500 transition ${
                  active ? 'border-brand-500/50' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-sm flex items-center gap-2 min-w-0">
                    {active ? (
                      <Radio className="w-4 h-4 text-emerald-500 animate-pulse shrink-0" />
                    ) : (
                      <Activity className="w-4 h-4 text-brand-500 shrink-0" />
                    )}
                    <span className="truncate">{a.project_name}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {a.current_stage && (
                      <span className="text-[11px] font-mono text-slate-500">{a.current_stage}</span>
                    )}
                    <span className="text-xs font-mono font-bold uppercase text-brand-500">
                      {(t.audit.states as any)[a.status] || a.status} ({a.progress_percent}%)
                    </span>
                    {a.score_overall != null && (
                      <span className="text-xs font-mono font-extrabold text-emerald-500">
                        {a.score_overall}/100
                      </span>
                    )}
                  </div>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-brand-600 via-cyan-500 to-emerald-400 transition-all"
                    style={{ width: `${a.progress_percent}%` }}
                  />
                </div>
              </Link>
            );
          })
        )}
      </div>
    </AppShell>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '../../components/AppShell';
import { usePlatform } from '../../context/PlatformContext';
import { apiRequest } from '../../lib/api';

export default function AuditHistoryPage() {
  const { t } = usePlatform();
  const [audits, setAudits] = useState<any[]>([]);

  useEffect(() => {
    apiRequest('/audits')
      .then((res) => setAudits(res.audits || []))
      .catch(() => {});
  }, []);

  return (
    <AppShell title={t.nav.history} subtitle="Chronological audit ledger with persisted state and scores.">
      <div className="space-y-2.5">
        {audits.map((a) => (
          <Link
            key={a.id}
            href={`/audits/${a.id}`}
            className="aua-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:border-brand-500"
          >
            <div>
              <div className="font-bold text-sm">{a.project_name}</div>
              <div className="text-xs text-slate-500">
                {a.mode} · {(t.audit.states as any)[a.status] || a.status} · {new Date(a.created_at).toLocaleString()}
              </div>
            </div>
            <div className="text-xs font-mono font-bold">
              {a.score_overall != null ? `${a.score_overall}/100` : `${a.progress_percent}%`}
            </div>
          </Link>
        ))}
        {audits.length === 0 && (
          <div className="aua-card p-8 text-center text-xs text-slate-500">No audit runs recorded yet.</div>
        )}
      </div>
    </AppShell>
  );
}

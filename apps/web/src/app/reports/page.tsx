'use client';

import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import type { SupportedLocale } from '@aua/shared';
import { AppShell } from '../../components/AppShell';
import { usePlatform } from '../../context/PlatformContext';
import { apiRequest, buildAuthenticatedDownloadUrl } from '../../lib/api';

export default function ReportsPage() {
  const { locale, t } = usePlatform();
  const [audits, setAudits] = useState<any[]>([]);
  const [reportLang, setReportLang] = useState<SupportedLocale>(locale);

  useEffect(() => {
    apiRequest('/audits')
      .then((res) =>
        setAudits(
          (res.audits || []).filter((a: any) =>
            ['completed', 'partially_completed'].includes(a.status)
          )
        )
      )
      .catch(() => {});
  }, []);

  return (
    <AppShell
      title={t.nav.reports}
      subtitle="Export PDF, JSON, SARIF 2.1.0, ZIP evidence bundles, and .patch files in English, French, or German without rerunning audits."
    >
      <div className="aua-card p-4 flex items-center justify-between flex-wrap gap-2">
        <span className="text-xs font-bold">{t.reports.exportInLanguage}:</span>
        <div className="flex items-center gap-1.5">
          {(['en', 'fr', 'de'] as SupportedLocale[]).map((loc) => (
            <button
              key={loc}
              type="button"
              onClick={() => setReportLang(loc)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold uppercase ${
                reportLang === loc ? 'bg-brand-600 text-white' : 'border border-slate-300 dark:border-slate-700'
              }`}
            >
              {loc}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {audits.length === 0 ? (
          <div className="aua-card p-8 text-center text-xs text-slate-500">
            Complete an audit first to unlock instant multilingual exports.
          </div>
        ) : (
          audits.map((a) => (
            <div
              key={a.id}
              className="aua-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="font-bold text-sm">{a.project_name}</div>
                <div className="text-xs text-slate-500">
                  Score: <strong>{a.score_overall ?? '—'}/100</strong> · {new Date(a.created_at).toLocaleString()}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {(['pdf', 'json', 'sarif', 'zip', 'patch'] as const).map((fmt) => (
                  <a
                    key={fmt}
                    href={buildAuthenticatedDownloadUrl(
                      `/reports/${a.id}/export?format=${fmt}&locale=${reportLang}`
                    )}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold flex items-center gap-1 uppercase"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {fmt}
                  </a>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </AppShell>
  );
}

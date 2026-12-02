'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { usePlatform } from '../../context/PlatformContext';
import { apiRequest } from '../../lib/api';

export default function CompareAuditsPage() {
  const { locale, t } = usePlatform();
  const [audits, setAudits] = useState<any[]>([]);
  const [baseId, setBaseId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    apiRequest('/audits').then((res) => {
      const done = (res.audits || []).filter((a: any) =>
        ['completed', 'partially_completed'].includes(a.status)
      );
      setAudits(done);
      if (done[1]) setBaseId(done[1].id);
      else if (done[0]) setBaseId(done[0].id);
      if (done[0]) setTargetId(done[0].id);
    });
  }, []);

  const handleCompare = async () => {
    if (!baseId || !targetId) return;
    const res = await apiRequest(`/audits/compare/${baseId}/${targetId}?locale=${locale}`);
    setResult(res);
  };

  return (
    <AppShell
      title={t.nav.compare}
      subtitle="Track new regressions, resolved defects, persistent findings, and score/latency deltas."
    >
      <div className="aua-card p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <div>
          <label htmlFor="cmpBase" className="block text-xs font-semibold mb-1">
            Baseline Audit (Before)
          </label>
          <select
            id="cmpBase"
            value={baseId}
            onChange={(e) => setBaseId(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          >
            {audits.map((a) => (
              <option key={a.id} value={a.id}>
                {a.project_name} — {a.score_overall}/100 ({new Date(a.created_at).toLocaleTimeString()})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="cmpTarget" className="block text-xs font-semibold mb-1">
            Target Audit (After)
          </label>
          <select
            id="cmpTarget"
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          >
            {audits.map((a) => (
              <option key={a.id} value={a.id}>
                {a.project_name} — {a.score_overall}/100 ({new Date(a.created_at).toLocaleTimeString()})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleCompare}
          disabled={!baseId || !targetId}
          className="min-h-[42px] rounded-lg bg-brand-600 text-white text-xs font-semibold disabled:opacity-50"
        >
          Compute Regression Diff
        </button>
      </div>

      {result && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="aua-card p-4 text-center">
            <div className="text-xs text-slate-500">New Findings</div>
            <div className="text-2xl font-extrabold text-rose-500 font-mono">
              +{result.summary.newFindingsCount}
            </div>
          </div>
          <div className="aua-card p-4 text-center">
            <div className="text-xs text-slate-500">Resolved Findings</div>
            <div className="text-2xl font-extrabold text-emerald-500 font-mono">
              -{result.summary.resolvedFindingsCount}
            </div>
          </div>
          <div className="aua-card p-4 text-center">
            <div className="text-xs text-slate-500">Persistent</div>
            <div className="text-2xl font-extrabold font-mono">
              {result.summary.persistentFindingsCount}
            </div>
          </div>
          <div className="aua-card p-4 text-center">
            <div className="text-xs text-slate-500">Score Delta</div>
            <div className="text-2xl font-extrabold text-brand-500 font-mono">
              {result.summary.scoreDelta >= 0 ? `+${result.summary.scoreDelta}` : result.summary.scoreDelta}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

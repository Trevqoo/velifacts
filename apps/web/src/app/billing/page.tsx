'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { usePlatform } from '../../context/PlatformContext';
import { apiRequest } from '../../lib/api';

export default function BillingUsagePage() {
  const { t, refreshAuth } = usePlatform();
  const [data, setData] = useState<any>(null);
  const [cap, setCap] = useState('5');
  const [retention, setRetention] = useState('90');
  const [previewPlan, setPreviewPlan] = useState('free');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const load = () => {
    apiRequest('/billing/usage').then((res) => {
      setData(res);
      setCap(String(res.spendingLimitUsd));
      setRetention(String(res.dataRetentionDays));
      setPreviewPlan(res.planTier);
    });
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/billing/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        spendingLimitUsd: Number(cap),
        dataRetentionDays: Number(retention),
        previewPlanTier: previewPlan
      })
    });
    await refreshAuth();
    load();
    setSavedMsg('Spending cap, retention policy, and entitlement tier updated.');
  };

  return (
    <AppShell
      title={t.nav.usageBilling}
      subtitle="Transparent token, compute, browser-minute, and storage accounting with configurable spending caps."
    >
      {data && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs">
            {data.billingComplianceNote}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="aua-card p-4">
              <div className="text-xs text-slate-500">AI Tokens Consumed</div>
              <div className="text-xl font-extrabold font-mono mt-1">
                {Number(data.totals?.prompt_tokens || 0) + Number(data.totals?.completion_tokens || 0)}
              </div>
            </div>
            <div className="aua-card p-4">
              <div className="text-xs text-slate-500">Total AI + Compute Cost</div>
              <div className="text-xl font-extrabold font-mono mt-1 text-emerald-500">
                ${Number(data.totals?.total_cost_usd || 0).toFixed(4)}
              </div>
            </div>
            <div className="aua-card p-4">
              <div className="text-xs text-slate-500">Browser Execution Time</div>
              <div className="text-xl font-extrabold font-mono mt-1">
                {Math.round(Number(data.totals?.browser_ms || 0) / 1000)}s
              </div>
            </div>
            <div className="aua-card p-4">
              <div className="text-xs text-slate-500">Artifact Storage</div>
              <div className="text-xl font-extrabold font-mono mt-1">
                {Math.round(Number(data.totals?.storage_bytes || 0) / 1024)} KB
              </div>
            </div>
          </div>

          <form onSubmit={handleSave} className="aua-card p-6 max-w-xl space-y-4">
            <h2 className="font-bold text-sm">Cost & Data Retention Controls</h2>
            {savedMsg && <div className="text-xs text-emerald-500">{savedMsg}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="spendCap" className="block text-xs font-semibold mb-1">
                  Spending Cap (USD)
                </label>
                <input
                  id="spendCap"
                  type="number"
                  step="0.5"
                  value={cap}
                  onChange={(e) => setCap(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="retDays" className="block text-xs font-semibold mb-1">
                  Retention (Days)
                </label>
                <input
                  id="retDays"
                  type="number"
                  value={retention}
                  onChange={(e) => setRetention(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="entTier" className="block text-xs font-semibold mb-1">
                  Entitlement Tier (Sandbox)
                </label>
                <select
                  id="entTier"
                  value={previewPlan}
                  onChange={(e) => setPreviewPlan(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="free">Free</option>
                  <option value="starter">Starter</option>
                  <option value="pro">Pro</option>
                  <option value="business">Business</option>
                  <option value="enterprise">Enterprise</option>
                </select>
              </div>
            </div>
            <button type="submit" className="min-h-[40px] px-5 py-2 rounded-lg bg-brand-600 text-white text-xs font-semibold">
              {t.common.save}
            </button>
          </form>
        </div>
      )}
    </AppShell>
  );
}

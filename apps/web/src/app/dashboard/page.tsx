'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PlusCircle, PlayCircle, FlaskConical, Activity, CheckCircle2, Zap, ShieldCheck, Globe } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { usePlatform } from '../../context/PlatformContext';
import { apiRequest } from '../../lib/api';

export default function DashboardPage() {
  const { t } = usePlatform();
  const router = useRouter();
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [quickUrl, setQuickUrl] = useState('');
  const [quickAuthMode, setQuickAuthMode] = useState<'register_and_login' | 'none'>('register_and_login');
  const [quickLoading, setQuickLoading] = useState(false);
  const [quickError, setQuickError] = useState('');

  useEffect(() => {
    apiRequest('/dashboard/summary')
      .then((res) => setSummary(res))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function handleQuickLaunch(e: React.FormEvent) {
    e.preventDefault();
    if (!quickUrl.trim()) return;
    setQuickError('');
    setQuickLoading(true);
    try {
      const res = await apiRequest<{ audit: { id: string } }>('/audits/quick-launch', {
        method: 'POST',
        body: JSON.stringify({
          targetUrl: quickUrl.trim(),
          authMode: quickAuthMode
        })
      });
      router.push(`/audits/${res.audit.id}`);
    } catch (err: any) {
      setQuickError(err.message || 'Quick audit launch failed.');
    } finally {
      setQuickLoading(false);
    }
  }

  const score = summary?.averageScore ?? 0;
  const sev = summary?.openFindings?.bySeverity || {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0
  };
  const maxBar = Math.max(1, sev.critical, sev.high, sev.medium, sev.low, sev.info);

  return (
    <AppShell
      title={t.nav.dashboard}
      subtitle={t.v2.dashboardSubtitle}
      actions={
        <>
          <Link
            href="/projects/new"
            className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{t.nav.addProject}</span>
          </Link>
          <Link
            href="/audits/new"
            className="min-h-[40px] px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <PlayCircle className="w-4 h-4" />
            <span>{t.nav.newAudit}</span>
          </Link>
          <Link
            href="/beta-testing"
            className="min-h-[40px] px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <FlaskConical className="w-4 h-4" />
            <span>{t.nav.betaTesting}</span>
          </Link>
        </>
      }
    >
      {loading ? (
        <div className="aua-card p-8 text-sm text-center">{t.common.loading}</div>
      ) : (
        <>
          {/* 1-Click Instant Deep-Audit Omnibox */}
          <div
            data-testid="quick-audit-omnibox"
            className="aua-card p-5 border-2 border-brand-500/30 bg-gradient-to-r from-brand-500/10 via-cyan-500/5 to-transparent"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="max-w-xl">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                  <Zap className="w-4 h-4" />
                  <span>{t.v4.omniboxTitle}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {t.v4.omniboxSubtitle}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setQuickAuthMode('register_and_login')}
                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 border transition ${
                    quickAuthMode === 'register_and_login'
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{t.v4.omniboxAuthFull}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuickAuthMode('none')}
                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 border transition ${
                    quickAuthMode === 'none'
                      ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-700 dark:text-cyan-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{t.v4.omniboxAuthPublic}</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleQuickLaunch} className="mt-3.5 flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                data-testid="quick-audit-url-input"
                value={quickUrl}
                onChange={(e) => setQuickUrl(e.target.value)}
                placeholder={t.v4.omniboxPlaceholder}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/90 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <button
                type="submit"
                data-testid="quick-audit-launch-btn"
                disabled={quickLoading || !quickUrl.trim()}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm transition"
              >
                <Zap className="w-4 h-4" />
                <span>{quickLoading ? t.v4.omniboxLaunching : t.v4.omniboxLaunchBtn}</span>
              </button>
            </form>

            {quickError && (
              <div className="mt-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400">{quickError}</div>
            )}
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="aua-card p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.v2.kpiProjects}</div>
              <div data-testid="kpi-projects" className="text-2xl sm:text-3xl font-extrabold font-mono mt-1">
                {summary?.totalProjects ?? 0}
              </div>
            </div>
            <div className="aua-card p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.v2.kpiAudits}</div>
              <div data-testid="kpi-audits" className="text-2xl sm:text-3xl font-extrabold font-mono mt-1">
                {summary?.totalAudits ?? 0}
              </div>
            </div>
            <div className="aua-card p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.v2.kpiConfirmedFindings}</div>
              <div className="text-2xl sm:text-3xl font-extrabold font-mono mt-1 text-amber-500">
                {summary?.openFindings?.confirmed ?? 0}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                + {summary?.openFindings?.suspected ?? 0} {t.common.suspected}
              </div>
            </div>
            <div className="aua-card p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.v2.kpiCostLedger}</div>
              <div className="text-2xl sm:text-3xl font-extrabold font-mono mt-1 text-emerald-500">
                ${summary?.usage?.totalCostUsd ?? 0}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {summary?.usage?.browserSeconds ?? 0}s Playwright · {summary?.activeAudits ?? 0} active
              </div>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="aua-card p-6 flex flex-col items-center justify-center text-center">
              <h2 className="text-sm font-bold mb-3">{t.v2.avgHealthTitle}</h2>
              <svg viewBox="0 0 120 120" className="w-32 h-32">
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  className="text-slate-200 dark:text-slate-800"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  strokeDasharray={`${(score / 100) * 314} 314`}
                  strokeLinecap="round"
                  transform="rotate(-90 60 60)"
                  className="text-brand-500 transition-all duration-500"
                />
                <text
                  x="60"
                  y="65"
                  textAnchor="middle"
                  className="fill-slate-900 dark:fill-white font-bold text-2xl"
                >
                  {summary?.averageScore != null ? summary.averageScore : '—'}
                </text>
              </svg>
              <p className="text-xs text-slate-500 mt-2">
                {summary?.averageScore != null
                  ? 'Weighted across verified findings'
                  : 'Launch your first audit to establish baseline'}
              </p>
            </div>

            <div className="aua-card p-6 lg:col-span-2 space-y-3">
              <h2 className="text-sm font-bold">{t.v2.severityChartTitle}</h2>
              {(
                [
                  { key: 'critical', label: t.common.critical, color: 'bg-rose-600' },
                  { key: 'high', label: t.common.high, color: 'bg-orange-500' },
                  { key: 'medium', label: t.common.medium, color: 'bg-amber-500' },
                  { key: 'low', label: t.common.low, color: 'bg-sky-500' },
                  { key: 'info', label: t.common.info, color: 'bg-slate-400' }
                ] as const
              ).map((row) => {
                const val = sev[row.key] || 0;
                const widthPct = Math.max(4, Math.round((val / maxBar) * 100));
                return (
                  <div key={row.key} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium">
                      <span>{row.label}</span>
                      <span className="font-mono">{val}</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${row.color}`}
                        style={{ width: `${val === 0 ? 0 : widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Audits */}
          <div className="aua-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base">{t.v2.recentAuditsTitle}</h2>
              <Link href="/history" className="text-xs font-semibold text-brand-500 hover:underline">
                {t.nav.history} →
              </Link>
            </div>

            {!summary?.recentAudits?.length ? (
              <div className="py-8 text-center text-sm text-slate-500 space-y-3">
                <p>{t.projects.empty}</p>
                <Link
                  href="/projects/new"
                  className="inline-flex min-h-[42px] items-center px-5 py-2 rounded-lg bg-brand-600 text-white text-xs font-semibold"
                >
                  {t.nav.addProject}
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {summary.recentAudits.map((a: any) => (
                  <Link
                    key={a.id}
                    href={`/audits/${a.id}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-brand-500 transition"
                  >
                    <div>
                      <div className="font-semibold text-sm flex items-center gap-2">
                        <span>{a.project_name}</span>
                        <span className="px-2 py-0.5 rounded text-[11px] uppercase bg-slate-200 dark:bg-slate-800 font-mono">
                          {a.mode}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {(t.audit.states as any)[a.status] || a.status} · {new Date(a.created_at).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {a.score_overall != null ? (
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-mono text-xs font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {a.score_overall}/100
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg bg-brand-500/15 text-brand-500 font-mono text-xs font-bold flex items-center gap-1">
                          <Activity className="w-3.5 h-3.5" />
                          {a.progress_percent}%
                        </span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </AppShell>
  );
}

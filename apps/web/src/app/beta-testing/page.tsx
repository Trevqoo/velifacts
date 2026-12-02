'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { BetaScenario, BetaTestMode } from '@aua/shared';
import { AppShell } from '../../components/AppShell';
import { usePlatform } from '../../context/PlatformContext';
import { apiRequest } from '../../lib/api';

function BetaTestingContent() {
  const { t } = usePlatform();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [projects, setProjects] = useState<any[]>([]);
  const [projectId, setProjectId] = useState('');
  const [featureName, setFeatureName] = useState('');
  const [featureDescription, setFeatureDescription] = useState('');
  const [expectedBehavior, setExpectedBehavior] = useState('');
  const [targetPath, setTargetPath] = useState('');
  const [betaMode, setBetaMode] = useState<BetaTestMode>('beta_quick');
  const [scenarios, setScenarios] = useState<BetaScenario[]>([]);
  const [estRange, setEstRange] = useState<number[] | null>(null);
  const [scopeApproved, setScopeApproved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [launching, setLaunching] = useState(false);

  useEffect(() => {
    apiRequest('/projects').then((res) => {
      const list = res.projects || [];
      setProjects(list);
      const q = searchParams.get('projectId');
      if (q && list.some((p: any) => p.id === q)) setProjectId(q);
      else if (list[0]) setProjectId(list[0].id);
    });
  }, [searchParams]);

  const handleGenerateScenarios = async () => {
    const res = await apiRequest('/beta/propose-scenarios', {
      method: 'POST',
      body: JSON.stringify({
        featureName: featureName || 'Pre-Release Feature',
        expectedBehavior: expectedBehavior || 'Responds cleanly without console or HTTP errors.',
        betaMode
      })
    });
    setScenarios(res.proposedScenarios || []);
    setEstRange(res.estimatedDurationRangeSeconds || null);
  };

  const handleLaunchBeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) {
      setError('Select a connected project first.');
      return;
    }
    if (!scopeApproved) {
      setError('Approve test scope before launching Beta Feature Testing.');
      return;
    }
    setError(null);
    setLaunching(true);
    try {
      let activeScenarios = scenarios;
      if (activeScenarios.length === 0) {
        const gen = await apiRequest('/beta/propose-scenarios', {
          method: 'POST',
          body: JSON.stringify({ featureName, expectedBehavior, betaMode })
        });
        activeScenarios = gen.proposedScenarios || [];
      }

      const res = await apiRequest('/audits', {
        method: 'POST',
        body: JSON.stringify({
          projectId,
          mode: 'beta_feature',
          selectedModules: ['functionality', 'performance', 'mobile', 'security', 'accessibility_seo'],
          environmentType: 'staging',
          safeNonDestructive: true,
          scopeApproved: true,
          betaConfig: {
            featureName,
            featureDescription,
            expectedBehavior,
            targetPathOrEndpoint: targetPath || undefined,
            betaMode,
            proposedScenarios: activeScenarios
          }
        })
      });
      router.push(`/audits/${res.audit.id}`);
    } catch (err: any) {
      setError(err.message || 'Failed to launch Beta Feature Test.');
    } finally {
      setLaunching(false);
    }
  };

  return (
    <form onSubmit={handleLaunchBeta} className="max-w-4xl space-y-6">
      <div className="p-4 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-xs">
        {t.beta.advisoryNotice}
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs">
          {error}
        </div>
      )}

      <div className="aua-card p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="betaProj" className="block text-xs font-semibold mb-1">
              1. Select Project *
            </label>
            <select
              id="betaProj"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="betaPath" className="block text-xs font-semibold mb-1">
              Feature Path or Endpoint (Optional)
            </label>
            <input
              id="betaPath"
              type="text"
              value={targetPath}
              onChange={(e) => setTargetPath(e.target.value)}
              placeholder="/checkout-v2 or /api/v2/items"
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
            />
          </div>
        </div>

        <div>
          <label htmlFor="featName" className="block text-xs font-semibold mb-1">
            2. Feature Name *
          </label>
          <input
            id="featName"
            type="text"
            required
            value={featureName}
            onChange={(e) => setFeatureName(e.target.value)}
            placeholder="e.g., Instant Quote Calculator v2"
            className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="featDesc" className="block text-xs font-semibold mb-1">
              3. Feature Description *
            </label>
            <textarea
              id="featDesc"
              rows={3}
              required
              minLength={5}
              value={featureDescription}
              onChange={(e) => setFeatureDescription(e.target.value)}
              placeholder="Describe what changed in this pre-release feature..."
              className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
            />
          </div>
          <div>
            <label htmlFor="featExp" className="block text-xs font-semibold mb-1">
              4. Expected Behavior *
            </label>
            <textarea
              id="featExp"
              rows={3}
              required
              minLength={5}
              value={expectedBehavior}
              onChange={(e) => setExpectedBehavior(e.target.value)}
              placeholder="Page loads cleanly, mobile layout fits 390px, zero console crashes..."
              className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
            />
          </div>
        </div>

        {/* Beta Testing Modes */}
        <div>
          <div className="text-xs font-semibold mb-2">5. Select Beta Testing Depth</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                { id: 'quick_smoke', title: 'Quick Smoke Test', desc: 'Essential availability, crash & mobile checks.' },
                { id: 'beta_quick', title: 'Beta Quick Test', desc: 'Main workflows, negative boundaries & latency.' },
                { id: 'beta_deep', title: 'Beta Deep Test', desc: 'Full matrix + role access, API & regression diff.' }
              ] as Array<{ id: BetaTestMode; title: string; desc: string }>
            ).map((bm) => (
              <button
                key={bm.id}
                type="button"
                onClick={() => setBetaMode(bm.id)}
                className={`p-3.5 rounded-xl border text-left ${
                  betaMode === bm.id
                    ? 'border-cyan-500 bg-cyan-500/10'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="font-bold text-xs">{bm.title}</div>
                <div className="text-[11px] text-slate-500 mt-1">{bm.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerateScenarios}
          className="min-h-[40px] px-4 py-2 rounded-lg border border-cyan-500 text-cyan-600 dark:text-cyan-400 text-xs font-semibold"
        >
          Preview Proposed Test Scenarios & Workload Estimate
        </button>

        {scenarios.length > 0 && (
          <div className="space-y-2 pt-2">
            {estRange && (
              <div className="text-xs text-slate-500">
                Estimated Worker Window (workload-dependent, non-guaranteed):{' '}
                <strong className="font-mono">
                  ~{estRange[0]}s – {estRange[1]}s
                </strong>
              </div>
            )}
            {scenarios.map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
              >
                <div>
                  <span className="uppercase font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 mr-2">
                    {s.category}
                  </span>
                  <strong>{s.title}</strong>
                </div>
                <span className="text-slate-500">{s.expectedOutcome}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="aua-card p-5 space-y-4">
        <label className="flex items-start gap-2.5 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={scopeApproved}
            onChange={(e) => setScopeApproved(e.target.checked)}
            className="mt-0.5 w-4 h-4"
          />
          <span>{t.audit.approveScopeLabel}</span>
        </label>

        <button
          type="submit"
          disabled={launching}
          data-testid="beta-launch-btn"
          className="w-full min-h-[46px] rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-sm transition"
        >
          {launching ? 'Launching Beta Suite...' : 'Launch Beta Feature Testing & Generate Readiness Report'}
        </button>
      </div>
    </form>
  );
}

export default function BetaTestingPage() {
  const { t } = usePlatform();
  return (
    <AppShell title={t.beta.title} subtitle={t.beta.subtitle}>
      <Suspense fallback={<div className="text-sm">Loading...</div>}>
        <BetaTestingContent />
      </Suspense>
    </AppShell>
  );
}

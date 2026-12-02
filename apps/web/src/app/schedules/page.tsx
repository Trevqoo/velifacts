'use client';

import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { usePlatform } from '../../context/PlatformContext';
import { apiRequest } from '../../lib/api';

export default function SchedulesPage() {
  const { t } = usePlatform();
  const [projects, setProjects] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [projectId, setProjectId] = useState('');
  const [name, setName] = useState('');
  const [triggerType, setTriggerType] = useState('weekly');
  const [webhookSecret, setWebhookSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    const [p, s] = await Promise.all([apiRequest('/projects'), apiRequest('/schedules')]);
    const list = p.projects || [];
    setProjects(list);
    if (!projectId && list[0]) setProjectId(list[0].id);
    setSchedules(s.schedules || []);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setWebhookSecret(null);
    try {
      const res = await apiRequest('/schedules', {
        method: 'POST',
        body: JSON.stringify({
          projectId,
          name,
          triggerType,
          mode: 'complete_intelligent',
          notifyMinSeverity: 'high'
        })
      });
      if (res.schedule.webhookTokenOnce) {
        setWebhookSecret(
          `POST /api/v1/webhooks/schedule/${res.schedule.id}  (Header X-AUA-Webhook-Token: ${res.schedule.webhookTokenOnce})`
        );
      }
      setName('');
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <AppShell
      title={t.nav.schedules}
      subtitle="Automate recurring audits (Daily, Weekly, Monthly) or trigger post-deployment, Git push, and pre-release checks without duplicate scans."
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleCreate} className="aua-card p-6 space-y-4">
          <h2 className="font-bold text-sm">Create Automated Audit Schedule</h2>
          {error && <div className="p-3 rounded-lg bg-rose-500/10 text-rose-500 text-xs">{error}</div>}
          {webhookSecret && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs font-mono break-all">
              Save One-Time Webhook Trigger: {webhookSecret}
            </div>
          )}

          <div>
            <label htmlFor="schProj" className="block text-xs font-semibold mb-1">
              Project
            </label>
            <select
              id="schProj"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="schName" className="block text-xs font-semibold mb-1">
              Schedule Name *
            </label>
            <input
              id="schName"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Weekly Production Security & Mobile Check"
              className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>

          <div>
            <label htmlFor="schTrigger" className="block text-xs font-semibold mb-1">
              Trigger Cadence
            </label>
            <select
              id="schTrigger"
              value={triggerType}
              onChange={(e) => setTriggerType(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="post_deploy">After Deployment (Webhook)</option>
              <option value="git_push">After Git Commit / PR (Webhook)</option>
              <option value="pre_release">Before Planned Release (Webhook)</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={!projectId}
            className="w-full min-h-[44px] rounded-xl bg-brand-600 text-white text-sm font-semibold disabled:opacity-50"
          >
            Save Schedule
          </button>
        </form>

        <div className="aua-card p-6 space-y-3">
          <h2 className="font-bold text-sm">Active Schedules</h2>
          {schedules.length === 0 ? (
            <p className="text-xs text-slate-500">No schedules configured yet.</p>
          ) : (
            schedules.map((s) => (
              <div
                key={s.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="font-semibold text-xs">{s.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {s.project_name} · {s.trigger_type.toUpperCase()} · Next:{' '}
                    {s.next_run_at ? new Date(s.next_run_at).toLocaleString() : 'Webhook Event'}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Delete schedule"
                  onClick={async () => {
                    await apiRequest(`/schedules/${s.id}`, { method: 'DELETE' });
                    await loadAll();
                  }}
                  className="min-w-[36px] min-h-[36px] rounded-lg text-rose-500 flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { PlusCircle, PlayCircle, Trash2, FlaskConical } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { usePlatform } from '../../context/PlatformContext';
import { apiRequest } from '../../lib/api';

export default function ProjectsPage() {
  const { t } = usePlatform();
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    apiRequest('/projects')
      .then((res) => setProjects(res.projects || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleDelete = async (id: string) => {
    await apiRequest(`/projects/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <AppShell
      title={t.projects.title}
      subtitle={t.projects.subtitle}
      actions={
        <Link
          href="/projects/new"
          data-testid="projects-add-btn"
          className="min-h-[42px] px-4 py-2 rounded-lg bg-brand-600 text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <PlusCircle className="w-4 h-4" />
          <span>{t.nav.addProject}</span>
        </Link>
      }
    >
      {loading ? (
        <div className="aua-card p-8 text-center text-sm">{t.common.loading}</div>
      ) : projects.length === 0 ? (
        <div className="aua-card p-10 text-center space-y-4">
          <p className="text-sm text-slate-500">{t.projects.empty}</p>
          <Link
            href="/projects/new"
            className="inline-flex min-h-[44px] items-center px-5 py-2.5 rounded-lg bg-brand-600 text-white text-sm font-semibold"
          >
            {t.nav.addProject}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {projects.map((p) => (
            <div key={p.id} className="aua-card p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-base">{p.name}</h2>
                    <div className="text-xs text-slate-500 font-mono break-all">
                      {p.target_url || p.repo_url || p.connection_type.toUpperCase()}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-md text-[11px] font-bold uppercase bg-brand-500/15 text-brand-500">
                    {p.connection_type}
                  </span>
                </div>

                {p.description && <p className="text-xs text-slate-500">{p.description}</p>}

                {p.detectedStack?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {p.detectedStack.slice(0, 6).map((st: string) => (
                      <span
                        key={st}
                        className="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[11px]"
                      >
                        {st}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs text-slate-500">
                  Audits: <strong className="font-mono">{p.total_audits || 0}</strong>
                  {p.latest_score != null && (
                    <span className="ml-2 text-emerald-500 font-bold font-mono">
                      Score: {p.latest_score}/100
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href={`/audits/new?projectId=${p.id}`}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    Audit
                  </Link>
                  <Link
                    href={`/beta-testing?projectId=${p.id}`}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1"
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    Beta
                  </Link>
                  <button
                    type="button"
                    aria-label="Delete project"
                    onClick={() => handleDelete(p.id)}
                    className="min-w-[38px] min-h-[38px] rounded-lg text-rose-500 hover:bg-rose-500/10 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}

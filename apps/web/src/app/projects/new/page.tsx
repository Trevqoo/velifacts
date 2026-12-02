'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { EnvironmentType, ProjectConnectionType } from '@aua/shared';
import { AppShell } from '../../../components/AppShell';
import { usePlatform } from '../../../context/PlatformContext';
import { apiRequest } from '../../../lib/api';

export default function AddProjectPage() {
  const { t } = usePlatform();
  const router = useRouter();

  const [connectionType, setConnectionType] = useState<ProjectConnectionType>('url');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [repoBranch, setRepoBranch] = useState('main');
  const [openapiSpec, setOpenapiSpec] = useState('');
  const [environmentType, setEnvironmentType] = useState<EnvironmentType>('staging');
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const connectionTabs: Array<{ id: ProjectConnectionType; label: string }> = [
    { id: 'url', label: 'Website URL' },
    { id: 'github', label: 'GitHub Repo' },
    { id: 'zip', label: 'ZIP Source Upload' },
    { id: 'openapi', label: 'OpenAPI / API' },
    { id: 'cli', label: 'Local CLI' },
    { id: 'mobile', label: 'Mobile (Roadmap)' },
    { id: 'infrastructure', label: 'Infrastructure' }
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      if (connectionType === 'zip') {
        if (!zipFile) {
          throw new Error('Please choose a .zip project archive to inspect and upload.');
        }
        const fd = new FormData();
        fd.append('archive', zipFile);
        fd.append('name', name);
        fd.append('description', description);
        fd.append('environmentType', environmentType);
        if (targetUrl) fd.append('targetUrl', targetUrl);

        const created = await apiRequest('/projects/upload-zip', {
          method: 'POST',
          body: fd
        });
        router.push(`/audits/new?projectId=${created.project.id}`);
        return;
      }

      const created = await apiRequest('/projects', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description,
          connectionType,
          targetUrl: targetUrl || undefined,
          repoUrl: repoUrl || undefined,
          repoBranch,
          openapiSpecJson: openapiSpec || undefined,
          environmentType
        })
      });
      router.push(`/audits/new?projectId=${created.project.id}`);
    } catch (err: any) {
      setError(err.message || 'Failed to create project.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title={t.nav.addProject}
      subtitle="Connect a public website, GitHub repository, validated ZIP archive, or OpenAPI specification."
    >
      <div className="max-w-3xl space-y-6">
        <div className="flex flex-wrap gap-2">
          {connectionTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              data-testid={`conn-tab-${tab.id}`}
              onClick={() => setConnectionType(tab.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                connectionType === tab.id
                  ? 'bg-brand-600 text-white'
                  : 'aua-card text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="aua-card p-6 space-y-4">
          {error && (
            <div
              role="alert"
              data-testid="project-create-error"
              className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-medium"
            >
              {error}
            </div>
          )}

          {connectionType === 'url' && (
            <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300">
              {t.projects.urlLimitation}
            </div>
          )}

          {connectionType === 'mobile' && (
            <div className="p-3.5 rounded-lg bg-sky-500/10 border border-sky-500/30 text-xs">
              Mobile Application Scope: Upload Android/iOS source via ZIP or connect GitHub for static code & manifest analysis today; cloud emulator & physical device farm execution are planned in Phase 3.
            </div>
          )}

          <div>
            <label htmlFor="projName" className="block text-xs font-semibold mb-1">
              Project Name *
            </label>
            <input
              id="projName"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Acme Customer Portal"
              className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>

          {(connectionType === 'url' || connectionType === 'openapi' || connectionType === 'zip') && (
            <div>
              <label htmlFor="targetUrl" className="block text-xs font-semibold mb-1">
                Target HTTP/HTTPS URL {connectionType === 'url' ? '*' : '(Optional live URL)'}
              </label>
              <input
                id="targetUrl"
                type="url"
                required={connectionType === 'url'}
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
              />
            </div>
          )}

          {connectionType === 'github' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="repoUrl" className="block text-xs font-semibold mb-1">
                  GitHub Repository URL *
                </label>
                <input
                  id="repoUrl"
                  type="url"
                  required
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/owner/repository"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="repoBranch" className="block text-xs font-semibold mb-1">
                  Branch
                </label>
                <input
                  id="repoBranch"
                  type="text"
                  value={repoBranch}
                  onChange={(e) => setRepoBranch(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
                />
              </div>
            </div>
          )}

          {connectionType === 'zip' && (
            <div>
              <label htmlFor="zipUpload" className="block text-xs font-semibold mb-1">
                Project Source ZIP Archive (Max 25 MB, Zip-Slip & Zip-Bomb Protected) *
              </label>
              <input
                id="zipUpload"
                type="file"
                accept=".zip,application/zip"
                required
                onChange={(e) => setZipFile(e.target.files?.[0] || null)}
                className="w-full min-h-[42px] text-xs file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-brand-600 file:text-white file:font-semibold"
              />
            </div>
          )}

          {connectionType === 'openapi' && (
            <div>
              <label htmlFor="openapiSpec" className="block text-xs font-semibold mb-1">
                OpenAPI 3.x Document (JSON or YAML)
              </label>
              <textarea
                id="openapiSpec"
                rows={6}
                value={openapiSpec}
                onChange={(e) => setOpenapiSpec(e.target.value)}
                placeholder={'openapi: 3.0.3\ninfo:\n  title: Sample API\n  version: 1.0.0'}
                className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs font-mono"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="envType" className="block text-xs font-semibold mb-1">
                Target Environment Classification
              </label>
              <select
                id="envType"
                value={environmentType}
                onChange={(e) => setEnvironmentType(e.target.value as EnvironmentType)}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="sandbox">Sandbox</option>
                <option value="staging">Staging</option>
                <option value="production">Production (Safe Non-Destructive Default)</option>
                <option value="local">Local</option>
              </select>
            </div>
            <div>
              <label htmlFor="projDesc" className="block text-xs font-semibold mb-1">
                Notes / Business Context
              </label>
              <input
                id="projDesc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            data-testid="project-submit-btn"
            className="w-full min-h-[46px] rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-semibold text-sm transition"
          >
            {saving ? 'Validating & Connecting...' : 'Connect Project & Configure Audit →'}
          </button>
        </form>
      </div>
    </AppShell>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { ShieldCheck, RotateCw, Ban } from 'lucide-react';
import type { AccessMethod } from '@aua/shared';
import { AppShell } from '../../components/AppShell';
import { usePlatform } from '../../context/PlatformContext';
import { apiRequest } from '../../lib/api';

export default function SmartAccessPage() {
  const { t } = usePlatform();
  const [projects, setProjects] = useState<any[]>([]);
  const [credentials, setCredentials] = useState<any[]>([]);
  const [projectId, setProjectId] = useState('');
  const [label, setLabel] = useState('');
  const [accessMethod, setAccessMethod] = useState<AccessMethod>('test_account');
  const [roleName, setRoleName] = useState('qa_tester');
  const [username, setUsername] = useState('');
  const [secretValue, setSecretValue] = useState('');
  const [scopeConfirmed, setScopeConfirmed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const loadAll = async () => {
    const [pRes, cRes] = await Promise.all([
      apiRequest('/projects'),
      apiRequest('/access-credentials')
    ]);
    const pList = pRes.projects || [];
    setProjects(pList);
    if (!projectId && pList[0]) setProjectId(pList[0].id);
    setCredentials(cRes.credentials || []);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    await apiRequest('/access-credentials', {
      method: 'POST',
      body: JSON.stringify({
        projectId,
        label,
        accessMethod,
        roleName,
        secretPayload: {
          username,
          token: secretValue,
          password: secretValue
        },
        scopeConfirmed
      })
    });
    setLabel('');
    setUsername('');
    setSecretValue('');
    setMessage('Credential encrypted with AES-256-GCM and stored in isolated vault.');
    await loadAll();
  };

  const handleRevoke = async (id: string) => {
    await apiRequest(`/access-credentials/${id}/revoke`, { method: 'POST' });
    await loadAll();
  };

  const handleRotate = async (id: string) => {
    const nextSecret = window.prompt('Enter new rotated secret / password:');
    if (!nextSecret) return;
    await apiRequest(`/access-credentials/${id}/rotate`, {
      method: 'POST',
      body: JSON.stringify({ secretPayload: { token: nextSecret, password: nextSecret } })
    });
    await loadAll();
  };

  return (
    <AppShell
      title={t.nav.smartAccess}
      subtitle="Configure minimum necessary test access. Credentials are encrypted with AES-256-GCM, stored separately from reports, and can be rotated or revoked at any time."
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSave} className="aua-card p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold text-sm">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Add Encrypted Test Access Credential</span>
          </div>

          {message && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs">
              {message}
            </div>
          )}

          <div>
            <label htmlFor="vaultProj" className="block text-xs font-semibold mb-1">
              Project
            </label>
            <select
              id="vaultProj"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="vaultLabel" className="block text-xs font-semibold mb-1">
                Credential Label *
              </label>
              <input
                id="vaultLabel"
                type="text"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Staging Synthetic Buyer"
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <div>
              <label htmlFor="vaultMethod" className="block text-xs font-semibold mb-1">
                Access Method
              </label>
              <select
                id="vaultMethod"
                value={accessMethod}
                onChange={(e) => setAccessMethod(e.target.value as AccessMethod)}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="test_account">Dedicated Synthetic Test Account</option>
                <option value="multi_role_accounts">Role-Specific Test Account</option>
                <option value="api_token">Read-Only / Test API Token</option>
                <option value="git_token">Fine-Grained Git Token (Contents:Read)</option>
                <option value="staging_env">Staging Access Token</option>
                <option value="sandbox_env">Sandbox Credential</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="vaultRole" className="block text-xs font-semibold mb-1">
                Role Identifier
              </label>
              <input
                id="vaultRole"
                type="text"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <div>
              <label htmlFor="vaultUser" className="block text-xs font-semibold mb-1">
                Synthetic Username / Email (if account)
              </label>
              <input
                id="vaultUser"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="qa-bot@example.invalid"
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="vaultSecret" className="block text-xs font-semibold mb-1">
              Secret Password or Token (Write-Only — Never Displayed Back) *
            </label>
            <input
              id="vaultSecret"
              type="password"
              required
              value={secretValue}
              onChange={(e) => setSecretValue(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              required
              checked={scopeConfirmed}
              onChange={(e) => setScopeConfirmed(e.target.checked)}
              className="mt-0.5 w-4 h-4"
            />
            <span>
              I confirm this is an authorized synthetic test credential and contains no real customer payment instrument.
            </span>
          </label>

          <button
            type="submit"
            disabled={!projectId}
            className="w-full min-h-[44px] rounded-xl bg-brand-600 text-white font-semibold text-sm disabled:opacity-50"
          >
            Encrypt & Save to Vault
          </button>
        </form>

        <div className="aua-card p-6 space-y-4">
          <h2 className="font-bold text-sm">Stored Vault Entries (Secrets Redacted)</h2>
          {credentials.length === 0 ? (
            <p className="text-xs text-slate-500">
              No credentials stored. Public URL audits require zero credentials!
            </p>
          ) : (
            <div className="space-y-2.5">
              {credentials.map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-xs">{c.label}</div>
                    <div className="text-[11px] text-slate-500">
                      {c.access_method} · role: {c.role_name} · Key v{c.key_version} ·{' '}
                      <strong className={c.status === 'active' ? 'text-emerald-500' : 'text-rose-500'}>
                        {c.status.toUpperCase()}
                      </strong>
                    </div>
                  </div>
                  {c.status === 'active' && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleRotate(c.id)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs flex items-center gap-1"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        Rotate
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRevoke(c.id)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-rose-500/40 text-rose-500 text-xs flex items-center gap-1"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Revoke
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

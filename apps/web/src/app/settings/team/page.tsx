'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '../../../components/AppShell';
import { usePlatform } from '../../../context/PlatformContext';
import { apiRequest } from '../../../lib/api';

export default function TeamSettingsPage() {
  const { t } = usePlatform();
  const [members, setMembers] = useState<any[]>([]);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('auditor');
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    apiRequest('/team/members')
      .then((res) => setMembers(res.members || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/team/members', {
        method: 'POST',
        body: JSON.stringify({ email, fullName, role })
      });
      setEmail('');
      setFullName('');
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <AppShell title={t.nav.teamSettings} subtitle="Role-Based Access Control (Owner, Admin, Auditor, Developer, Viewer).">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleInvite} className="aua-card p-6 space-y-4">
          <h2 className="font-bold text-sm">Add Workspace Member</h2>
          {error && <div className="p-3 rounded-lg bg-rose-500/10 text-rose-500 text-xs">{error}</div>}
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Colleague Full Name"
            className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="colleague@company.example"
            className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
          />
          <select
            aria-label="Member Role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          >
            <option value="admin">Admin</option>
            <option value="auditor">Auditor</option>
            <option value="developer">Developer</option>
            <option value="viewer">Viewer (Read-Only)</option>
          </select>
          <button type="submit" className="w-full min-h-[42px] rounded-xl bg-brand-600 text-white text-xs font-semibold">
            Add Member
          </button>
        </form>

        <div className="aua-card p-6 space-y-3">
          <h2 className="font-bold text-sm">Active Workspace Members ({members.length})</h2>
          {members.map((m) => (
            <div key={m.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <div>
                <div className="font-semibold">{m.full_name}</div>
                <div className="text-slate-500">{m.email}</div>
              </div>
              <span className="px-2 py-0.5 rounded uppercase font-bold bg-brand-500/15 text-brand-500">
                {m.role}
              </span>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}

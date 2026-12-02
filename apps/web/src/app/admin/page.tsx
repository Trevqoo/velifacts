'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck,
  Users,
  CreditCard,
  Activity,
  PauseCircle,
  PlayCircle,
  Gift,
  Search,
  RotateCcw,
  Save,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import type { PlanTier } from '@aua/shared';
import { AppShell } from '../../components/AppShell';
import { usePlatform } from '../../context/PlatformContext';
import { apiRequest } from '../../lib/api';

type AdminTab = 'users' | 'pricing' | 'telemetry';

export default function AdminConsolePage() {
  const { locale, t, refreshAuth } = usePlatform();
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [data, setData] = useState<any>(null);
  const [editablePlans, setEditablePlans] = useState<Record<string, any>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadAdminOverview = useCallback(async () => {
    setError(null);
    try {
      const res = await apiRequest<any>('/admin/overview');
      setData(res);
      if (res?.plans) {
        setEditablePlans(JSON.parse(JSON.stringify(res.plans)));
      }
    } catch (err: any) {
      try {
        await apiRequest('/admin/claim-founder', { method: 'POST' });
        const retryRes = await apiRequest<any>('/admin/overview');
        setData(retryRes);
        if (retryRes?.plans) {
          setEditablePlans(JSON.parse(JSON.stringify(retryRes.plans)));
        }
      } catch {
        setError(err.message || 'Access denied');
      }
    }
  }, []);

  useEffect(() => {
    loadAdminOverview();
  }, [loadAdminOverview]);

  const handleClaimFounder = async () => {
    setBusyId('claim-founder');
    try {
      await apiRequest('/admin/claim-founder', { method: 'POST' });
      await refreshAuth();
      await loadAdminOverview();
      showToast(
        locale === 'fr'
          ? 'Privilèges Super-Admin Fondateur activés avec succès.'
          : 'Founder Super-Admin privileges activated.'
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleUserPause = async (userRow: any) => {
    const nextSuspended = !userRow.is_suspended;
    setBusyId(`pause-${userRow.id}`);
    try {
      await apiRequest(`/admin/users/${userRow.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ suspended: nextSuspended })
      });
      await loadAdminOverview();
      showToast(
        nextSuspended
          ? locale === 'fr'
            ? `Compte ${userRow.email} mis en pause (sessions révoquées).`
            : `Account ${userRow.email} paused.`
          : locale === 'fr'
            ? `Accès rétabli pour ${userRow.email}.`
            : `Access restored for ${userRow.email}.`
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateTenantAccess = async (
    tenantId: string,
    planTier: PlanTier,
    freeFullAccess: boolean
  ) => {
    setBusyId(`access-${tenantId}`);
    try {
      await apiRequest(`/admin/tenants/${tenantId}/access`, {
        method: 'PATCH',
        body: JSON.stringify({ planTier, freeFullAccess })
      });
      await loadAdminOverview();
      showToast(
        freeFullAccess
          ? locale === 'fr'
            ? 'Accès Gratuit Illimité (VIP Enterprise) activé pour ce compte.'
            : 'Free Unlimited Full Access granted.'
          : locale === 'fr'
            ? `Offre mise à jour vers ${planTier.toUpperCase()}.`
            : `Plan updated to ${planTier.toUpperCase()}.`
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePricing = async () => {
    setBusyId('save-pricing');
    try {
      const res = await apiRequest<{ plans: any }>('/admin/pricing', {
        method: 'PUT',
        body: JSON.stringify({ plans: editablePlans })
      });
      if (res?.plans) {
        setEditablePlans(JSON.parse(JSON.stringify(res.plans)));
      }
      await loadAdminOverview();
      showToast(
        locale === 'fr'
          ? 'Nouveaux tarifs et quotas publiés en direct sur tout le site (/pricing).'
          : 'New pricing and plan quotas published live across the platform.'
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleResetPricing = async () => {
    setBusyId('reset-pricing');
    try {
      const res = await apiRequest<{ plans: any }>('/admin/pricing', {
        method: 'DELETE'
      });
      if (res?.plans) {
        setEditablePlans(JSON.parse(JSON.stringify(res.plans)));
      }
      await loadAdminOverview();
      showToast(
        locale === 'fr'
          ? 'Tarifs et quotas réinitialisés aux valeurs par défaut.'
          : 'Pricing and quotas reset to defaults.'
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const filteredUsers = (data?.users || []).filter((u: any) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      String(u.email || '').toLowerCase().includes(q) ||
      String(u.full_name || '').toLowerCase().includes(q) ||
      String(u.tenant_name || '').toLowerCase().includes(q)
    );
  });

  return (
    <AppShell
      title={t.nav.adminConsole}
      subtitle={
        locale === 'fr'
          ? 'Centre de contrôle Super-Admin : gestion des comptes inscrits, mise en pause / réactivation, attribution d’accès gratuit illimité et modification des tarifs en direct.'
          : locale === 'de'
            ? 'Super-Admin-Kontrollzentrum: Benutzerkonten verwalten, pausieren/reaktivieren, kostenlosen Vollzugriff gewähren und Preise live anpassen.'
            : 'Super-Admin Control Center: manage registered accounts, pause/restore access, grant free unlimited full access, and edit live platform pricing.'
      }
    >
      {toast && (
        <div className="mb-5 p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && !data && (
        <div className="aua-card p-6 space-y-4">
          <div className="flex items-start gap-3 text-rose-500 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">{error}</div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                {locale === 'fr'
                  ? 'En tant que propriétaire de cet environnement, vous pouvez activer vos privilèges Super-Admin Fondateur en un clic pour gérer tous les utilisateurs et les tarifs.'
                  : 'As the workspace owner, you can activate Founder Super-Admin privileges in one click to manage all accounts and pricing.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="claim-founder-admin-btn"
            disabled={busyId === 'claim-founder'}
            onClick={handleClaimFounder}
            className="min-h-[42px] px-5 py-2.5 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 transition inline-flex items-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>
              {locale === 'fr'
                ? 'Activer mes privilèges Super-Admin Fondateur'
                : 'Activate Founder Super-Admin Privileges'}
            </span>
          </button>
        </div>
      )}

      {data && (
        <div className="space-y-6">
          {/* Top KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="aua-card p-5">
              <div className="text-xs text-zinc-500">
                {locale === 'fr' ? 'Comptes Utilisateurs Inscrits' : 'Registered Users'}
              </div>
              <div className="text-2xl font-semibold font-mono mt-1">
                {data.users?.length || 0}
              </div>
              <div className="text-[11px] text-emerald-500 mt-1">
                {(data.users || []).filter((u: any) => !u.is_suspended).length}{' '}
                {locale === 'fr' ? 'actifs' : 'active'} ·{' '}
                {(data.users || []).filter((u: any) => Boolean(u.is_suspended)).length}{' '}
                {locale === 'fr' ? 'en pause' : 'paused'}
              </div>
            </div>

            <div className="aua-card p-5">
              <div className="text-xs text-zinc-500">
                {locale === 'fr' ? 'Organisations / Espaces' : 'Workspaces / Tenants'}
              </div>
              <div className="text-2xl font-semibold font-mono mt-1">
                {data.tenants?.length || 0}
              </div>
              <div className="text-[11px] text-sky-500 mt-1">
                {(data.tenants || []).filter((tRow: any) => Boolean(tRow.free_full_access)).length}{' '}
                {locale === 'fr' ? 'en Accès Gratuit Illimité (VIP)' : 'with Free Full Access'}
              </div>
            </div>

            <div className="aua-card p-5">
              <div className="text-xs text-zinc-500">
                {locale === 'fr' ? 'Workers Chromium Actifs' : 'Worker Pool Concurrency'}
              </div>
              <div className="text-2xl font-semibold font-mono mt-1 text-emerald-500">
                {data.workerRuntime.activeSlots} / {data.workerRuntime.maxConcurrency}
              </div>
              <div className="text-[11px] text-zinc-400 mt-1">Playwright Headless Engine</div>
            </div>

            <div className="aua-card p-5">
              <div className="text-xs text-zinc-500">
                {locale === 'fr' ? 'Moteur Base de Données' : 'Database Engine'}
              </div>
              <div className="text-2xl font-semibold uppercase font-mono mt-1">
                {data.databaseDialect}
              </div>
              <div className="text-[11px] text-zinc-400 mt-1">ACID + Multi-Tenant Isolation</div>
            </div>
          </div>

          {/* Admin Workspace Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 dark:border-white/10 pb-3">
            <button
              type="button"
              data-testid="admin-tab-users"
              onClick={() => setActiveTab('users')}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition ${
                activeTab === 'users'
                  ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                  : 'aua-card text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>
                {locale === 'fr'
                  ? '1. Comptes Inscrits, Pause & Accès Gratuit'
                  : locale === 'de'
                    ? '1. Benutzerkonten, Pause & Vollzugriff'
                    : '1. Registered Users, Pause & Free Access'}
              </span>
            </button>

            <button
              type="button"
              data-testid="admin-tab-pricing"
              onClick={() => setActiveTab('pricing')}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition ${
                activeTab === 'pricing'
                  ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                  : 'aua-card text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>
                {locale === 'fr'
                  ? '2. Gestion des Tarifs & Quotas (/pricing)'
                  : locale === 'de'
                    ? '2. Preise & Kontingente verwalten'
                    : '2. Live Pricing & Plan Quotas'}
              </span>
            </button>

            <button
              type="button"
              data-testid="admin-tab-telemetry"
              onClick={() => setActiveTab('telemetry')}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition ${
                activeTab === 'telemetry'
                  ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                  : 'aua-card text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>
                {locale === 'fr'
                  ? '3. Journal de Sécurité & Télémétrie'
                  : locale === 'de'
                    ? '3. Sicherheitsprotokoll & Telemetrie'
                    : '3. Security Audit Log & Telemetry'}
              </span>
            </button>
          </div>

          {/* TAB 1: USERS, PAUSE/RESTORE & FREE FULL ACCESS */}
          {activeTab === 'users' && (
            <div className="aua-card p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-base">
                    {locale === 'fr'
                      ? 'Annuaire des Comptes Clients & Contrôle d’Accès'
                      : 'Registered Client Accounts & Access Control'}
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    {locale === 'fr'
                      ? 'Mettez un compte en pause, redonnez-lui accès ou accordez-lui un accès 100 % gratuit illimité à toute la plateforme.'
                      : 'Pause any account, restore its access, or grant 100% free unlimited full access to the entire platform.'}
                  </p>
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      locale === 'fr'
                        ? 'Rechercher nom, email, société...'
                        : 'Search name, email, workspace...'
                    }
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 dark:border-white/10 bg-transparent text-xs focus:outline-none"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-white/10 text-[11px] font-mono uppercase text-zinc-500">
                      <th className="py-3 px-3">
                        {locale === 'fr' ? 'Utilisateur' : 'User'}
                      </th>
                      <th className="py-3 px-3">
                        {locale === 'fr' ? 'Organisation & Activité' : 'Workspace & Usage'}
                      </th>
                      <th className="py-3 px-3">
                        {locale === 'fr' ? 'Statut' : 'Status'}
                      </th>
                      <th className="py-3 px-3">
                        {locale === 'fr' ? 'Offre / Plan' : 'Plan Tier'}
                      </th>
                      <th className="py-3 px-3 text-right">
                        {locale === 'fr' ? 'Actions Administrateur' : 'Admin Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-white/[0.06]">
                    {filteredUsers.map((u: any) => {
                      const isPaused = Boolean(u.is_suspended);
                      const isVip = Boolean(u.free_full_access);
                      return (
                        <tr key={u.id} className="hover:bg-zinc-50/60 dark:hover:bg-white/[0.02]">
                          <td className="py-3.5 px-3">
                            <div className="font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                              <span>{u.full_name}</span>
                              {Boolean(u.is_platform_admin) && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-zinc-900 text-white dark:bg-white dark:text-zinc-950">
                                  SUPER-ADMIN
                                </span>
                              )}
                            </div>
                            <div className="text-zinc-500 font-mono text-[11px] mt-0.5">{u.email}</div>
                            <div className="text-[10px] text-zinc-400 mt-0.5">
                              {new Date(u.created_at).toLocaleDateString()}
                            </div>
                          </td>

                          <td className="py-3.5 px-3">
                            <div className="font-medium text-zinc-800 dark:text-zinc-200">
                              {u.tenant_name || '—'}
                            </div>
                            <div className="text-[11px] text-zinc-500 mt-0.5">
                              {u.project_count || 0} {locale === 'fr' ? 'projets' : 'projects'} ·{' '}
                              {u.audit_count || 0} audits
                            </div>
                          </td>

                          <td className="py-3.5 px-3">
                            {isPaused ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-600 dark:text-rose-400">
                                <PauseCircle className="w-3.5 h-3.5" />
                                {locale === 'fr' ? 'En pause (Suspendu)' : 'Paused'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {locale === 'fr' ? 'Actif' : 'Active'}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-3">
                            <div className="flex flex-col gap-1.5">
                              {isVip && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 w-fit">
                                  <Gift className="w-3 h-3" />
                                  {locale === 'fr' ? 'ACCÈS GRATUIT ILLIMITÉ' : 'FREE FULL ACCESS'}
                                </span>
                              )}
                              {u.tenant_id && (
                                <select
                                  aria-label={`Plan for ${u.email}`}
                                  data-testid={`admin-plan-select-${u.tenant_id}`}
                                  value={u.plan_tier || 'free'}
                                  disabled={busyId === `access-${u.tenant_id}`}
                                  onChange={(e) =>
                                    handleUpdateTenantAccess(
                                      u.tenant_id,
                                      e.target.value as PlanTier,
                                      isVip
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-900 text-xs font-semibold uppercase w-36"
                                >
                                  <option value="free">FREE</option>
                                  <option value="starter">STARTER</option>
                                  <option value="pro">PRO</option>
                                  <option value="business">BUSINESS</option>
                                  <option value="enterprise">ENTERPRISE</option>
                                </select>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-3 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-2">
                              {u.tenant_id && (
                                <button
                                  type="button"
                                  data-testid={`admin-toggle-vip-${u.tenant_id}`}
                                  disabled={busyId === `access-${u.tenant_id}`}
                                  onClick={() =>
                                    handleUpdateTenantAccess(
                                      u.tenant_id,
                                      !isVip ? 'enterprise' : 'free',
                                      !isVip
                                    )
                                  }
                                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 border transition ${
                                    isVip
                                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                      : 'border-zinc-200 dark:border-white/10 hover:border-zinc-400 text-zinc-700 dark:text-zinc-300'
                                  }`}
                                >
                                  <Gift className="w-3.5 h-3.5" />
                                  <span>
                                    {isVip
                                      ? locale === 'fr'
                                        ? 'Retirer accès gratuit'
                                        : 'Revoke Free VIP'
                                      : locale === 'fr'
                                        ? 'Accès Gratuit Total'
                                        : 'Grant Free Full Access'}
                                  </span>
                                </button>
                              )}

                              <button
                                type="button"
                                data-testid={`admin-toggle-pause-${u.id}`}
                                disabled={busyId === `pause-${u.id}`}
                                onClick={() => handleToggleUserPause(u)}
                                className={`min-h-[34px] px-3 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition ${
                                  isPaused
                                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                    : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                                }`}
                              >
                                {isPaused ? (
                                  <>
                                    <PlayCircle className="w-3.5 h-3.5" />
                                    <span>{locale === 'fr' ? 'Redonner accès' : 'Restore Access'}</span>
                                  </>
                                ) : (
                                  <>
                                    <PauseCircle className="w-3.5 h-3.5" />
                                    <span>{locale === 'fr' ? 'Mettre en pause' : 'Pause Account'}</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: DYNAMIC PRICING & QUOTAS EDITOR */}
          {activeTab === 'pricing' && (
            <div className="aua-card p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-white/10 pb-4">
                <div>
                  <h2 className="font-semibold text-base">
                    {locale === 'fr'
                      ? 'Configuration Dynamique des Tarifs & Quotas (/pricing)'
                      : 'Dynamic Pricing & Plan Quotas Configuration'}
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    {locale === 'fr'
                      ? 'Modifiez les prix affichés (FR / EN / DE) et les limites de chaque plan. Vos changements sont immédiatement appliqués sur tout le site.'
                      : 'Edit displayed prices (FR / EN / DE) and quotas for each plan. Changes apply immediately across the platform.'}
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={busyId === 'reset-pricing'}
                    onClick={handleResetPricing}
                    className="min-h-[38px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-white/[0.05] transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{locale === 'fr' ? 'Réinitialiser' : 'Reset defaults'}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="admin-save-pricing-btn"
                    disabled={busyId === 'save-pricing'}
                    onClick={handleSavePricing}
                    className="min-h-[38px] px-4 py-2 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {locale === 'fr' ? 'Enregistrer les nouveaux tarifs' : 'Save & Publish Pricing'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {(['free', 'starter', 'pro', 'business', 'enterprise'] as PlanTier[]).map((tier) => {
                  const p = editablePlans[tier];
                  if (!p) return null;
                  return (
                    <div
                      key={tier}
                      className="p-5 rounded-xl border border-zinc-200 dark:border-white/10 space-y-4 bg-zinc-50/40 dark:bg-white/[0.02]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold uppercase px-2.5 py-1 rounded bg-zinc-900 text-white dark:bg-white dark:text-zinc-950">
                          {tier}
                        </span>
                        <span className="text-xs font-semibold text-zinc-500">
                          {p.name?.[locale] || tier}
                        </span>
                      </div>

                      <div className="space-y-3 text-xs">
                        <div>
                          <label className="block text-[11px] text-zinc-500 mb-1">
                            {locale === 'fr' ? 'Libellé Prix Français (FR)' : 'Price Label (FR)'}
                          </label>
                          <input
                            type="text"
                            data-testid={`pricing-label-fr-${tier}`}
                            value={p.monthlyPriceLabel?.fr || ''}
                            onChange={(e) =>
                              setEditablePlans((prev) => ({
                                ...prev,
                                [tier]: {
                                  ...prev[tier],
                                  monthlyPriceLabel: {
                                    ...prev[tier].monthlyPriceLabel,
                                    fr: e.target.value
                                  }
                                }
                              }))
                            }
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-900 font-semibold"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-zinc-500 mb-1">
                              Price Label (EN)
                            </label>
                            <input
                              type="text"
                              value={p.monthlyPriceLabel?.en || ''}
                              onChange={(e) =>
                                setEditablePlans((prev) => ({
                                  ...prev,
                                  [tier]: {
                                    ...prev[tier],
                                    monthlyPriceLabel: {
                                      ...prev[tier].monthlyPriceLabel,
                                      en: e.target.value
                                    }
                                  }
                                }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-zinc-500 mb-1">
                              Preis-Label (DE)
                            </label>
                            <input
                              type="text"
                              value={p.monthlyPriceLabel?.de || ''}
                              onChange={(e) =>
                                setEditablePlans((prev) => ({
                                  ...prev,
                                  [tier]: {
                                    ...prev[tier],
                                    monthlyPriceLabel: {
                                      ...prev[tier].monthlyPriceLabel,
                                      de: e.target.value
                                    }
                                  }
                                }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-900"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <div>
                            <label className="block text-[11px] text-zinc-500 mb-1">
                              {locale === 'fr' ? 'Projets max' : 'Max Projects'}
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={p.maxProjects}
                              onChange={(e) =>
                                setEditablePlans((prev) => ({
                                  ...prev,
                                  [tier]: {
                                    ...prev[tier],
                                    maxProjects: Number(e.target.value)
                                  }
                                }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-900 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-zinc-500 mb-1">
                              {locale === 'fr' ? 'Audits / mois' : 'Audits / mo'}
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={p.maxAuditsPerMonth}
                              onChange={(e) =>
                                setEditablePlans((prev) => ({
                                  ...prev,
                                  [tier]: {
                                    ...prev[tier],
                                    maxAuditsPerMonth: Number(e.target.value)
                                  }
                                }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-900 font-mono"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-zinc-500 mb-1">
                              {locale === 'fr' ? 'Workers simultanés' : 'Workers'}
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={p.maxConcurrentJobs}
                              onChange={(e) =>
                                setEditablePlans((prev) => ({
                                  ...prev,
                                  [tier]: {
                                    ...prev[tier],
                                    maxConcurrentJobs: Number(e.target.value)
                                  }
                                }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-900 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-zinc-500 mb-1">
                              {locale === 'fr' ? 'Membres équipe' : 'Team seats'}
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={p.maxTeamMembers}
                              onChange={(e) =>
                                setEditablePlans((prev) => ({
                                  ...prev,
                                  [tier]: {
                                    ...prev[tier],
                                    maxTeamMembers: Number(e.target.value)
                                  }
                                }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-900 font-mono"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: SECURITY AUDIT LOG & TELEMETRY */}
          {activeTab === 'telemetry' && (
            <div className="aua-card p-6 space-y-3">
              <h2 className="font-semibold text-sm">
                {locale === 'fr'
                  ? 'Journal d’Audit de Sécurité Immuable'
                  : 'Recent Security Audit Log'}
              </h2>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {data.securityLogs.map((l: any) => (
                  <div
                    key={l.id}
                    className="p-3 rounded-lg border border-zinc-200 dark:border-white/10 text-xs font-mono flex flex-wrap items-center justify-between gap-2"
                  >
                    <span>
                      <strong>{l.action}</strong> ({l.resource_type}:{l.resource_id || '—'})
                    </span>
                    <span className="text-zinc-400">{new Date(l.created_at).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}

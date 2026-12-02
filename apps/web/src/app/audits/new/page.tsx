'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AUDIT_MODULES,
  AUDIT_PILLARS,
  AuditModuleId,
  AuditPillarId,
  AuthExplorationMode,
  computeSmartAccessAdvice
} from '@aua/shared';
import { UserCheck, UserPlus, Globe, Sparkles, SlidersHorizontal, KeyRound, PlusCircle, ExternalLink, X, CheckCircle2 } from 'lucide-react';
import { AppShell } from '../../../components/AppShell';
import { usePlatform } from '../../../context/PlatformContext';
import { apiRequest } from '../../../lib/api';

const DEFAULT_STARTER_PROJECTS = [
  {
    id: 'prj_demo_saas',
    name: 'Plateforme E-Commerce & SaaS (Production)',
    connection_type: 'url',
    target_url: 'https://demo-commerce.aua-cloud.io',
    environment_type: 'production'
  },
  {
    id: 'prj_demo_velifacts',
    name: 'VeliFacts Platform (Staging)',
    connection_type: 'url',
    target_url: 'https://velifacts.netlify.app',
    environment_type: 'staging'
  }
];

function NewAuditContent() {
  const { locale, t } = usePlatform();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [projects, setProjects] = useState<any[]>(DEFAULT_STARTER_PROJECTS);
  const [selectedProjectId, setSelectedProjectId] = useState('prj_demo_saas');
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickUrl, setQuickUrl] = useState('');
  const [quickEnv, setQuickEnv] = useState<'production' | 'staging' | 'development'>('production');
  const [quickCreating, setQuickCreating] = useState(false);
  const [mode, setMode] = useState<'complete_intelligent' | 'specialized'>('complete_intelligent');
  const [activePillarPreset, setActivePillarPreset] = useState<'all' | AuditPillarId>('all');
  const [showCustomModules, setShowCustomModules] = useState(false);
  const [selectedModules, setSelectedModules] = useState<AuditModuleId[]>(
    AUDIT_MODULES.map((m) => m.id)
  );
  const [expandedModule, setExpandedModule] = useState<string | null>(null);

  // Auth & Synthetic Account Creation State (default to full intelligent account + journey testing)
  const [authMode, setAuthMode] = useState<AuthExplorationMode>('register_and_login');
  const [credentials, setCredentials] = useState<any[]>([]);
  const [selectedCredIds, setSelectedCredIds] = useState<string[]>([]);
  const [useInlineAccount, setUseInlineAccount] = useState(false);
  const [inlineUsername, setInlineUsername] = useState('');
  const [inlinePassword, setInlinePassword] = useState('');
  const [inlineRole, setInlineRole] = useState('qa_tester');
  const [showUrlHints, setShowUrlHints] = useState(false);
  const [loginUrlHint, setLoginUrlHint] = useState('');
  const [signupUrlHint, setSignupUrlHint] = useState('');
  const [allowProdSyntheticSignup, setAllowProdSyntheticSignup] = useState(true);

  const [scopeApproved, setScopeApproved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [launching, setLaunching] = useState(false);

  useEffect(() => {
    const targetUrlParam = searchParams.get('targetUrl');
    let pendingTarget: any = null;
    if (typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem('pending_audit_target');
        if (stored) pendingTarget = JSON.parse(stored);
      } catch {}
    }

    const processLoadedList = (rawList: any[]) => {
      let list = Array.isArray(rawList) && rawList.length > 0 ? [...rawList] : [...DEFAULT_STARTER_PROJECTS];
      
      const effectiveTargetUrl = targetUrlParam || (pendingTarget?.mode === 'url' ? pendingTarget.target : null);
      if (effectiveTargetUrl && typeof effectiveTargetUrl === 'string' && effectiveTargetUrl.trim()) {
        const raw = effectiveTargetUrl.trim();
        const cleanUrl = raw.startsWith('http') ? raw : `https://${raw}`;
        let parsedName = cleanUrl;
        try {
          parsedName = new URL(cleanUrl).hostname.replace(/^www\./, '');
        } catch {}

        const existing = list.find((p: any) => p.target_url === cleanUrl);
        if (existing) {
          setSelectedProjectId(existing.id);
        } else {
          const dynamicProj = {
            id: `prj_${Date.now()}`,
            name: parsedName,
            connection_type: 'url',
            target_url: cleanUrl,
            environment_type: 'production',
            is_dynamic: true
          };
          list = [dynamicProj, ...list];
          setSelectedProjectId(dynamicProj.id);
        }
      } else {
        const qProj = searchParams.get('projectId');
        if (qProj && list.some((p: any) => p.id === qProj)) {
          setSelectedProjectId(qProj);
        } else if (list[0]) {
          setSelectedProjectId(list[0].id);
        }
      }
      setProjects(list);
    };

    apiRequest('/projects')
      .then((res) => {
        processLoadedList(res?.projects || []);
      })
      .catch(() => {
        processLoadedList([]);
      });
  }, [searchParams]);

  useEffect(() => {
    if (!selectedProjectId) return;
    apiRequest(`/access-credentials?projectId=${selectedProjectId}`)
      .then((res) => {
        const active = (res.credentials || []).filter((c: any) => c.status === 'active');
        setCredentials(active);
        if (active.length === 0) {
          setUseInlineAccount(true);
        } else {
          setUseInlineAccount(false);
        }
      })
      .catch(() => {});
  }, [selectedProjectId]);

  const currentProject = projects.find((p) => p.id === selectedProjectId);
  const advice = currentProject
    ? computeSmartAccessAdvice({
        connectionType: currentProject.connection_type,
        mode,
        modules: mode === 'complete_intelligent' ? AUDIT_MODULES.map((m) => m.id) : selectedModules,
        environmentType: currentProject.environment_type
      })
    : null;

  const selectAllPillars = () => {
    setActivePillarPreset('all');
    setMode('complete_intelligent');
    setSelectedModules(AUDIT_MODULES.map((m) => m.id));
  };

  const selectSinglePillar = (pillarId: AuditPillarId, modules: AuditModuleId[]) => {
    setActivePillarPreset(pillarId);
    setMode('specialized');
    setSelectedModules(modules);
  };

  const toggleModule = (id: AuditModuleId) => {
    setActivePillarPreset('all');
    setMode('specialized');
    setSelectedModules((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const handleQuickCreateProject = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!quickUrl.trim()) return;
    setQuickCreating(true);
    const cleanUrl = quickUrl.trim().startsWith('http') ? quickUrl.trim() : `https://${quickUrl.trim()}`;
    let derivedName = quickName.trim();
    if (!derivedName) {
      try {
        derivedName = new URL(cleanUrl).hostname.replace(/^www\./, '');
      } catch {
        derivedName = 'Nouveau Projet Web';
      }
    }

    try {
      const res = await apiRequest('/projects', {
        method: 'POST',
        body: JSON.stringify({
          name: derivedName,
          connectionType: 'url',
          targetUrl: cleanUrl,
          environmentType: quickEnv
        })
      });
      const created = res?.project || {
        id: `prj_${Date.now()}`,
        name: derivedName,
        connection_type: 'url',
        target_url: cleanUrl,
        environment_type: quickEnv
      };
      setProjects((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
      setSelectedProjectId(created.id);
    } catch {
      // Local fallback
      const localProj = {
        id: `prj_${Date.now()}`,
        name: derivedName,
        connection_type: 'url',
        target_url: cleanUrl,
        environment_type: quickEnv,
        is_dynamic: true
      };
      setProjects((prev) => [localProj, ...prev.filter((p) => p.id !== localProj.id)]);
      setSelectedProjectId(localProj.id);
    } finally {
      setQuickCreating(false);
      setShowQuickCreate(false);
      setQuickName('');
      setQuickUrl('');
    }
  };

  const handleProjectSelectChange = (val: string) => {
    if (val === '__new__') {
      setShowQuickCreate(true);
    } else {
      setSelectedProjectId(val);
      setShowQuickCreate(false);
    }
  };

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) {
      setError(
        locale === 'fr'
          ? 'Veuillez d’abord connecter ou sélectionner un projet.'
          : locale === 'de'
            ? 'Bitte verbinden oder wählen Sie zuerst ein Projekt.'
            : 'Connect a project first.'
      );
      return;
    }
    if (!scopeApproved) {
      setError(
        locale === 'fr'
          ? 'Veuillez cocher la case d’autorisation du périmètre avant de lancer l’audit.'
          : locale === 'de'
            ? 'Bitte bestätigen Sie vor dem Start das Kontrollkästchen zur Umfangsfreigabe.'
            : 'Please review and check the explicit scope authorization box before launching.'
      );
      return;
    }

    setError(null);
    setLaunching(true);
    try {
      const credIdsToSend = [...selectedCredIds];

      // Auto-encrypt & store inline test account if entered
      if (useInlineAccount && inlineUsername.trim() && inlinePassword) {
        const savedCred = await apiRequest('/access-credentials', {
          method: 'POST',
          body: JSON.stringify({
            projectId: selectedProjectId,
            label: `Test Account (${inlineUsername.trim()})`,
            accessMethod: 'test_account',
            roleName: inlineRole.trim() || 'qa_tester',
            secretPayload: {
              username: inlineUsername.trim(),
              email: inlineUsername.trim(),
              password: inlinePassword,
              token: inlinePassword
            },
            scopeConfirmed: true
          })
        });
        if (savedCred?.credential?.id) {
          credIdsToSend.push(savedCred.credential.id);
        }
      }

      // Ensure functionality module is included when testing login or synthetic sign-up
      let modulesForRun =
        mode === 'complete_intelligent' ? AUDIT_MODULES.map((m) => m.id) : [...selectedModules];
      if (authMode !== 'none' && !modulesForRun.includes('functionality')) {
        modulesForRun = ['functionality', ...modulesForRun];
      }

      const isProdTarget = (currentProject?.environment_type || 'production') === 'production';
      const needsSyntheticSignup =
        authMode === 'register_synthetic' || authMode === 'register_and_login';
      const safeNonDestructive =
        needsSyntheticSignup && (!isProdTarget || allowProdSyntheticSignup) ? false : true;

      let effectiveProjectId = selectedProjectId;
      if (currentProject?.is_dynamic) {
        try {
          const pRes = await apiRequest('/projects', {
            method: 'POST',
            body: JSON.stringify({
              name: currentProject.name,
              connectionType: currentProject.connection_type || 'url',
              targetUrl: currentProject.target_url,
              environmentType: currentProject.environment_type || 'production'
            })
          });
          if (pRes?.project?.id) {
            effectiveProjectId = pRes.project.id;
          }
        } catch {}
      }

      const res = await apiRequest('/audits', {
        method: 'POST',
        body: JSON.stringify({
          projectId: effectiveProjectId,
          mode,
          selectedModules: modulesForRun,
          environmentType: currentProject?.environment_type || 'production',
          safeNonDestructive,
          scopeApproved: true,
          accessCredentialIds: credIdsToSend,
          authExploration: {
            mode: authMode,
            loginUrlHint: loginUrlHint.trim() || undefined,
            signupUrlHint: signupUrlHint.trim() || undefined
          }
        })
      });
      router.push(`/audits/${res.audit.id}`);
    } catch (err: any) {
      setError(err.message || 'Failed to launch audit.');
    } finally {
      setLaunching(false);
    }
  };

  const isProdTarget = (currentProject?.environment_type || 'production') === 'production';
  const isSignupSelected = authMode === 'register_synthetic' || authMode === 'register_and_login';

  return (
    <form onSubmit={handleLaunch} className="max-w-5xl space-y-6">
      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-medium"
        >
          {error}
        </div>
      )}

      {/* Step 1: Select Project */}
      <div className="aua-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <label htmlFor="auditProjectSelect" className="block text-sm font-bold">
              {t.v2.step1Project}
            </label>
            <p className="text-xs text-slate-500 mt-0.5">
              {locale === 'fr'
                ? 'Sélectionnez un projet existant ou saisissez directement une nouvelle URL cible.'
                : locale === 'de'
                  ? 'Wählen Sie ein Projekt oder geben Sie eine neue Ziel-URL ein.'
                  : 'Select an existing project or enter a new target URL.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowQuickCreate((prev) => !prev)}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-500/30 bg-brand-500/10 text-brand-600 dark:text-brand-400 text-xs font-semibold hover:bg-brand-500/20 transition cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>{showQuickCreate ? (locale === 'fr' ? 'Fermer' : 'Close') : (locale === 'fr' ? '+ Nouveau projet / URL' : '+ New project / URL')}</span>
          </button>
        </div>

        {/* Quick Create Card when toggled */}
        {showQuickCreate && (
          <div className="p-4 rounded-xl border border-brand-500/30 bg-brand-500/[0.04] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-brand-600 dark:text-brand-400">
                {locale === 'fr' ? 'Ajouter une URL ou un Projet Cible' : 'Add Target URL or Project'}
              </span>
              <button
                type="button"
                onClick={() => setShowQuickCreate(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {locale === 'fr' ? 'URL cible (Web / App)' : 'Target URL'}
                </label>
                <input
                  type="url"
                  required
                  placeholder="https://votre-site.com"
                  value={quickUrl}
                  onChange={(e) => setQuickUrl(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {locale === 'fr' ? 'Nom du projet (Optionnel)' : 'Project Name (Optional)'}
                </label>
                <input
                  type="text"
                  placeholder="ex: Mon Application SaaS"
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">{locale === 'fr' ? 'Environnement :' : 'Environment:'}</span>
                <select
                  value={quickEnv}
                  onChange={(e: any) => setQuickEnv(e.target.value)}
                  className="h-8 px-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value="production">Production</option>
                  <option value="staging">Staging</option>
                  <option value="development">Development</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleQuickCreateProject}
                disabled={quickCreating || !quickUrl.trim()}
                className="px-3.5 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-500 disabled:opacity-50 transition cursor-pointer"
              >
                {quickCreating
                  ? (locale === 'fr' ? 'Enregistrement...' : 'Saving...')
                  : (locale === 'fr' ? 'Enregistrer & Sélectionner' : 'Save & Select')}
              </button>
            </div>
          </div>
        )}

        <select
          id="auditProjectSelect"
          value={selectedProjectId}
          onChange={(e) => handleProjectSelectChange(e.target.value)}
          className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.connection_type.toUpperCase()} — {p.environment_type})
            </option>
          ))}
          <option value="__new__">
            + {locale === 'fr' ? 'Ajouter une nouvelle URL / Nouveau projet...' : 'Add new target URL / Project...'}
          </option>
        </select>

        {/* Selected Project Live Preview Chip */}
        {currentProject && (
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Globe className="w-3.5 h-3.5 text-brand-500 shrink-0" />
              <span className="font-mono text-slate-700 dark:text-slate-300 truncate">
                {currentProject.target_url || currentProject.repo_url || 'URL directe'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                {currentProject.environment_type}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-brand-500/15 text-brand-500">
                {currentProject.connection_type}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Step 2: The 3 Universal Pillars ("Les 3 Grandes Généralités") */}
      <div className="aua-card p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold">{t.v2.step2PillarsTitle}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t.v2.step2PillarsSubtitle}</p>
        </div>

        {/* Recommended Complete Option */}
        <button
          type="button"
          data-testid="mode-complete-intelligent"
          onClick={selectAllPillars}
          className={`w-full p-4 rounded-xl border text-left transition space-y-1.5 ${
            mode === 'complete_intelligent' && activePillarPreset === 'all'
              ? 'border-brand-500 bg-brand-500/10 ring-2 ring-brand-500'
              : 'border-slate-200 dark:border-slate-800 hover:border-brand-500/50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-sm flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-brand-500" />
              <span>{t.v2.presetAllPillars}</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-brand-600 text-white text-[11px] font-bold">
              {t.audit.completeBadge}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.audit.completeDesc}
          </p>
        </button>

        {/* The 3 Individual Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {AUDIT_PILLARS.map((pillar) => {
            const isSelected = mode === 'specialized' && activePillarPreset === pillar.id;
            return (
              <button
                key={pillar.id}
                type="button"
                data-testid={`pillar-preset-${pillar.id}`}
                onClick={() => selectSinglePillar(pillar.id, pillar.modules)}
                className={`p-4 rounded-xl border text-left transition flex flex-col justify-between space-y-2 ${
                  isSelected
                    ? 'border-cyan-500 bg-cyan-500/10 ring-2 ring-cyan-500'
                    : 'border-slate-200 dark:border-slate-800 hover:border-cyan-500/50'
                }`}
              >
                <div className="space-y-1">
                  <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                    {pillar.title[locale]}
                  </div>
                  <p className="text-xs font-medium text-brand-600 dark:text-cyan-400">
                    {pillar.subtitle[locale]}
                  </p>
                  <p className="text-[11px] text-slate-500 leading-relaxed pt-1">
                    {pillar.checksSummary[locale]}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Progressive Disclosure: Customize 9 Technical Modules */}
        <div className="pt-1">
          <button
            type="button"
            data-testid="mode-specialized"
            onClick={() => {
              setShowCustomModules((prev) => !prev);
              setMode('specialized');
            }}
            className="text-xs font-semibold text-brand-500 hover:underline flex items-center gap-1.5"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{t.v2.customModulesBtn}</span>
          </button>

          {showCustomModules && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
              {AUDIT_MODULES.map((m) => {
                const checked = selectedModules.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className={`p-3.5 rounded-xl border transition ${
                      checked
                        ? 'border-brand-500 bg-brand-500/10'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleModule(m.id)}
                        className="mt-1 w-4 h-4"
                      />
                      <div>
                        <div className="font-semibold text-xs">{m.name[locale]}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {m.shortDescription[locale]}
                        </div>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => setExpandedModule(expandedModule === m.id ? null : m.id)}
                      className="text-[11px] text-brand-500 font-semibold mt-2 hover:underline"
                    >
                      {expandedModule === m.id ? t.v2.hideDetails : t.v2.showDetails}
                    </button>
                    {expandedModule === m.id && (
                      <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                        {m.detailedExplanation[locale]}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Step 3: Account Login & Synthetic Account Creation */}
      {currentProject?.connection_type !== 'zip' || currentProject?.target_url ? (
        <div className="aua-card p-5 space-y-4 border-cyan-500/30">
          <div>
            <h2 className="text-sm font-bold flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-cyan-500" />
              <span>{t.v2.step3AuthTitle}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{t.v2.step3AuthSubtitle}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(
              [
                { id: 'register_and_login', label: t.v2.authModeRegisterAndLogin, icon: UserPlus },
                { id: 'login_existing', label: t.v2.authModeLogin, icon: UserCheck },
                { id: 'register_synthetic', label: t.v2.authModeRegisterOnly, icon: UserPlus },
                { id: 'none', label: t.v2.authModeNone, icon: Globe }
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = authMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`auth-mode-${opt.id}`}
                  onClick={() => {
                    setAuthMode(opt.id);
                    if (opt.id === 'register_and_login' || opt.id === 'register_synthetic') {
                      setAllowProdSyntheticSignup(true);
                    }
                  }}
                  className={`p-3.5 rounded-xl border text-left text-xs font-semibold flex items-start gap-2.5 transition ${
                    active
                      ? 'border-brand-500 bg-brand-500/10 ring-1 ring-brand-500'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0 mt-0.5 text-brand-500" />
                  <span className="leading-snug">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Existing Vault Credentials or Inline Test Account Entry */}
          {(authMode === 'login_existing' || authMode === 'register_and_login') && (
            <div className="p-4 rounded-xl bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
              {credentials.length > 0 && (
                <div className="space-y-1.5">
                  {credentials.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedCredIds.includes(c.id)}
                        onChange={(e) =>
                          setSelectedCredIds((prev) =>
                            e.target.checked ? [...prev, c.id] : prev.filter((x) => x !== c.id)
                          )
                        }
                      />
                      <span>
                        {c.label} ({c.access_method} · {c.role_name})
                      </span>
                    </label>
                  ))}
                </div>
              )}

              <label className="flex items-center gap-2 text-xs font-semibold text-brand-500 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useInlineAccount}
                  onChange={(e) => setUseInlineAccount(e.target.checked)}
                />
                <span>{t.v2.inlineCredToggle}</span>
              </label>

              {useInlineAccount && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label htmlFor="inlineUser" className="block text-[11px] font-semibold mb-1">
                      {t.v2.inlineEmailLabel}
                    </label>
                    <input
                      id="inlineUser"
                      type="text"
                      required={useInlineAccount}
                      value={inlineUsername}
                      onChange={(e) => setInlineUsername(e.target.value)}
                      placeholder="qa-test@domain.invalid"
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="inlinePass" className="block text-[11px] font-semibold mb-1">
                      {t.v2.inlinePasswordLabel}
                    </label>
                    <input
                      id="inlinePass"
                      type="password"
                      required={useInlineAccount}
                      value={inlinePassword}
                      onChange={(e) => setInlinePassword(e.target.value)}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="inlineRole" className="block text-[11px] font-semibold mb-1">
                      {t.v2.inlineRoleLabel}
                    </label>
                    <input
                      id="inlineRole"
                      type="text"
                      value={inlineRole}
                      onChange={(e) => setInlineRole(e.target.value)}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Production Safety Notice when Synthetic Account Creation is chosen */}
          {isSignupSelected && isProdTarget && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2 text-xs">
              <p className="text-amber-700 dark:text-amber-300">{t.v2.prodSafeSignupNotice}</p>
              <label className="flex items-start gap-2 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={allowProdSyntheticSignup}
                  onChange={(e) => setAllowProdSyntheticSignup(e.target.checked)}
                  className="mt-0.5 w-4 h-4"
                />
                <span>{t.v2.allowSafeOverrideLabel}</span>
              </label>
            </div>
          )}

          {/* Optional Custom Login/Signup URL Hints */}
          {authMode !== 'none' && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowUrlHints((prev) => !prev)}
                className="text-xs text-brand-500 font-semibold hover:underline"
              >
                {t.v2.urlHintsToggle}
              </button>
              {showUrlHints && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="loginUrlHint" className="block text-[11px] font-semibold mb-1">
                      {t.v2.loginUrlHintLabel}
                    </label>
                    <input
                      id="loginUrlHint"
                      type="text"
                      value={loginUrlHint}
                      onChange={(e) => setLoginUrlHint(e.target.value)}
                      placeholder="/login"
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="signupUrlHint" className="block text-[11px] font-semibold mb-1">
                      {t.v2.signupUrlHintLabel}
                    </label>
                    <input
                      id="signupUrlHint"
                      type="text"
                      value={signupUrlHint}
                      onChange={(e) => setSignupUrlHint(e.target.value)}
                      placeholder="/register"
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs font-mono"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}

      {/* Smart Test Access Guidance & API/Git Tokens */}
      {advice && (
        <div className="aua-card p-5 space-y-2">
          <h2 className="font-bold text-xs uppercase tracking-wider text-slate-400">
            {t.nav.smartAccess}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">{advice.explanation[locale]}</p>
          {credentials.length > 0 && authMode !== 'login_existing' && (
            <div className="space-y-1.5 pt-2">
              {credentials.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCredIds.includes(c.id)}
                    onChange={(e) =>
                      setSelectedCredIds((prev) =>
                        e.target.checked ? [...prev, c.id] : prev.filter((x) => x !== c.id)
                      )
                    }
                  />
                  <span>
                    {c.label} ({c.access_method} · {c.role_name})
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Scope Approval Gate */}
      <div className="aua-card p-5 space-y-4 border-brand-500/40">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            data-testid="scope-approve-checkbox"
            checked={scopeApproved}
            onChange={(e) => setScopeApproved(e.target.checked)}
            className="mt-1 w-5 h-5 shrink-0"
          />
          <span className="text-xs sm:text-sm leading-relaxed">{t.audit.approveScopeLabel}</span>
        </label>

        <button
          type="submit"
          disabled={launching}
          data-testid="launch-audit-btn"
          className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-brand-600 to-cyan-600 hover:from-brand-500 hover:to-cyan-500 disabled:opacity-50 text-white font-bold text-sm transition"
        >
          {launching ? t.v2.enqueueingBtn : t.audit.launchBtn}
        </button>
      </div>
    </form>
  );
}

export default function NewAuditPage() {
  const { t } = usePlatform();
  return (
    <AppShell title={t.nav.newAudit} subtitle={t.v2.newAuditSubtitle}>
      <Suspense fallback={<div className="text-sm">{t.common.loading}</div>}>
        <NewAuditContent />
      </Suspense>
    </AppShell>
  );
}

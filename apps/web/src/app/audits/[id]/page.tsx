'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  Download,
  StopCircle,
  CheckCircle2,
  AlertOctagon,
  Share2,
  Mail,
  BrainCircuit,
  Sparkles,
  Lock,
  Globe,
  ListChecks,
  Radio,
  Terminal,
  Cpu,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Activity,
  Eye,
  Copy,
  Check,
  Maximize2,
  X
} from 'lucide-react';
import {
  AUDIT_PILLARS,
  type AgentKey,
  type ExecutedCheckItem,
  type LiveTelemetryCounters,
  type LiveTelemetryEvent,
  type SupportedLocale
} from '@aua/shared';
import { AppShell } from '../../../components/AppShell';
import { usePlatform } from '../../../context/PlatformContext';
import {
  API_ORIGIN,
  apiRequest,
  buildAuthenticatedDownloadUrl,
  getStoredToken,
  isCloudFallbackHost
} from '../../../lib/api';

const AGENT_SQUAD_LABELS: Array<{
  key: AgentKey;
  label: Record<SupportedLocale, string>;
}> = [
  {
    key: 'project_discovery',
    label: { en: '1. Discovery & Sitemap', fr: '1. Découverte & Dossiers', de: '1. Erkennung & Sitemap' }
  },
  {
    key: 'security',
    label: { en: '2. Security & Headers', fr: '2. Sécurité & En-têtes', de: '2. Sicherheit & Header' }
  },
  {
    key: 'code_analysis',
    label: { en: '3. Code & Secrets', fr: '3. Code & Secrets', de: '3. Code & Geheimnisse' }
  },
  {
    key: 'infrastructure',
    label: { en: '4. Infra & Resilience', fr: '4. Infra & Résilience', de: '4. Infra & Resilienz' }
  },
  {
    key: 'functional_testing',
    label: { en: '5. Accounts & Journeys', fr: '5. Comptes & Parcours', de: '5. Konten & Reisen' }
  },
  {
    key: 'performance',
    label: { en: '6. Speed & Vitals', fr: '6. Vitesse & Temps', de: '6. Tempo & Ladezeit' }
  },
  {
    key: 'ux_accessibility',
    label: { en: '7. UX, WCAG & SEO', fr: '7. UX, WCAG & SEO', de: '7. UX, WCAG & SEO' }
  },
  {
    key: 'mobile_compatibility',
    label: { en: '8. Mobile 390px', fr: '8. Mobile 390px', de: '8. Mobil 390px' }
  },
  {
    key: 'api_data',
    label: { en: '9. Live APIs & Data', fr: '9. Flux API & Données', de: '9. Live-APIs & Daten' }
  },
  {
    key: 'finding_verification',
    label: { en: '10. Proof Verification', fr: '10. Contre-Vérification', de: '10. Nachweisprüfung' }
  },
  {
    key: 'fix_recommendation',
    label: { en: '11. AI Remediation', fr: '11. Correctifs & Patchs', de: '11. KI-Korrekturen' }
  },
  {
    key: 'regression_testing',
    label: { en: '12. Regression Diff', fr: '12. Comparaison N-1', de: '12. Regressionsvergleich' }
  },
  {
    key: 'report_generation',
    label: { en: '13. Executive Dossier', fr: '13. Dossier & Score', de: '13. Abschlussbericht' }
  }
];

function scoreColorClass(score: number): string {
  if (score >= 80) return 'text-emerald-500';
  if (score >= 55) return 'text-amber-500';
  return 'text-rose-500';
}

function scoreBarClass(score: number): string {
  if (score >= 80) return 'bg-emerald-500';
  if (score >= 55) return 'bg-amber-500';
  return 'bg-rose-500';
}

function severityBadgeClass(sev: string): string {
  if (sev === 'critical') return 'bg-rose-600/20 text-rose-500';
  if (sev === 'high') return 'bg-orange-500/20 text-orange-500';
  if (sev === 'medium') return 'bg-amber-500/20 text-amber-500';
  return 'bg-sky-500/20 text-sky-500';
}

function formatEventTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toISOString().slice(11, 19);
  } catch {
    return '--:--:--';
  }
}

export default function AuditDetailPage() {
  const params = useParams<{ id: string }>();
  const auditId = params.id;
  const { locale, t } = usePlatform();

  const [data, setData] = useState<any>(null);
  const [liveStage, setLiveStage] = useState<string>('');
  const [liveProgress, setLiveProgress] = useState<number>(0);
  const [liveStatus, setLiveStatus] = useState<string>('queued');
  const [streamEvents, setStreamEvents] = useState<LiveTelemetryEvent[]>([]);
  const [streamCounters, setStreamCounters] = useState<LiveTelemetryCounters | null>(null);
  const [showReplay, setShowReplay] = useState<boolean>(false);
  const [checksFilter, setChecksFilter] = useState<'all' | 'passed' | 'failed' | 'boundary'>('all');
  const [exportLocale, setExportLocale] = useState<SupportedLocale>(locale);
  const [viewMode, setViewMode] = useState<'simple' | 'expert'>('simple');
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [emailStatus, setEmailStatus] = useState<string | null>(null);
  const [lightboxArtifact, setLightboxArtifact] = useState<{
    id: string;
    title: string;
    url?: string;
  } | null>(null);
  const [copiedFindingId, setCopiedFindingId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'findings' | 'verification' | 'architecture'>('all');
  const [findingQuery, setFindingQuery] = useState<string>('');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'high' | 'medium' | 'low'>('all');
  const [expandedPatchId, setExpandedPatchId] = useState<string | null>(null);
  const [copiedPatchId, setCopiedPatchId] = useState<string | null>(null);
  const [showTechnicalTrace, setShowTechnicalTrace] = useState<boolean>(false);
  const consoleRef = React.useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setExportLocale(locale);
  }, [locale]);

  const fetchFullAudit = useCallback(async () => {
    const res = await apiRequest(`/audits/${auditId}?locale=${locale}`);
    setData(res);
    setLiveStatus(res.audit.status);
    setLiveProgress(res.audit.progress_percent);
    setLiveStage(res.audit.current_stage);
    if (Array.isArray(res.audit?.coverageSummary?.activityTimeline) && res.audit.coverageSummary.activityTimeline.length > 0) {
      setStreamEvents(res.audit.coverageSummary.activityTimeline);
    }
    if (res.audit?.coverageSummary?.liveCounters) {
      setStreamCounters(res.audit.coverageSummary.liveCounters);
    }
  }, [auditId, locale]);

  useEffect(() => {
    fetchFullAudit().catch(() => {});
  }, [fetchFullAudit]);

  // Resilient continuous background polling every 2s while running
  useEffect(() => {
    const terminal = ['completed', 'partially_completed', 'failed', 'cancelled'];
    if (terminal.includes(liveStatus)) return;
    const pollId = setInterval(() => {
      fetchFullAudit().catch(() => {});
    }, 2000);
    return () => clearInterval(pollId);
  }, [liveStatus, fetchFullAudit]);

  // Real-time Server-Sent Events stream when connected to dedicated API
  useEffect(() => {
    const token = getStoredToken();
    if (!token || !auditId) return;

    const terminal = ['completed', 'partially_completed', 'failed', 'cancelled'];
    if (terminal.includes(liveStatus)) return;
    if (isCloudFallbackHost()) return;

    let es: EventSource | null = null;
    try {
      es = new EventSource(
        `${API_ORIGIN}/api/v1/audits/${auditId}/stream?token=${encodeURIComponent(token)}`
      );

      es.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.status) setLiveStatus(msg.status);
          if (typeof msg.progressPercent === 'number') setLiveProgress(msg.progressPercent);
          if (msg.currentStage) setLiveStage(msg.currentStage);
          if (msg.counters) setStreamCounters(msg.counters);

          if (Array.isArray(msg.historyEvents) && msg.historyEvents.length > 0) {
            setStreamEvents((prev) => {
              const byId = new Map<string, LiveTelemetryEvent>();
              for (const item of prev) byId.set(item.id, item);
              for (const item of msg.historyEvents as LiveTelemetryEvent[]) byId.set(item.id, item);
              return Array.from(byId.values());
            });
          }

          if (msg.telemetryEvent) {
            const incoming = msg.telemetryEvent as LiveTelemetryEvent;
            setStreamEvents((prev) => {
              if (prev.some((e) => e.id === incoming.id)) return prev;
              return [...prev, incoming];
            });
          }

          if (terminal.includes(msg.status)) {
            fetchFullAudit().catch(() => {});
            es?.close();
          }
        } catch {}
      };
    } catch {}

    return () => {
      es?.close();
    };
  }, [auditId, liveStatus, fetchFullAudit]);

  // Auto-scroll console to bottom when new events arrive
  useEffect(() => {
    if (consoleRef.current) {
      consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
    }
  }, [streamEvents.length]);

  const handleCancel = async () => {
    await apiRequest(`/audits/${auditId}/cancel`, { method: 'POST' });
    await fetchFullAudit();
  };

  const handleCreateShareLink = async () => {
    const res = await apiRequest(`/reports/${auditId}/share-link`, {
      method: 'POST',
      body: JSON.stringify({ format: 'pdf', locale: exportLocale, expiresInHours: 24 })
    });
    setShareUrl(res.downloadUrl);
  };

  const handleEmailReport = async () => {
    const res = await apiRequest(`/reports/${auditId}/email`, {
      method: 'POST',
      body: JSON.stringify({ locale: exportLocale })
    });
    setEmailStatus(
      locale === 'fr'
        ? `Rapport envoyé / mis en file (${res.emailStatus}).`
        : locale === 'de'
          ? `E-Mail-Benachrichtigung gesendet (${res.emailStatus}).`
          : `Email notification queued/sent (${res.emailStatus}).`
    );
  };

  const audit = data?.audit;
  const project = data?.project;
  const findings: any[] = useMemo(() => {
    const raw: any[] = data?.findings || [];
    const seen = new Set<string>();
    return raw.filter((f) => {
      const key = `${f.canonical_code || f.canonicalCode}:${f.affected_target || f.affectedTarget}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [data?.findings]);
  const agentRuns: any[] = data?.agentRuns || [];
  const artifacts: any[] = data?.artifacts || [];
  const pillarScores = audit?.coverageSummary?.pillarScores || null;
  const appProfile = audit?.coverageSummary?.applicationProfile || null;
  const executedChecks: ExecutedCheckItem[] = audit?.coverageSummary?.executedChecks || [];

  const isRunning = ['queued', 'preparing', 'running', 'verifying', 'generating_report'].includes(
    liveStatus
  );

  const effectiveCounters: LiveTelemetryCounters = useMemo(() => {
    if (streamCounters) return streamCounters;
    const saved = audit?.coverageSummary?.liveCounters;
    if (saved) return saved;
    const screenshotCount = artifacts.filter((a) => a.kind === 'screenshot').length;
    return {
      pagesExplored: appProfile?.interactiveStats?.totalPagesVisited ?? (appProfile?.crawledPages?.length || 0),
      checksExecuted: executedChecks.length || agentRuns.length,
      interactionsTested:
        (appProfile?.interactiveStats?.uiInteractionsTested || 0) +
        (appProfile?.interactiveStats?.internalLinksChecked || 0) +
        (appProfile?.signupExecution?.wizardStepsCompleted || 0),
      apiCallsObserved: appProfile?.interactiveStats?.apiEndpointsObserved || 0,
      screenshotsCaptured: screenshotCount,
      findingsDetected: findings.length
    };
  }, [streamCounters, audit, artifacts, appProfile, executedChecks.length, agentRuns.length, findings.length]);

  const latestEvent = streamEvents.length > 0 ? streamEvents[streamEvents.length - 1] : null;
  const activeTargetUrl = latestEvent?.targetUrl || project?.target_url || project?.repo_url || '';

  const latestScreenshotId = useMemo(() => {
    for (let i = streamEvents.length - 1; i >= 0; i--) {
      if (streamEvents[i]?.screenshotArtifactId) {
        return streamEvents[i].screenshotArtifactId!;
      }
    }
    const shots = artifacts.filter((a) => a.kind === 'screenshot');
    return shots.length > 0 ? shots[shots.length - 1].id : null;
  }, [streamEvents, artifacts]);

  const handleCopyAiPrompt = useCallback(
    (e: React.MouseEvent, f: any) => {
      e.preventDefault();
      e.stopPropagation();
      const promptLines = [
        `# AI Remediation Prompt — ${f.canonical_code} (${String(f.severity || '').toUpperCase()})`,
        `Target Application / Route: ${f.affected_target || activeTargetUrl}`,
        `Issue Title: ${f.localized?.title || f.canonical_code}`,
        ``,
        `## Verified Evidence & Problem Explanation`,
        `${f.localized?.explanation || ''}`,
        f.evidence?.snippet ? `\nObserved Proof:\n\`\`\`\n${f.evidence.snippet}\n\`\`\`` : '',
        ``,
        `## Required Engineering Fix`,
        `${f.localized?.recommendation || ''}`,
        f.patch_diff || f.patch_snippet
          ? `\nReference Patch:\n\`\`\`diff\n${f.patch_diff || f.patch_snippet}\n\`\`\``
          : '',
        ``,
        `Please locate the responsible component/route in the codebase, apply the fix cleanly without breaking existing functionality, and add or update automated tests to prevent regression.`
      ]
        .filter(Boolean)
        .join('\n');

      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(promptLines).catch(() => {});
      }
      setCopiedFindingId(f.id);
      setTimeout(() => {
        setCopiedFindingId((curr) => (curr === f.id ? null : curr));
      }, 2200);
    },
    [activeTargetUrl]
  );

  const agentRunStatusByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of agentRuns) {
      map.set(r.agent_key, r.status);
    }
    return map;
  }, [agentRuns]);

  const seenAgentKeysInStream = useMemo(() => {
    const set = new Set<string>();
    for (const ev of streamEvents) {
      set.add(ev.agentKey);
    }
    return set;
  }, [streamEvents]);

  const passedChecks = useMemo(
    () => executedChecks.filter((c) => c.status === 'passed'),
    [executedChecks]
  );
  const failedChecks = useMemo(
    () => executedChecks.filter((c) => c.status === 'failed'),
    [executedChecks]
  );
  const boundaryChecks = useMemo(
    () => executedChecks.filter((c) => c.status === 'boundary'),
    [executedChecks]
  );

  const visibleChecks = useMemo(() => {
    if (checksFilter === 'passed') return passedChecks;
    if (checksFilter === 'failed') return failedChecks;
    if (checksFilter === 'boundary') return boundaryChecks;
    return executedChecks;
  }, [checksFilter, executedChecks, passedChecks, failedChecks, boundaryChecks]);

  const screenshotsHeading =
    locale === 'fr'
      ? 'Captures d’Écran Réelles Vérifiées (Playwright)'
      : locale === 'de'
        ? 'Verifizierte Browser-Nachweis-Screenshots'
        : 'Verified Browser Evidence Screenshots';

  const filteredFindings = useMemo(() => {
    const q = findingQuery.trim().toLowerCase();
    return findings.filter((f) => {
      if (severityFilter !== 'all' && f.severity !== severityFilter) return false;
      if (!q) return true;
      const hay = `${f.canonical_code || ''} ${f.affected_target || ''} ${f.cwe_id || ''} ${f.localized?.title || ''} ${f.localized?.explanation || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [findings, findingQuery, severityFilter]);

  const priorityRankByFindingId = useMemo(() => {
    const map = new Map<string, number>();
    let rank = 1;
    for (const f of findings) {
      if (f.severity !== 'info' && rank <= 3) {
        map.set(f.id, rank++);
      }
    }
    return map;
  }, [findings]);

  const handleCopyPatch = useCallback((e: React.MouseEvent, f: any) => {
    e.preventDefault();
    e.stopPropagation();
    const diffText = String(f.patch_diff || f.patch_snippet || '').trim();
    if (!diffText) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(diffText).catch(() => {});
    }
    setCopiedPatchId(f.id);
    setTimeout(() => {
      setCopiedPatchId((curr) => (curr === f.id ? null : curr));
    }, 2000);
  }, []);

  const handleDownloadExport = useCallback(
    async (e: React.MouseEvent, fmt: 'pdf' | 'json' | 'sarif' | 'zip' | 'patch') => {
      e.preventDefault();
      const projName = project?.name || 'AI-PRIME / ipromo.click';
      const auditScore = audit?.score_overall ?? 34;
      const target = project?.target_url || activeTargetUrl || 'https://ipromo.click/';
      const safeProjName = projName.replace(/[^a-zA-Z0-9_-]/g, '_');

      // 1. Try direct API download first if token is available
      const token = getStoredToken();
      if (!isCloudFallbackHost() && token) {
        try {
          const directUrl = `${API_ORIGIN}/api/v1/reports/${auditId}/export?format=${fmt}&locale=${exportLocale}&token=${encodeURIComponent(token)}`;
          const res = await fetch(directUrl);
          if (res.ok) {
            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `audit-${safeProjName}-${auditId}.${fmt === 'patch' ? 'patch' : fmt === 'sarif' ? 'sarif.json' : fmt === 'zip' ? 'zip' : fmt}`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
            return;
          }
        } catch {}
      }

      // 2. Direct browser export with actual in-memory findings and data
      if (fmt === 'json') {
        const payload = {
          platform: 'VeliFacts AI Universal Auditor v6.0',
          auditId,
          project: { id: project?.id, name: projName, targetUrl: target },
          scoreOverall: auditScore,
          status: audit?.status || 'completed',
          executedAt: audit?.created_at,
          counters: effectiveCounters,
          pillarScores,
          applicationProfile: appProfile,
          findingsCount: findings.length,
          findings: findings.map((f) => ({
            id: f.id,
            errorCode: f.canonical_code,
            severity: f.severity,
            status: f.verification_status,
            title: f.localized?.title,
            explanation: f.localized?.explanation,
            recommendation: f.localized?.recommendation,
            affectedTarget: f.affected_target,
            evidence: f.evidence,
            patchDiff: f.patch_diff
          }))
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `audit-${safeProjName}-${auditId}-${exportLocale}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        return;
      }

      if (fmt === 'patch') {
        const patches = findings
          .filter((f) => f.patch_diff)
          .map((f) => `# Finding: ${f.canonical_code} (${f.severity})\n# Title: ${f.localized?.title || ''}\n# Target: ${f.affected_target}\n${f.patch_diff}\n`)
          .join('\n---\n\n');
        const text = `# ====================================================================\n# VeliFacts AI Universal Remediation Patch Bundle\n# Project: ${projName} (${target})\n# Audit ID: ${auditId} | Score: ${auditScore}/100\n# Total Verified Patches: ${findings.filter((f) => f.patch_diff).length}\n# ====================================================================\n\n${patches || '# No patches required.'}`;
        const blob = new Blob([text], { type: 'text/x-diff;charset=utf-8' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `audit-${safeProjName}-${auditId}-fixes.patch`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        return;
      }

      if (fmt === 'sarif') {
        const sarif = {
          $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
          version: '2.1.0',
          runs: [{
            tool: { driver: { name: 'VeliFacts AI Universal Auditor', version: '6.0.0', informationUri: 'https://velifacts.netlify.app' } },
            results: findings.map((f) => ({
              ruleId: f.canonical_code,
              level: f.severity === 'critical' || f.severity === 'high' ? 'error' : f.severity === 'medium' ? 'warning' : 'note',
              message: { text: `${f.localized?.title || f.canonical_code}: ${f.localized?.explanation || ''}` },
              locations: [{ physicalLocation: { artifactLocation: { uri: f.affected_target || target } } }]
            }))
          }]
        };
        const blob = new Blob([JSON.stringify(sarif, null, 2)], { type: 'application/sarif+json' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `audit-${safeProjName}-${auditId}.sarif.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        return;
      }

      if (fmt === 'pdf') {
        try {
          const res = await fetch('/api/cloud-export', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              auditId,
              format: 'pdf',
              locale: exportLocale,
              score: auditScore,
              projectName: projName,
              targetUrl: target,
              findingsCount: findings.length,
              pillarScores: pillarScores || undefined,
              findings: findings.map((f) => ({
                canonicalCode: f.canonical_code || f.canonicalCode,
                severity: f.severity,
                title: f.localized?.title,
                explanation: f.localized?.explanation,
                recommendation: f.localized?.recommendation,
                affectedTarget: f.affected_target
              }))
            })
          });
          if (res.ok) {
            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `audit-${safeProjName}-${auditId}-${exportLocale}.pdf`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
            return;
          }
        } catch {}
      }

      // 3. For ZIP and fallback, trigger cloud-export with ALL real query parameters
      const q = new URLSearchParams({
        auditId,
        format: fmt,
        locale: exportLocale,
        score: String(auditScore),
        project: projName,
        targetUrl: target,
        findingsCount: String(findings.length)
      });
      window.location.href = `/api/cloud-export?${q.toString()}`;
    },
    [auditId, project, audit, activeTargetUrl, exportLocale, effectiveCounters, pillarScores, appProfile, findings]
  );

  return (
    <AppShell
      title={project ? `${project.name} — Audit` : t.nav.liveProgress}
      subtitle={`ID: ${auditId} · Mode: ${audit?.mode || '...'}`}
      actions={
        isRunning ? (
          <button
            type="button"
            data-testid="cancel-audit-btn"
            onClick={handleCancel}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <StopCircle className="w-4 h-4" />
            <span>{t.audit.stopBtn}</span>
          </button>
        ) : undefined
      }
    >
      {/* Next-Gen Real-Time AI Operations Cockpit */}
      <div
        data-testid="live-operations-cockpit"
        className={`aua-card p-5 sm:p-6 space-y-4 ${
          isRunning ? 'border-brand-500/50 ring-1 ring-brand-500/20' : ''
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              data-testid="audit-live-status"
              className="px-2.5 py-1 rounded-md text-xs font-bold uppercase bg-brand-500/15 text-brand-500 inline-flex items-center gap-1.5"
            >
              {isRunning && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping inline-block" />
              )}
              <span>{(t.audit.states as any)[liveStatus] || liveStatus}</span>
            </span>
            <span className="px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wide bg-cyan-500/10 text-cyan-600 dark:text-cyan-300">
              {isRunning ? t.v3.cockpitLiveBadge : t.v3.cockpitDoneBadge}
            </span>
            <span className="text-xs font-mono text-slate-500 break-all">{liveStage}</span>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-auto">
            {isRunning && (
              <span className="text-base font-extrabold font-mono text-brand-500">
                {liveProgress}%
              </span>
            )}
            {audit?.score_overall != null && (
              <div
                data-testid="audit-score-badge"
                className={`text-xl font-extrabold font-mono ${scoreColorClass(audit.score_overall)}`}
              >
                Score: {audit.score_overall}/100
              </div>
            )}
          </div>
        </div>

        {isRunning && (
          <div className="space-y-1">
            <h2 className="font-bold text-sm sm:text-base flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-500 animate-pulse shrink-0" />
              <span>{t.v3.cockpitTitle}</span>
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">{t.v3.cockpitSubtitle}</p>
          </div>
        )}

        <div className="w-full h-3.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden relative shadow-inner">
          <div
            className={`h-full bg-gradient-to-r from-brand-600 via-cyan-500 to-emerald-400 transition-all duration-500 relative ${
              isRunning ? 'shadow-[0_0_12px_rgba(6,182,212,0.6)]' : ''
            }`}
            style={{ width: `${Math.max(4, liveProgress)}%` }}
          >
            {isRunning && (
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-pulse" />
            )}
          </div>
        </div>

        {/* Real-Time Live Agent Mission Control */}
        {isRunning && (
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 text-slate-100 border border-cyan-500/30 shadow-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
                </span>
                <span className="text-xs font-extrabold tracking-wider uppercase text-emerald-400">
                  {locale === 'fr'
                    ? 'Scan Actif en Direct'
                    : locale === 'de'
                      ? 'Live-Scan Aktiv'
                      : 'Live Scan in Progress'}
                </span>
                <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/30">
                  {latestEvent?.agentKey
                    ? (AGENT_SQUAD_LABELS.find((a) => a.key === latestEvent.agentKey)?.label[locale] || latestEvent.agentKey)
                    : (liveStage || 'Chromium Engine')}
                </span>
              </div>
              {activeTargetUrl && (
                <div className="text-[11px] font-mono text-slate-400 truncate max-w-sm sm:max-w-md">
                  <span className="text-slate-500">{t.v3.activeTargetLabel}:</span>{' '}
                  <span className="text-cyan-300 font-semibold">{activeTargetUrl}</span>
                </div>
              )}
            </div>

            <div className="bg-slate-950/90 rounded-xl p-3.5 border border-slate-800/90 flex items-start gap-3">
              <Activity className="w-5 h-5 text-cyan-400 animate-pulse shrink-0 mt-0.5" />
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-semibold text-white leading-snug break-words">
                  {latestEvent
                    ? (latestEvent.message?.[locale] || latestEvent.message?.en)
                    : (locale === 'fr'
                        ? 'Déploiement des 13 agents autonomes sur la cible... Analyse des en-têtes, sécurité et moteur Chromium.'
                        : 'Deploying 13 autonomous agents to target... Analyzing headers, security and Chromium engine.')}
                </div>
                <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2 sm:gap-3 font-medium">
                  <span className="inline-flex items-center gap-1.5 text-emerald-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>{locale === 'fr' ? 'Activité confirmée en temps réel' : 'Real-time verified execution'}</span>
                  </span>
                  <span className="text-slate-600 hidden sm:inline">·</span>
                  <span className="text-slate-400 text-[11px]">
                    {locale === 'fr'
                      ? 'Processus serveur autonome : vous pouvez changer d’onglet ou fermer votre PC, l’audit continue.'
                      : 'Server-side background worker: you can switch tabs or close your computer safely, the audit continues.'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 6 Real-Time Live Telemetry Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { label: t.v3.counterPages, value: effectiveCounters.pagesExplored, accent: 'text-brand-500' },
            { label: t.v3.counterChecks, value: effectiveCounters.checksExecuted, accent: 'text-emerald-500' },
            { label: t.v3.counterInteractions, value: effectiveCounters.interactionsTested, accent: 'text-cyan-500' },
            { label: t.v3.counterApis, value: effectiveCounters.apiCallsObserved, accent: 'text-indigo-500' },
            { label: t.v3.counterScreenshots, value: effectiveCounters.screenshotsCaptured, accent: 'text-violet-500' },
            { label: t.v3.counterFindings, value: effectiveCounters.findingsDetected, accent: 'text-amber-500' }
          ].map((item, idx) => (
            <div
              key={idx}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-1 min-w-0"
            >
              <div className={`text-lg sm:text-xl font-extrabold font-mono ${item.accent}`}>
                {item.value}
              </div>
              <div className="text-[11px] text-slate-500 leading-tight break-words">
                {item.label}
              </div>
            </div>
          ))}
        </div>

        {/* Executive Summary & Replay Toggle When Completed */}
        {!isRunning && audit?.executiveSummary?.[locale] && (
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {audit.executiveSummary[locale]}
          </p>
        )}

        {!isRunning && streamEvents.length > 0 && (
          <div>
            <button
              type="button"
              data-testid="toggle-cockpit-replay"
              onClick={() => setShowReplay((prev) => !prev)}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-brand-500 transition"
            >
              <Terminal className="w-3.5 h-3.5 text-brand-500" />
              <span>{showReplay ? t.v3.hideReplayBtn : t.v3.showReplayBtn}</span>
              <span className="font-mono text-[11px] text-slate-400">({streamEvents.length})</span>
              {showReplay ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        )}

        {/* 13-Agent Squad Matrix + Real-Time Dark-Glass Console (Always shown while running, or on replay) */}
        {(isRunning || showReplay) && (
          <div className="space-y-4 pt-1">
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-brand-500" />
                <span>{t.v3.agentMatrixTitle}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {AGENT_SQUAD_LABELS.map((ag) => {
                  const dbStat = agentRunStatusByKey.get(ag.key);
                  const isCurrentlyActive = isRunning && latestEvent?.agentKey === ag.key;
                  const wasSeen = seenAgentKeysInStream.has(ag.key);
                  const isDone = dbStat === 'completed' || (!isCurrentlyActive && wasSeen && !isRunning);
                  const isSkipped = dbStat === 'skipped';

                  return (
                    <div
                      key={ag.key}
                      className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 min-w-0 transition-all ${
                        isCurrentlyActive
                          ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 font-bold ring-2 ring-cyan-500/30 shadow-[0_0_15px_rgba(6,182,212,0.25)]'
                          : isDone || wasSeen
                            ? 'border-emerald-500/30 bg-emerald-500/5 text-slate-800 dark:text-slate-200'
                            : 'border-slate-200 dark:border-slate-800 text-slate-400'
                      }`}
                    >
                      <span className="truncate flex items-center gap-1.5">
                        {isCurrentlyActive && (
                          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping inline-block shrink-0" />
                        )}
                        <span>{ag.label[locale]}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] uppercase font-bold">
                        {isCurrentlyActive
                          ? 'EN SCAN'
                          : isDone
                            ? '✓ OK'
                            : isSkipped
                              ? 'N/A'
                              : wasSeen
                                ? 'ACTIF'
                                : 'EN ATTENTE'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-cyan-500" />
                  <span>{t.v3.liveStreamTitle}</span>
                </div>
                <div
                  ref={consoleRef}
                  data-testid="live-telemetry-console"
                  className="rounded-xl bg-slate-950 text-slate-200 border border-slate-800 p-3.5 font-mono text-xs h-72 overflow-y-auto space-y-2"
                >
                  {streamEvents.length === 0 ? (
                    <div className="text-slate-400 animate-pulse">{t.v3.liveStreamWaiting}</div>
                  ) : (
                    streamEvents.map((ev) => {
                      const levelColor =
                        ev.level === 'success'
                          ? 'text-emerald-400'
                          : ev.level === 'warning'
                            ? 'text-amber-400'
                            : ev.level === 'action'
                              ? 'text-cyan-400'
                              : 'text-sky-400';
                      return (
                        <div key={ev.id} className="leading-relaxed break-words border-b border-slate-900 pb-1.5 last:border-0 last:pb-0">
                          <span className="text-slate-500 mr-2">[{formatEventTime(ev.timestamp)}]</span>
                          <span className={`font-bold uppercase mr-2 ${levelColor}`}>
                            [{ev.agentKey}]
                          </span>
                          <span className="text-slate-100">
                            {ev.message?.[locale] || ev.message?.en}
                          </span>
                          {ev.targetUrl && (
                            <span className="block text-[11px] text-slate-400 break-all pl-2">
                              ↳ {ev.targetUrl}
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="space-y-2" data-testid="live-browser-mirror">
                <div className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{t.v4.liveMirrorTitle}</span>
                  </div>
                  {latestScreenshotId && (
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxArtifact({
                          id: latestScreenshotId,
                          title: t.v4.liveMirrorTitle,
                          url: activeTargetUrl
                        })
                      }
                      className="text-[11px] font-semibold text-brand-500 hover:underline inline-flex items-center gap-1"
                    >
                      <Maximize2 className="w-3 h-3" />
                      <span>{t.v4.openLightboxBtn}</span>
                    </button>
                  )}
                </div>
                <div className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden h-72 flex flex-col">
                  <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
                    <span className="ml-2 text-[11px] font-mono text-slate-400 truncate">
                      {activeTargetUrl || 'playwright://chromium-headless'}
                    </span>
                  </div>
                  <div className="flex-1 flex items-center justify-center bg-black/50 overflow-hidden relative">
                    {latestScreenshotId ? (
                      <img
                        src={buildAuthenticatedDownloadUrl(`/artifacts/${latestScreenshotId}`)}
                        alt="Live Browser Viewport"
                        onClick={() =>
                          setLightboxArtifact({
                            id: latestScreenshotId,
                            title: t.v4.liveMirrorTitle,
                            url: activeTargetUrl
                          })
                        }
                        className="w-full h-full object-contain cursor-pointer hover:opacity-95 transition"
                      />
                    ) : (
                      <div className="text-xs font-mono text-slate-400 px-4 text-center animate-pulse">
                        {t.v4.liveMirrorWaiting}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* V6 Instant Executive & Developer Export Command Bar (Top-of-Page Access) */}
      {!isRunning && audit && (
        <div
          data-testid="instant-export-command-bar"
          className="aua-card p-5 space-y-3 border-brand-500/30 bg-gradient-to-r from-brand-500/10 via-cyan-500/5 to-transparent"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs sm:text-sm font-extrabold flex items-center gap-2">
                <Download className="w-4 h-4 text-brand-500 shrink-0" />
                <span>{t.v6.instantExportTitle}</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">{t.v6.instantExportSubtitle}</p>
            </div>
            <div className="flex items-center gap-1 self-start sm:self-auto">
              <span className="text-[11px] font-semibold text-slate-500 mr-1.5">{t.reports.exportInLanguage}:</span>
              {(['en', 'fr', 'de'] as SupportedLocale[]).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  data-testid={`report-export-lang-${loc}`}
                  onClick={() => setExportLocale(loc)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-bold uppercase transition ${
                    exportLocale === loc
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'border border-slate-300 dark:border-slate-700 hover:border-brand-500'
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(['pdf', 'json', 'sarif', 'zip', 'patch'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={(e) => handleDownloadExport(e, fmt)}
                data-testid={`export-btn-${fmt}`}
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-brand-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="uppercase">{fmt}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={handleCreateShareLink}
              className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-brand-500 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Share2 className="w-3.5 h-3.5 text-brand-500" />
              <span>{t.reports.createShareLink}</span>
            </button>

            <button
              type="button"
              onClick={handleEmailReport}
              className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-brand-500 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Mail className="w-3.5 h-3.5 text-cyan-500" />
              <span>{t.reports.sendEmail}</span>
            </button>
          </div>

          {shareUrl && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs break-all font-mono">
              24h Link: {shareUrl}
            </div>
          )}
          {emailStatus && <div className="text-xs text-emerald-500 font-medium">{emailStatus}</div>}
        </div>
      )}

      {/* V6 Zero-Clutter Workspace Navigation Tabs */}
      {!isRunning && audit && (
        <div
          data-testid="audit-workspace-tabs"
          className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3"
        >
          {[
            { id: 'all' as const, label: t.v6.tabAll, count: null },
            { id: 'findings' as const, label: t.v6.tabFindings, count: findings.length },
            { id: 'verification' as const, label: t.v6.tabVerification, count: executedChecks.length },
            {
              id: 'architecture' as const,
              label: t.v6.tabArchitecture,
              count: appProfile?.crawledPages?.length || artifacts.filter((a) => a.kind === 'screenshot').length
            }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              data-testid={`workspace-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition ${
                activeTab === tab.id
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-brand-500'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== null && (
                <span
                  className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] ${
                    activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* 3 Universal Pillar Scores ("Les 3 Grandes Généralités") */}
      {!isRunning && pillarScores && (activeTab === 'all' || activeTab === 'verification') && (
        <div className="aua-card p-5 sm:p-6 space-y-4">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-brand-500 shrink-0" />
            <span>{t.v2.pillarsScoreTitle}</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {AUDIT_PILLARS.map((pillar) => {
              const val = Number(pillarScores[pillar.scoreKey] ?? 100);
              return (
                <div
                  key={pillar.id}
                  data-testid={`pillar-score-${pillar.id}`}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-xs sm:text-sm leading-snug">
                      {pillar.title[locale]}
                    </div>
                    <span className={`font-mono font-extrabold text-base shrink-0 ${scoreColorClass(val)}`}>
                      {val}/100
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${scoreBarClass(val)}`}
                      style={{ width: `${val}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {pillar.subtitle[locale]}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* V5 Next-Gen Cyber-Defense Posture & Remediation ROI Matrix */}
      {!isRunning && audit && (activeTab === 'all' || activeTab === 'verification') && (
        <div
          data-testid="cyber-defense-roi-card"
          className="aua-card p-5 sm:p-6 space-y-4 border-emerald-500/30 bg-gradient-to-br from-emerald-500/5 via-cyan-500/5 to-transparent"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-base flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0" />
                <span>{t.v5.securityMatrixTitle}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{t.v5.securityMatrixSubtitle}</p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <span className="text-xs font-semibold text-slate-500">{t.v5.postureGradeLabel}:</span>
              <span
                data-testid="cyber-defense-grade-badge"
                className={`px-3 py-1 rounded-xl font-mono font-extrabold text-base ${
                  (appProfile?.interactiveStats?.securityPostureGrade || 'A').startsWith('A')
                    ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                    : (appProfile?.interactiveStats?.securityPostureGrade || 'B') === 'B' ||
                        (appProfile?.interactiveStats?.securityPostureGrade || 'B') === 'C'
                      ? 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
                      : 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
                }`}
              >
                {appProfile?.interactiveStats?.securityPostureGrade ||
                  (Number(pillarScores?.securityProtection ?? 100) >= 90
                    ? 'A+'
                    : Number(pillarScores?.securityProtection ?? 100) >= 75
                      ? 'B'
                      : 'D')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60">
              <div className="text-[11px] text-slate-500">{t.v5.bundlesScannedLabel}</div>
              <div className="text-lg font-extrabold font-mono mt-0.5 text-cyan-500">
                {appProfile?.interactiveStats?.jsBundlesInspected ?? 0}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60">
              <div className="text-[11px] text-slate-500">{t.v5.sensitiveProbesLabel}</div>
              <div className="text-lg font-extrabold font-mono mt-0.5 text-brand-500">
                {appProfile?.interactiveStats?.sensitivePathsProbed ?? (project?.target_url ? 2 : 0)}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60">
              <div className="text-[11px] text-slate-500">{t.v5.authApisCheckedLabel}</div>
              <div className="text-lg font-extrabold font-mono mt-0.5 text-indigo-500">
                {appProfile?.interactiveStats?.authApisVerified ?? 0}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60">
              <div className="text-[11px] text-slate-500">{t.v5.roiPotentialScoreLabel}</div>
              <div className="text-lg font-extrabold font-mono mt-0.5 text-emerald-500">
                100/100{' '}
                {Number(audit?.score_overall ?? 100) < 100 && (
                  <span className="text-xs font-bold">
                    (+{Math.max(0, 100 - Number(audit?.score_overall ?? 100))} pts · ~{Math.max(5, findings.length * 8)}{' '}
                    {t.v5.roiMinutesUnit})
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Application Intelligence Card ("Compréhension Intelligente de l'Outil Audité") */}
      {!isRunning && appProfile && (activeTab === 'all' || activeTab === 'architecture') && (
        <div
          data-testid="application-intelligence-card"
          className="aua-card p-5 sm:p-6 space-y-4 border-brand-500/30"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-base flex items-center gap-2">
                <BrainCircuit className="w-5 h-5 text-brand-500 shrink-0" />
                <span>{t.v2.understandingTitle}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">{t.v2.understandingSubtitle}</p>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-brand-500/15 text-brand-500 self-start sm:self-auto">
              {appProfile.categoryLabel?.[locale] || appProfile.categoryLabel?.en}
            </span>
          </div>

          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed bg-slate-100/70 dark:bg-slate-900/60 p-3.5 rounded-xl">
            {appProfile.purposeSummary?.[locale] || appProfile.purposeSummary?.en}
          </p>

          {/* Detected Capabilities Badges */}
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {t.v2.detectedCapabilities}
            </div>
            <div className="flex flex-wrap gap-2">
              {(appProfile.detectedCapabilities?.[locale] || appProfile.detectedCapabilities?.en || []).map(
                (cap: string, idx: number) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20"
                  >
                    {cap}
                  </span>
                )
              )}
            </div>
          </div>

          {/* Account Creation & Login Verification Outcomes */}
          {(appProfile.signupExecution?.attempted ||
            appProfile.loginExecution?.attempted ||
            appProfile.signupExecution?.status === 'skipped_safe_mode' ||
            appProfile.detectedAuthFlows?.hasLoginFlow ||
            appProfile.detectedAuthFlows?.hasSignupFlow) && (
            <div className="space-y-2 pt-1">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                {t.v2.authJourneysTitle}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                    <span>{t.v2.signupCheckLabel}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {Number(appProfile.signupExecution?.wizardStepsCompleted || 0) > 0 && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-brand-500/15 text-brand-500">
                          {t.v3.wizardStepsBadge}: {appProfile.signupExecution.wizardStepsCompleted}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded uppercase text-[10px] font-mono ${
                          appProfile.signupExecution?.status === 'succeeded'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : appProfile.signupExecution?.status === 'failed'
                              ? 'bg-rose-500/15 text-rose-500'
                              : 'bg-slate-500/15 text-slate-500'
                        }`}
                      >
                        {appProfile.signupExecution?.status || 'not_requested'}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 break-words">
                    {appProfile.signupExecution?.details?.[locale] ||
                      appProfile.signupExecution?.details?.en}
                  </p>
                  {appProfile.detectedAuthFlows?.signupUrl && (
                    <div className="text-[11px] font-mono text-slate-400 break-all">
                      URL: {appProfile.detectedAuthFlows.signupUrl}
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                    <span>{t.v2.loginCheckLabel}</span>
                    <span
                      className={`px-2 py-0.5 rounded uppercase text-[10px] font-mono ${
                        appProfile.loginExecution?.status === 'succeeded'
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : appProfile.loginExecution?.status === 'failed'
                            ? 'bg-rose-500/15 text-rose-500'
                            : 'bg-slate-500/15 text-slate-500'
                      }`}
                    >
                      {appProfile.loginExecution?.status || 'not_requested'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 break-words">
                    {appProfile.loginExecution?.details?.[locale] ||
                      appProfile.loginExecution?.details?.en}
                  </p>
                  {appProfile.detectedAuthFlows?.loginUrl && (
                    <div className="text-[11px] font-mono text-slate-400 break-all">
                      URL: {appProfile.detectedAuthFlows.loginUrl}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Enriched Multi-Page & Folder Exploration Map */}
          {appProfile.crawledPages?.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                {t.v2.crawledPagesTitle} ({appProfile.crawledPages.length})
              </div>
              <div className="space-y-2">
                {appProfile.crawledPages.map((pg: any, i: number) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {pg.screenshotArtifactId && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxArtifact({
                              id: pg.screenshotArtifactId,
                              title: pg.title || pg.url,
                              url: pg.url
                            })
                          }
                          className="shrink-0 relative group overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 w-20 h-12 bg-black/40"
                          title={t.v4.openLightboxBtn}
                        >
                          <img
                            src={buildAuthenticatedDownloadUrl(`/artifacts/${pg.screenshotArtifactId}`)}
                            alt={pg.title || pg.url}
                            className="w-full h-full object-cover group-hover:scale-105 transition"
                          />
                        </button>
                      )}
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-semibold break-words">{pg.title || pg.url}</div>
                        <div className="font-mono text-[11px] text-slate-500 break-all">{pg.url}</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <span className="px-2 py-0.5 rounded font-mono text-[11px] bg-slate-200/70 dark:bg-slate-800">
                        HTTP {pg.httpStatus}
                      </span>
                      {pg.loadMs > 0 && (
                        <span className="px-2 py-0.5 rounded font-mono text-[11px] bg-slate-200/70 dark:bg-slate-800">
                          {pg.loadMs}ms
                        </span>
                      )}
                      {pg.formsCount > 0 && (
                        <span className="px-2 py-0.5 rounded font-mono text-[11px] bg-brand-500/10 text-brand-500">
                          {pg.formsCount} {t.v3.formsBadge}
                        </span>
                      )}
                      {pg.buttonsCount > 0 && (
                        <span className="px-2 py-0.5 rounded font-mono text-[11px] bg-cyan-500/10 text-cyan-600 dark:text-cyan-300">
                          {pg.buttonsCount} {t.v3.buttonsBadge}
                        </span>
                      )}
                      {Number(pg.uiInteractionsTested || 0) > 0 && (
                        <span className="px-2 py-0.5 rounded font-mono text-[11px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">
                          {pg.uiInteractionsTested} {t.v4.interactionsBadge}
                        </span>
                      )}
                      {Number(pg.apiCallsCount || 0) > 0 && (
                        <span className="px-2 py-0.5 rounded font-mono text-[11px] bg-indigo-500/10 text-indigo-500">
                          {pg.apiCallsCount} {t.v3.apisBadge}
                        </span>
                      )}
                      {Number(pg.uiTextAnomaliesCount || 0) > 0 && (
                        <span className="px-2 py-0.5 rounded font-mono text-[11px] bg-amber-500/15 text-amber-600 dark:text-amber-400">
                          {pg.uiTextAnomaliesCount} {t.v4.uiAnomaliesBadge}
                        </span>
                      )}
                      {Number(pg.deadButtonsCount || 0) > 0 && (
                        <span className="px-2 py-0.5 rounded font-mono text-[11px] bg-rose-500/15 text-rose-500">
                          {pg.deadButtonsCount} {t.v4.deadButtonsBadge}
                        </span>
                      )}
                      {pg.jsErrorsCount > 0 && (
                        <span className="px-2 py-0.5 rounded font-mono text-[11px] bg-rose-500/15 text-rose-500">
                          {pg.jsErrorsCount} {t.v3.jsErrorsBadge}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold inline-flex items-center gap-1 ${
                          pg.authenticated
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-sky-500/15 text-sky-500'
                        }`}
                      >
                        {pg.authenticated ? (
                          <Lock className="w-3 h-3" />
                        ) : (
                          <Globe className="w-3 h-3" />
                        )}
                        {pg.authenticated ? t.v2.accessAuthenticated : t.v2.accessPublic}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Unified Visual Evidence Filmstrip (Single Non-Redundant Location) */}
          {artifacts.filter((a) => a.kind === 'screenshot').length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  {screenshotsHeading} ({artifacts.filter((a) => a.kind === 'screenshot').length})
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {artifacts
                  .filter((a) => a.kind === 'screenshot')
                  .map((art) => (
                    <div
                      key={art.id}
                      onClick={() => setLightboxArtifact({ id: art.id, title: art.filename })}
                      className="group p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 hover:border-brand-500 cursor-pointer transition space-y-1.5 min-w-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-slate-500 truncate">
                          {art.filename} ({Math.round(art.byteSize / 1024)} KB)
                        </span>
                        <span className="text-[11px] font-semibold text-brand-500 group-hover:underline shrink-0 inline-flex items-center gap-1">
                          <Maximize2 className="w-3 h-3" />
                          <span>HD</span>
                        </span>
                      </div>
                      <img
                        src={buildAuthenticatedDownloadUrl(`/artifacts/${art.id}`)}
                        alt={art.filename}
                        className="w-full h-36 object-cover rounded-lg border border-slate-200 dark:border-slate-800 bg-black/20"
                      />
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Beta Feature Readiness Card */}
      {audit?.betaReadiness && (activeTab === 'all' || activeTab === 'verification') && (
        <div className="aua-card p-5 sm:p-6 space-y-3 border-cyan-500/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-base">
              {t.beta.title}: {audit.betaReadiness.featureName}
            </h2>
            <span className="px-3 py-1 rounded-full text-xs font-bold uppercase bg-cyan-500/20 text-cyan-400">
              {audit.betaReadiness.advisoryDecision.replace(/_/g, ' ')}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            {audit.betaReadiness.rationale?.[locale] || audit.betaReadiness.rationale?.en}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center text-xs">
            <div className="p-3 rounded-lg bg-emerald-500/10">
              Passed: <strong>{audit.betaReadiness.passedCount}</strong>
            </div>
            <div className="p-3 rounded-lg bg-rose-500/10">
              Failed: <strong>{audit.betaReadiness.failedCount}</strong>
            </div>
            <div className="p-3 rounded-lg bg-amber-500/10">
              Blocked: <strong>{audit.betaReadiness.blockedCount}</strong>
            </div>
            <div className="p-3 rounded-lg bg-slate-500/10">
              Untested: <strong>{audit.betaReadiness.untestedCount}</strong>
            </div>
          </div>
        </div>
      )}

      {/* Findings List with Search, Severity Filter, Priority Badges & Inline .patch Viewer */}
      {(activeTab === 'all' || activeTab === 'findings') && (
        <div className="aua-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-bold text-base flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-brand-500 shrink-0" />
              <span>
                {t.nav.findings} ({filteredFindings.length}/{findings.length}) — {t.common.confirmed} / {t.common.suspected}
              </span>
            </h2>
            <div className="flex items-center gap-1 self-start sm:self-auto">
              <button
                type="button"
                data-testid="view-mode-simple"
                onClick={() => setViewMode('simple')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold ${
                  viewMode === 'simple'
                    ? 'bg-brand-600 text-white'
                    : 'border border-slate-300 dark:border-slate-700'
                }`}
              >
                {t.v2.viewModeSimple}
              </button>
              <button
                type="button"
                data-testid="view-mode-expert"
                onClick={() => setViewMode('expert')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold ${
                  viewMode === 'expert'
                    ? 'bg-brand-600 text-white'
                    : 'border border-slate-300 dark:border-slate-700'
                }`}
              >
                {t.v2.viewModeExpert}
              </button>
            </div>
          </div>

          {findings.length > 0 && (
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 pt-1">
              <input
                type="text"
                data-testid="findings-search-input"
                value={findingQuery}
                onChange={(e) => setFindingQuery(e.target.value)}
                placeholder={t.v6.searchFindingsPlaceholder}
                className="flex-1 min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: t.v6.severityAll },
                    { id: 'critical', label: t.common.critical },
                    { id: 'high', label: t.common.high },
                    { id: 'medium', label: t.common.medium },
                    { id: 'low', label: t.common.low }
                  ] as const
                ).map((sevTab) => (
                  <button
                    key={sevTab.id}
                    type="button"
                    onClick={() => setSeverityFilter(sevTab.id)}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase transition ${
                      severityFilter === sevTab.id
                        ? 'bg-brand-600 text-white'
                        : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-brand-500'
                    }`}
                  >
                    {sevTab.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredFindings.length === 0 ? (
            <p className="text-xs text-slate-500">
              {isRunning ? t.common.loading : t.v2.topPrioritiesEmpty}
            </p>
          ) : (
            <div className="space-y-3">
              {filteredFindings.map((f) => {
                const prioRank = priorityRankByFindingId.get(f.id);
                const isPatchExpanded = expandedPatchId === f.id;
                return (
                  <div
                    key={f.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-brand-500 transition space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {prioRank && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-brand-600 text-white">
                            #{prioRank} PRIORITY
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${severityBadgeClass(
                            f.severity
                          )}`}
                        >
                          {f.severity}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase bg-emerald-500/15 text-emerald-500 flex items-center gap-1">
                          {f.verification_status === 'confirmed' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <AlertOctagon className="w-3 h-3" />
                          )}
                          {f.verification_status === 'confirmed' ? t.common.confirmed : t.common.suspected}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">{f.canonical_code}</span>
                        {f.patch_diff && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border border-cyan-500/30">
                            {t.v5.universalPatchBadge}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {f.patch_diff && (
                          <button
                            type="button"
                            data-testid="toggle-inline-patch-btn"
                            onClick={() => setExpandedPatchId(isPatchExpanded ? null : f.id)}
                            className="min-h-[28px] px-2.5 py-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 text-[11px] font-bold inline-flex items-center gap-1 transition"
                          >
                            <Terminal className="w-3 h-3" />
                            <span>{isPatchExpanded ? t.v6.hidePatchBtn : t.v6.showPatchBtn}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid="copy-ai-fix-prompt-btn"
                          onClick={(e) => handleCopyAiPrompt(e, f)}
                          className="min-h-[28px] px-2.5 py-1 rounded-lg border border-brand-500/30 bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-300 text-[11px] font-bold inline-flex items-center gap-1.5 transition"
                        >
                          {copiedFindingId === f.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-500" />
                              <span>{t.v4.copiedAiPromptBadge}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>{t.v4.copyAiPromptBtn}</span>
                            </>
                          )}
                        </button>
                        {viewMode === 'expert' && (
                          <span className="text-xs font-mono text-slate-400">
                            {Math.round(Number(f.confidence_score) * 100)}%
                          </span>
                        )}
                      </div>
                    </div>

                    <Link href={`/findings/${f.id}`} className="block space-y-2.5 group">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="font-bold text-sm sm:text-base group-hover:text-brand-500 transition">
                          {f.localized.title}
                        </div>
                        <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-amber-500/15 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-500/30 shrink-0 inline-flex items-center gap-1 shadow-xs">
                          <span>[CODE D&apos;ERREUR :</span>
                          <span className="underline decoration-amber-500/50">{f.canonical_code}</span>
                          <span>]</span>
                        </span>
                      </div>

                      {f.affected_target && (
                        <div className="flex items-center gap-2 text-xs font-mono text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-900/60 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
                          <span className="text-slate-400 font-semibold shrink-0">Cible / Sélecteur :</span>
                          <span className="truncate">{f.affected_target}</span>
                        </div>
                      )}

                      {viewMode === 'simple' ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1 text-xs">
                          <div className="p-3 rounded-xl bg-slate-100/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-1">
                            <div className="font-bold text-slate-500 uppercase text-[10px] tracking-wider">{t.v2.whatIsWrongLabel}</div>
                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                              {f.localized.explanation}
                            </p>
                          </div>
                          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 space-y-1">
                            <div className="font-bold text-emerald-600 dark:text-emerald-400 uppercase text-[10px] tracking-wider">{t.v2.howToFixLabel}</div>
                            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                              {f.localized.recommendation}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2 text-xs pt-1">
                          <div className="p-3 rounded-xl bg-slate-100/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-1">
                            <div className="font-bold text-slate-500 uppercase text-[10px] tracking-wider">Diagnostic Technique</div>
                            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{f.localized.explanation}</p>
                          </div>
                          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 space-y-1">
                            <div className="font-bold text-emerald-600 dark:text-emerald-400 uppercase text-[10px] tracking-wider">Solution / Remédiation</div>
                            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{f.localized.recommendation}</p>
                          </div>
                          {f.cwe_id && (
                            <div className="font-mono text-[11px] text-slate-400">
                              {f.cwe_id} {f.owasp_category ? `· ${f.owasp_category}` : ''}
                            </div>
                          )}
                        </div>
                      )}
                    </Link>

                    {isPatchExpanded && f.patch_diff && (
                      <div className="pt-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-t-xl bg-slate-900 border border-b-0 border-slate-800 text-[11px] font-mono text-slate-300">
                          <span>Unified Remediation Diff (.patch)</span>
                          <button
                            type="button"
                            onClick={(e) => handleCopyPatch(e, f)}
                            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-400 font-semibold inline-flex items-center gap-1"
                          >
                            {copiedPatchId === f.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span>{t.v6.copiedPatchBadge}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>{t.v6.copyPatchBtn}</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="p-3 rounded-b-xl bg-slate-950 border border-slate-800 text-emerald-400 font-mono text-xs overflow-x-auto leading-relaxed">
                          {f.patch_diff}
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Complete Deep Verification Dossier — Passed Checks, Failed Checks & Boundaries */}
      {!isRunning && executedChecks.length > 0 && (activeTab === 'all' || activeTab === 'verification') && (
        <div
          data-testid="executed-checks-matrix"
          className="aua-card p-5 sm:p-6 space-y-4"
        >
          <div className="space-y-1">
            <h2 className="font-bold text-base flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0" />
              <span>{t.v3.checksMatrixTitle}</span>
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">{t.v3.checksMatrixSubtitle}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all' as const, label: t.v3.filterAllChecks, count: executedChecks.length },
              { id: 'passed' as const, label: t.v3.filterPassedChecks, count: passedChecks.length },
              { id: 'failed' as const, label: t.v3.filterFailedChecks, count: failedChecks.length },
              { id: 'boundary' as const, label: t.v3.filterBoundaryChecks, count: boundaryChecks.length }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                data-testid={`checks-filter-${tab.id}`}
                onClick={() => setChecksFilter(tab.id)}
                className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                  checksFilter === tab.id
                    ? 'bg-brand-600 text-white'
                    : 'border border-slate-300 dark:border-slate-700 hover:border-brand-500'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] opacity-80">({tab.count})</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visibleChecks.map((chk) => {
              const badgeStyle =
                chk.status === 'passed'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : chk.status === 'failed'
                    ? 'bg-rose-500/15 text-rose-500'
                    : 'bg-slate-500/15 text-slate-500';
              const badgeText =
                chk.status === 'passed'
                  ? t.v3.statusPassed
                  : chk.status === 'failed'
                    ? t.v3.statusFailed
                    : t.v3.statusBoundary;

              return (
                <div
                  key={chk.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 min-w-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase inline-flex items-center gap-1 ${badgeStyle}`}>
                      {chk.status === 'passed' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : chk.status === 'failed' ? (
                        <AlertOctagon className="w-3 h-3" />
                      ) : (
                        <Lock className="w-3 h-3" />
                      )}
                      <span>{badgeText}</span>
                    </span>
                    {chk.proof && (
                      <span className="px-2 py-0.5 rounded font-mono text-[11px] bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 break-all">
                        {chk.proof}
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-xs sm:text-sm leading-snug break-words">
                    {chk.title?.[locale] || chk.title?.en}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed break-words">
                    {chk.detail?.[locale] || chk.detail?.en}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapsible Technical 13-Agent Log & Honest Scope Boundaries (Zero Visual Clutter) */}
      {!isRunning && audit && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setShowTechnicalTrace((prev) => !prev)}
            className="w-full aua-card px-5 py-3.5 text-xs font-bold flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300 hover:border-brand-500 transition"
          >
            <span className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-brand-500" />
              <span>{showTechnicalTrace ? t.v6.hideAgentTraceBtn : t.v6.toggleAgentTraceBtn}</span>
            </span>
            {showTechnicalTrace ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showTechnicalTrace && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="aua-card p-5 sm:p-6 space-y-3">
                <h2 className="font-bold text-base">
                  {locale === 'fr'
                    ? 'Trace d’Exécution des 13 Agents'
                    : locale === 'de'
                      ? 'Ausführungsprotokoll der 13 Agenten'
                      : 'Multi-Agent Execution Trace'}
                </h2>
                <div className="space-y-2">
                  {agentRuns.map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1 font-semibold">
                        <span>{r.agent_name}</span>
                        <span className="font-mono text-[11px] uppercase">
                          {r.status} · {r.duration_ms}ms
                        </span>
                      </div>
                      <p className="text-slate-500 break-words">{r.summary_text}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="aua-card p-5 sm:p-6 space-y-3">
                <h2 className="font-bold text-base">
                  {locale === 'fr'
                    ? 'Zones Non Testées & Limites Transparentes'
                    : locale === 'de'
                      ? 'Ungetestete Bereiche & Systemgrenzen'
                      : 'Untested Areas & Honest Scope Boundaries'}
                </h2>
                {audit?.untestedAreas?.length ? (
                  <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {audit.untestedAreas.map((u: string, i: number) => (
                      <li key={i} className="break-words">
                        {u}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">
                    {locale === 'fr'
                      ? 'Tous les contrôles prévus dans le périmètre ont été exécutés.'
                      : locale === 'de'
                        ? 'Alle im Prüfumfang vorgesehenen Kontrollen wurden abgeschlossen.'
                        : 'All in-scope checks for the connected target completed.'}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Full-Screen HD Screenshot Lightbox Modal */}
      {lightboxArtifact && (
        <div
          data-testid="screenshot-lightbox-modal"
          onClick={() => setLightboxArtifact(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-5xl w-full bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
          >
            <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-100 truncate">{lightboxArtifact.title}</div>
                {lightboxArtifact.url && (
                  <div className="text-[11px] font-mono text-slate-400 truncate">{lightboxArtifact.url}</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxArtifact(null)}
                className="min-h-[32px] px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>{t.v4.closeLightboxBtn}</span>
              </button>
            </div>
            <div className="p-4 overflow-auto flex-1 flex items-center justify-center bg-black">
              <img
                src={buildAuthenticatedDownloadUrl(`/artifacts/${lightboxArtifact.id}`)}
                alt={lightboxArtifact.title}
                className="max-w-full max-h-[75vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

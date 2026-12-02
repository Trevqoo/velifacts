'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Copy, Check } from 'lucide-react';
import { AppShell } from '../../../components/AppShell';
import { usePlatform } from '../../../context/PlatformContext';
import { apiRequest, buildAuthenticatedDownloadUrl } from '../../../lib/api';

export default function FindingDetailPage() {
  const params = useParams<{ id: string }>();
  const { locale, t } = usePlatform();
  const [finding, setFinding] = useState<any>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const load = () => {
    apiRequest(`/findings/${params.id}?locale=${locale}`)
      .then((res) => setFinding(res.finding))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [params.id, locale]);

  const updateStatus = async (status: string) => {
    await apiRequest(`/findings/${params.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
    load();
  };

  const handleCopyAiPrompt = () => {
    if (!finding) return;
    const promptLines = [
      `# AI Remediation Prompt — ${finding.canonical_code} (${String(finding.severity || '').toUpperCase()})`,
      `Target Application / Route: ${finding.affected_target || ''}`,
      `Issue Title: ${finding.localized?.title || finding.canonical_code}`,
      ``,
      `## Verified Evidence & Problem Explanation`,
      `${finding.localized?.explanation || ''}`,
      finding.evidence ? `\nObserved Proof:\n\`\`\`json\n${JSON.stringify(finding.evidence, null, 2)}\n\`\`\`` : '',
      ``,
      `## Required Engineering Fix`,
      `${finding.localized?.recommendation || ''}`,
      finding.patch_diff ? `\nSuggested Patch:\n\`\`\`diff\n${finding.patch_diff}\n\`\`\`` : '',
      ``,
      `Please locate the responsible component/route in the codebase, apply the fix cleanly without breaking existing functionality, and add or update automated tests to prevent regression.`
    ]
      .filter(Boolean)
      .join('\n');

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(promptLines).catch(() => {});
    }
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2200);
  };

  if (!finding) {
    return (
      <AppShell title="Finding Details">
        <div className="aua-card p-8 text-sm text-center">{t.common.loading}</div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title={finding.localized.title}
      subtitle={`${finding.canonical_code} · ${finding.severity.toUpperCase()} · ${finding.verification_status.toUpperCase()} (${Math.round(Number(finding.confidence_score) * 100)}% confidence)`}
    >
      <div className="max-w-4xl space-y-5">
        <div className="aua-card p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-mono break-all">
            Target: <strong>{finding.affected_target}</strong>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="copy-ai-fix-prompt-btn"
              onClick={handleCopyAiPrompt}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-brand-500/40 bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-300 text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              {copiedPrompt ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{t.v4.copiedAiPromptBadge}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{t.v4.copyAiPromptBtn}</span>
                </>
              )}
            </button>
            <select
              aria-label="Finding workflow status"
              value={finding.status}
              onChange={(e) => updateStatus(e.target.value)}
              className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <option value="open">Open</option>
              <option value="acknowledged">Acknowledged</option>
              <option value="resolved">Resolved</option>
              <option value="false_positive">False Positive</option>
            </select>
          </div>
        </div>

        <div className="aua-card p-6 space-y-4">
          <div>
            <h2 className="text-xs font-bold uppercase text-slate-400">{t.v2.whatIsWrongLabel} ({locale.toUpperCase()})</h2>
            <p className="text-sm mt-1 leading-relaxed">{finding.localized.explanation}</p>
          </div>
          <div>
            <h2 className="text-xs font-bold uppercase text-slate-400">{t.v2.whyItMattersLabel}</h2>
            <p className="text-sm mt-1 leading-relaxed">{finding.localized.businessImpact}</p>
          </div>
          <div>
            <h2 className="text-xs font-bold uppercase text-brand-500">{t.v2.howToFixLabel}</h2>
            <p className="text-sm mt-1 leading-relaxed">{finding.localized.recommendation}</p>
          </div>
        </div>

        <div className="aua-card p-6 space-y-3">
          <h2 className="font-bold text-sm">Canonical Technical Evidence (Unmodified Across Languages)</h2>
          {finding.evidence?.screenshotArtifactId && (
            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase text-slate-400">Verified Visual Evidence</div>
              <img
                src={buildAuthenticatedDownloadUrl(`/artifacts/${finding.evidence.screenshotArtifactId}`)}
                alt="Verified Finding Screenshot"
                className="w-full max-h-80 object-contain rounded-xl border border-slate-200 dark:border-slate-800 bg-black/30"
              />
            </div>
          )}
          <pre className="p-4 rounded-xl bg-slate-950 text-slate-200 text-xs font-mono overflow-x-auto">
            {JSON.stringify(finding.evidence, null, 2)}
          </pre>
          {finding.reproductionSteps?.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase text-slate-400 mb-1">Reproduction Steps</h3>
              <ol className="list-decimal pl-5 text-xs space-y-1">
                {finding.reproductionSteps.map((s: string, idx: number) => (
                  <li key={idx}>{s}</li>
                ))}
              </ol>
            </div>
          )}
          {finding.verification_notes && (
            <p className="text-xs text-emerald-500">Verification Note: {finding.verification_notes}</p>
          )}
        </div>

        {finding.patch_diff && (
          <div className="aua-card p-6 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm">Suggested Unified Patch (.patch)</h2>
              <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[11px] font-bold uppercase">
                {finding.fix_status} — Review Before Applying
              </span>
            </div>
            <pre className="p-4 rounded-xl bg-slate-950 text-emerald-300 text-xs font-mono overflow-x-auto">
              {finding.patch_diff}
            </pre>
          </div>
        )}
      </div>
    </AppShell>
  );
}

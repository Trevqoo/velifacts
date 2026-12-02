'use client';

import React from 'react';
import Link from 'next/link';
import { AppShell } from '../../components/AppShell';
import { usePlatform } from '../../context/PlatformContext';

export default function IntegrationsPage() {
  const { t } = usePlatform();

  return (
    <AppShell
      title={t.nav.integrations}
      subtitle="Connect GitHub repositories, OpenAPI contracts, CI/CD webhooks, and the Local CLI scanner."
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="aua-card p-6 space-y-2">
          <h2 className="font-bold text-base">GitHub Integration (Active)</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Connect public repositories immediately or attach a least-privilege Contents:Read token in Smart Test Access for private repositories. GitLab and Bitbucket connectors share the extensible VCS adapter roadmap.
          </p>
          <Link
            href="/projects/new"
            className="inline-flex min-h-[38px] items-center px-4 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold"
          >
            Connect GitHub Repository
          </Link>
        </div>

        <div className="aua-card p-6 space-y-2">
          <h2 className="font-bold text-base">Local CLI Scanner (Active)</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Run static code, secret, Dockerfile, and live OSV.dev dependency scans locally before pushing code:
          </p>
          <pre className="p-3 rounded-lg bg-slate-950 text-emerald-300 text-xs font-mono overflow-x-auto">
            npm run cli -- scan ./my-service
          </pre>
        </div>

        <div className="aua-card p-6 space-y-2">
          <h2 className="font-bold text-base">CI/CD Deployment & PR Webhooks</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Generate a signed schedule webhook in Scheduled Audits and trigger automated non-duplicate regression checks from GitHub Actions or GitLab CI.
          </p>
          <Link
            href="/schedules"
            className="inline-flex min-h-[38px] items-center px-4 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
          >
            Configure Webhook Trigger
          </Link>
        </div>

        <div className="aua-card p-6 space-y-2">
          <h2 className="font-bold text-base">Private Infrastructure Agent (Phase 4 Roadmap)</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Outbound-only private VPC agents for air-gapped internal staging networks are designed in our enterprise roadmap without exposing inbound firewall ports.
          </p>
        </div>
      </div>
    </AppShell>
  );
}

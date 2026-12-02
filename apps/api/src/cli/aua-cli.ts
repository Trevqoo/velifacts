#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { runCodeAnalysisAgent, runInfrastructureAgent, runSecurityAgent } from '../agents/security-code-api-agents';
import type { AuditRuntimeContext } from '../agents/types';

async function scanLocalDirectory(targetDir: string) {
  const resolved = path.resolve(targetDir);
  if (!fs.existsSync(resolved)) {
    console.error(`[AUA CLI] Directory does not exist: ${resolved}`);
    process.exit(1);
  }

  const sourceFiles: Array<{ relativePath: string; sizeBytes: number; content: string }> = [];
  const allowedExts = new Set(['.ts', '.tsx', '.js', '.jsx', '.json', '.py', '.yml', '.yaml']);

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist' || entry.name === '.next') {
        continue;
      }
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (
        allowedExts.has(path.extname(entry.name).toLowerCase()) ||
        entry.name.toLowerCase() === 'dockerfile' ||
        entry.name === 'requirements.txt'
      ) {
        const stat = fs.statSync(full);
        if (stat.size <= 512_000 && sourceFiles.length < 200) {
          sourceFiles.push({
            relativePath: path.relative(resolved, full).replace(/\\/g, '/'),
            sizeBytes: stat.size,
            content: fs.readFileSync(full, 'utf8')
          });
        }
      }
    }
  }

  walk(resolved);

  const ctx: AuditRuntimeContext = {
    auditId: 'cli_local_run',
    tenantId: 'cli_local',
    projectId: 'cli_local',
    projectName: path.basename(resolved),
    connectionType: 'cli',
    environmentType: 'local',
    mode: 'cli',
    safeNonDestructive: true,
    activeModules: new Set(['security', 'code_architecture', 'reliability_infra']),
    credentials: [],
    spendingRemainingUsd: 0,
    discovery: {
      responseHeaders: {},
      setCookies: [],
      detectedStack: [],
      discoveredLinks: [],
      discoveredFormsCount: 0,
      observedApiCalls: [],
      sourceFiles
    },
    executedChecks: [],
    liveCounters: {
      pagesExplored: 0,
      checksExecuted: 0,
      interactionsTested: 0,
      apiCallsObserved: 0,
      screenshotsCaptured: 0,
      findingsDetected: 0
    },
    liveEvents: [],
    emitLive: () => {},
    candidates: [],
    untestedAreas: ['Browser & live HTTP checks omitted in local source-only CLI scan.'],
    storageBytesAdded: 0,
    browserDurationMs: 0,
    checkCancelled: async () => false
  };

  await runSecurityAgent(ctx);
  await runCodeAnalysisAgent(ctx);
  await runInfrastructureAgent(ctx);

  const summary = {
    tool: 'AI Universal Auditor CLI',
    scannedDirectory: resolved,
    filesInspected: sourceFiles.length,
    totalFindings: ctx.candidates.length,
    findings: ctx.candidates
  };

  console.log(JSON.stringify(summary, null, 2));
}

const args = process.argv.slice(2);
const cmd = args[0];
const target = args[1] || '.';

if (cmd === 'scan') {
  scanLocalDirectory(target).catch((err) => {
    console.error('[AUA CLI Error]', err);
    process.exit(1);
  });
} else {
  console.log('AI Universal Auditor CLI (v1.0.0)');
  console.log('Usage: npm run cli -- scan <directory>');
}

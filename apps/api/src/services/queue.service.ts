import { getConfig } from '../config';
import { getDb } from '../db/adapter';
import { randomId } from '../security/crypto-vault';
import { executeClaimedAuditJob } from '../agents/orchestrator';

let workerInterval: NodeJS.Timeout | null = null;
let scheduleInterval: NodeJS.Timeout | null = null;
let activeSlots = 0;
let isShuttingDown = false;

export async function triggerWorkerTick(): Promise<boolean> {
  if (isShuttingDown) return false;
  const cfg = getConfig();
  if (activeSlots >= cfg.workerConcurrency) return false;

  const db = await getDb();
  const claimed = await db.claimNextQueuedAudit(cfg.workerId);
  if (!claimed) return false;

  activeSlots++;
  executeClaimedAuditJob(claimed)
    .catch((err) => {
      console.error('[Worker] Unhandled job execution error:', err);
    })
    .finally(() => {
      activeSlots = Math.max(0, activeSlots - 1);
    });

  return true;
}

export async function evaluateDueSchedules(): Promise<number> {
  const db = await getDb();
  const now = new Date();
  const nowIso = now.toISOString();

  const dueSchedules = await db.query<Record<string, any>>(
    `SELECT * FROM audit_schedules
     WHERE is_active = $1 AND next_run_at IS NOT NULL AND next_run_at <= $2`,
    [true, nowIso]
  );

  let launched = 0;
  for (const sched of dueSchedules) {
    // Prevent duplicate scan if project already has a queued or running audit
    const activeExisting = await db.queryOne(
      `SELECT id FROM audits
       WHERE project_id = $1 AND status IN ('queued', 'preparing', 'running', 'verifying', 'generating_report')`,
      [sched.project_id]
    );

    const nextDate = computeNextScheduleTime(sched.trigger_type, now);
    await db.execute(
      'UPDATE audit_schedules SET last_run_at = $1, next_run_at = $2 WHERE id = $3',
      [nowIso, nextDate, sched.id]
    );

    if (activeExisting) continue;

    await db.execute(
      `INSERT INTO audits
       (id, tenant_id, project_id, triggered_by, mode, selected_modules_json, environment_type,
        safe_non_destructive, scope_approved, scope_approved_by, scope_approved_at, status,
        progress_percent, current_stage, queued_at, created_at)
       VALUES ($1,$2,$3,$4,'scheduled',$5,'production',$6,$7,$4,$8,'queued',0,'queued',$8,$8)`,
      [
        randomId('aud'),
        sched.tenant_id,
        sched.project_id,
        sched.created_by,
        sched.selected_modules_json || '[]',
        true,
        true,
        nowIso
      ]
    );
    launched++;
  }

  return launched;
}

export function computeNextScheduleTime(triggerType: string, fromDate = new Date()): string | null {
  const d = new Date(fromDate.getTime());
  if (triggerType === 'daily') {
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString();
  }
  if (triggerType === 'weekly') {
    d.setUTCDate(d.getUTCDate() + 7);
    return d.toISOString();
  }
  if (triggerType === 'monthly') {
    d.setUTCMonth(d.getUTCMonth() + 1);
    return d.toISOString();
  }
  return null;
}

export async function startAutonomousWorkerLoop(): Promise<void> {
  if (workerInterval) return;
  isShuttingDown = false;
  const cfg = getConfig();
  const db = await getDb();

  // Crash recovery on startup
  await db.recoverStaleAudits(cfg.workerJobTimeoutMs);

  workerInterval = setInterval(() => {
    triggerWorkerTick().catch(() => {});
  }, cfg.workerPollIntervalMs);

  scheduleInterval = setInterval(() => {
    evaluateDueSchedules().catch(() => {});
    db.recoverStaleAudits(cfg.workerJobTimeoutMs).catch(() => {});
  }, 15_000);
}

export async function stopAutonomousWorkerLoop(maxDrainMs = 10_000): Promise<void> {
  isShuttingDown = true;
  if (workerInterval) {
    clearInterval(workerInterval);
    workerInterval = null;
  }
  if (scheduleInterval) {
    clearInterval(scheduleInterval);
    scheduleInterval = null;
  }
  const deadline = Date.now() + maxDrainMs;
  while (activeSlots > 0 && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 100));
  }
}

export function getWorkerRuntimeStats() {
  const cfg = getConfig();
  return {
    workerId: cfg.workerId,
    activeSlots,
    maxConcurrency: cfg.workerConcurrency,
    running: Boolean(workerInterval)
  };
}

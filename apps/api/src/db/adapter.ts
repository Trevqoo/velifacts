import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { DatabaseSync } from 'node:sqlite';
import { getConfig } from '../config';

export interface DbAdapter {
  readonly dialect: 'postgres' | 'sqlite';
  query<T = Record<string, any>>(sql: string, params?: any[]): Promise<T[]>;
  queryOne<T = Record<string, any>>(sql: string, params?: any[]): Promise<T | null>;
  execute(sql: string, params?: any[]): Promise<{ changes: number }>;
  claimNextQueuedAudit(workerId: string): Promise<Record<string, any> | null>;
  recoverStaleAudits(staleMs: number): Promise<number>;
  close(): Promise<void>;
}

function convertPgPlaceholdersToSqlite(sql: string, params: any[] = []): { sql: string; params: any[] } {
  const expandedParams: any[] = [];
  const convertedSql = sql.replace(/\$(\d+)/g, (_match, idxStr) => {
    const idx = Number(idxStr) - 1;
    let val = params[idx];
    if (typeof val === 'boolean') val = val ? 1 : 0;
    if (val instanceof Date) val = val.toISOString();
    if (val === undefined) val = null;
    expandedParams.push(val);
    return '?';
  });
  return { sql: convertedSql, params: expandedParams };
}

class PostgresDbAdapter implements DbAdapter {
  readonly dialect = 'postgres' as const;
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString, max: 12 });
  }

  async initSchema(): Promise<void> {
    const schemaPath = path.resolve(__dirname, '../../../../db/schema.postgres.sql');
    const ddl = fs.readFileSync(schemaPath, 'utf8');
    await this.pool.query(ddl);
  }

  async query<T = Record<string, any>>(sql: string, params: any[] = []): Promise<T[]> {
    const res = await this.pool.query(sql, params);
    return res.rows as T[];
  }

  async queryOne<T = Record<string, any>>(sql: string, params: any[] = []): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] ?? null;
  }

  async execute(sql: string, params: any[] = []): Promise<{ changes: number }> {
    const res = await this.pool.query(sql, params);
    return { changes: res.rowCount ?? 0 };
  }

  async claimNextQueuedAudit(workerId: string): Promise<Record<string, any> | null> {
    const nowIso = new Date().toISOString();
    const sql = `
      UPDATE audits
      SET status = 'preparing',
          worker_id = $1,
          worker_heartbeat_at = $2,
          started_at = COALESCE(started_at, $2),
          attempt_count = attempt_count + 1,
          current_stage = 'preparing',
          progress_percent = 5
      WHERE id = (
        SELECT id FROM audits
        WHERE status = 'queued' AND scope_approved = TRUE AND cancel_requested = FALSE
        ORDER BY queued_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      RETURNING *
    `;
    return this.queryOne(sql, [workerId, nowIso]);
  }

  async recoverStaleAudits(staleMs: number): Promise<number> {
    const cutoffIso = new Date(Date.now() - staleMs).toISOString();
    const res = await this.execute(
      `UPDATE audits
       SET status = CASE WHEN attempt_count < max_attempts THEN 'queued' ELSE 'failed' END,
           error_message = CASE WHEN attempt_count < max_attempts THEN error_message ELSE 'Worker heartbeat lost; max retry attempts reached.' END,
           worker_id = NULL
       WHERE status IN ('preparing', 'running', 'verifying', 'generating_report')
         AND worker_heartbeat_at IS NOT NULL
         AND worker_heartbeat_at < $1`,
      [cutoffIso]
    );
    return res.changes;
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

class SqliteWalAdapter implements DbAdapter {
  readonly dialect = 'sqlite' as const;
  private db: DatabaseSync;

  constructor(filePath: string) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    this.db = new DatabaseSync(filePath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.db.exec('PRAGMA foreign_keys = ON;');
  }

  initSchema(sqliteDdl: string): void {
    this.db.exec(sqliteDdl);
    try {
      this.db.exec('ALTER TABLE users ADD COLUMN is_suspended INTEGER NOT NULL DEFAULT 0;');
    } catch {}
    try {
      this.db.exec('ALTER TABLE tenants ADD COLUMN free_full_access INTEGER NOT NULL DEFAULT 0;');
    } catch {}
  }

  async query<T = Record<string, any>>(sql: string, params: any[] = []): Promise<T[]> {
    const conv = convertPgPlaceholdersToSqlite(sql, params);
    const stmt = this.db.prepare(conv.sql);
    return stmt.all(...conv.params) as T[];
  }

  async queryOne<T = Record<string, any>>(sql: string, params: any[] = []): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] ?? null;
  }

  async execute(sql: string, params: any[] = []): Promise<{ changes: number }> {
    const conv = convertPgPlaceholdersToSqlite(sql, params);
    const stmt = this.db.prepare(conv.sql);
    const info = stmt.run(...conv.params);
    return { changes: Number(info.changes ?? 0) };
  }

  async claimNextQueuedAudit(workerId: string): Promise<Record<string, any> | null> {
    const nowIso = new Date().toISOString();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const candidate = this.db
        .prepare(
          `SELECT id FROM audits
           WHERE status = 'queued' AND scope_approved = 1 AND cancel_requested = 0
           ORDER BY queued_at ASC
           LIMIT 1`
        )
        .get() as { id: string } | undefined;

      if (!candidate) {
        this.db.exec('COMMIT');
        return null;
      }

      this.db
        .prepare(
          `UPDATE audits
           SET status = 'preparing',
               worker_id = ?,
               worker_heartbeat_at = ?,
               started_at = COALESCE(started_at, ?),
               attempt_count = attempt_count + 1,
               current_stage = 'preparing',
               progress_percent = 5
           WHERE id = ?`
        )
        .run(workerId, nowIso, nowIso, candidate.id);

      const claimed = this.db
        .prepare('SELECT * FROM audits WHERE id = ?')
        .get(candidate.id) as Record<string, any>;

      this.db.exec('COMMIT');
      return claimed ?? null;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
      throw err;
    }
  }

  async recoverStaleAudits(staleMs: number): Promise<number> {
    const cutoffIso = new Date(Date.now() - staleMs).toISOString();
    const res = await this.execute(
      `UPDATE audits
       SET status = CASE WHEN attempt_count < max_attempts THEN 'queued' ELSE 'failed' END,
           error_message = CASE WHEN attempt_count < max_attempts THEN error_message ELSE 'Worker heartbeat lost; max retry attempts reached.' END,
           worker_id = NULL
       WHERE status IN ('preparing', 'running', 'verifying', 'generating_report')
         AND worker_heartbeat_at IS NOT NULL
         AND worker_heartbeat_at < $1`,
      [cutoffIso]
    );
    return res.changes;
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

export const SQLITE_DDL = `
CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  plan_tier TEXT NOT NULL DEFAULT 'free',
  free_full_access INTEGER NOT NULL DEFAULT 0,
  spending_limit_usd REAL NOT NULL DEFAULT 5.0,
  data_retention_days INTEGER NOT NULL DEFAULT 90,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  preferred_locale TEXT NOT NULL DEFAULT 'en',
  theme_preference TEXT NOT NULL DEFAULT 'dark',
  mfa_enabled INTEGER NOT NULL DEFAULT 0,
  mfa_secret_encrypted TEXT,
  is_platform_admin INTEGER NOT NULL DEFAULT 0,
  is_suspended INTEGER NOT NULL DEFAULT 0,
  onboarding_completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memberships (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, user_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  mfa_verified INTEGER NOT NULL DEFAULT 0,
  ip_address TEXT,
  user_agent TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  connection_type TEXT NOT NULL,
  target_url TEXT,
  repo_url TEXT,
  repo_branch TEXT DEFAULT 'main',
  openapi_spec_json TEXT,
  archive_storage_path TEXT,
  environment_type TEXT NOT NULL DEFAULT 'production',
  detected_stack_json TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_projects_tenant ON projects(tenant_id);

CREATE TABLE IF NOT EXISTS access_credentials (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  access_method TEXT NOT NULL,
  role_name TEXT NOT NULL DEFAULT 'standard',
  encrypted_payload TEXT NOT NULL,
  iv_hex TEXT NOT NULL,
  auth_tag_hex TEXT NOT NULL,
  key_version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active',
  authorized_by TEXT NOT NULL REFERENCES users(id),
  scope_confirmed INTEGER NOT NULL DEFAULT 0,
  last_rotated_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audits (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  triggered_by TEXT REFERENCES users(id),
  mode TEXT NOT NULL,
  selected_modules_json TEXT NOT NULL DEFAULT '[]',
  environment_type TEXT NOT NULL DEFAULT 'production',
  safe_non_destructive INTEGER NOT NULL DEFAULT 1,
  scope_approved INTEGER NOT NULL DEFAULT 0,
  scope_approved_by TEXT REFERENCES users(id),
  scope_approved_at TEXT,
  scope_plan_json TEXT NOT NULL DEFAULT '{}',
  access_credential_ids_json TEXT NOT NULL DEFAULT '[]',
  beta_config_json TEXT,
  baseline_audit_id TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  progress_percent INTEGER NOT NULL DEFAULT 0,
  current_stage TEXT NOT NULL DEFAULT 'queued',
  worker_id TEXT,
  worker_heartbeat_at TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 2,
  cancel_requested INTEGER NOT NULL DEFAULT 0,
  coverage_summary_json TEXT NOT NULL DEFAULT '{}',
  untested_areas_json TEXT NOT NULL DEFAULT '[]',
  executive_summary_json TEXT NOT NULL DEFAULT '{}',
  beta_readiness_json TEXT,
  regression_summary_json TEXT,
  score_overall INTEGER,
  error_message TEXT,
  queued_at TEXT NOT NULL,
  started_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audits_tenant_project ON audits(tenant_id, project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audits_queue ON audits(status, queued_at ASC);

CREATE TABLE IF NOT EXISTS audit_agent_runs (
  id TEXT PRIMARY KEY,
  audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  agent_key TEXT NOT NULL,
  agent_name TEXT NOT NULL,
  status TEXT NOT NULL,
  permissions_json TEXT NOT NULL DEFAULT '[]',
  metrics_json TEXT NOT NULL DEFAULT '{}',
  summary_text TEXT NOT NULL DEFAULT '',
  error_text TEXT,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  started_at TEXT,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS findings (
  id TEXT PRIMARY KEY,
  audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  canonical_code TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  module TEXT NOT NULL,
  agent_key TEXT NOT NULL,
  severity TEXT NOT NULL,
  verification_status TEXT NOT NULL,
  confidence_score REAL NOT NULL DEFAULT 0.85,
  cwe_id TEXT,
  owasp_category TEXT,
  affected_target TEXT NOT NULL,
  file_path TEXT,
  line_number INTEGER,
  evidence_json TEXT NOT NULL DEFAULT '{}',
  reproduction_steps_json TEXT NOT NULL DEFAULT '[]',
  verification_notes TEXT NOT NULL DEFAULT '',
  patch_diff TEXT,
  fix_status TEXT NOT NULL DEFAULT 'suggested',
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_findings_audit ON findings(audit_id, severity);

CREATE TABLE IF NOT EXISTS finding_localizations (
  id TEXT PRIMARY KEY,
  finding_id TEXT NOT NULL REFERENCES findings(id) ON DELETE CASCADE,
  locale TEXT NOT NULL,
  title TEXT NOT NULL,
  explanation TEXT NOT NULL,
  business_impact TEXT NOT NULL,
  recommendation TEXT NOT NULL,
  UNIQUE (finding_id, locale)
);

CREATE TABLE IF NOT EXISTS audit_artifacts (
  id TEXT PRIMARY KEY,
  audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  locale TEXT,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  byte_size INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS share_links (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
  format TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'en',
  token_hash TEXT NOT NULL UNIQUE,
  created_by TEXT NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL,
  download_count INTEGER NOT NULL DEFAULT 0,
  max_downloads INTEGER NOT NULL DEFAULT 25,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_schedules (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  trigger_type TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'complete_intelligent',
  selected_modules_json TEXT NOT NULL DEFAULT '[]',
  webhook_secret_hash TEXT,
  notify_min_severity TEXT NOT NULL DEFAULT 'high',
  is_active INTEGER NOT NULL DEFAULT 1,
  last_run_at TEXT,
  next_run_at TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  UNIQUE (project_id, trigger_type, mode)
);

CREATE TABLE IF NOT EXISTS usage_ledger (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  audit_id TEXT REFERENCES audits(id) ON DELETE SET NULL,
  ai_model TEXT,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  ai_cost_usd REAL NOT NULL DEFAULT 0,
  worker_ms INTEGER NOT NULL DEFAULT 0,
  browser_ms INTEGER NOT NULL DEFAULT 0,
  storage_bytes INTEGER NOT NULL DEFAULT 0,
  report_cost_usd REAL NOT NULL DEFAULT 0,
  total_cost_usd REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  audit_id TEXT REFERENCES audits(id) ON DELETE CASCADE,
  channel TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'en',
  recipient_email TEXT,
  subject TEXT NOT NULL,
  body_text TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info',
  delivery_status TEXT NOT NULL DEFAULT 'delivered',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS security_audit_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  actor_user_id TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  ip_address TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

let activeDb: DbAdapter | null = null;
let activeDbUrl: string | null = null;

export async function getDb(): Promise<DbAdapter> {
  const cfg = getConfig();
  if (activeDb && activeDbUrl === cfg.dbUrl) {
    return activeDb;
  }
  if (activeDb) {
    await activeDb.close().catch(() => {});
    activeDb = null;
  }
  if (cfg.dbUrl.startsWith('postgres://') || cfg.dbUrl.startsWith('postgresql://')) {
    const pgAdapter = new PostgresDbAdapter(cfg.dbUrl);
    await pgAdapter.initSchema();
    activeDb = pgAdapter;
    activeDbUrl = cfg.dbUrl;
    return activeDb;
  }

  const rawPath = cfg.dbUrl.startsWith('sqlite://')
    ? cfg.dbUrl.slice('sqlite://'.length)
    : cfg.dbUrl;
  const resolved = path.resolve(rawPath);
  const sqliteAdapter = new SqliteWalAdapter(resolved);
  sqliteAdapter.initSchema(SQLITE_DDL);
  activeDb = sqliteAdapter;
  activeDbUrl = cfg.dbUrl;
  return activeDb;
}

export async function closeDb(): Promise<void> {
  if (activeDb) {
    await activeDb.close();
    activeDb = null;
    activeDbUrl = null;
  }
}

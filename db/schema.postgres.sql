-- ==============================================================================
-- AI UNIVERSAL AUDITOR — CANONICAL POSTGRESQL 16 SCHEMA
-- Multi-tenant, RBAC, TOTP MFA, Encrypted Smart Access Vault, Durable Job Queue,
-- Canonical Findings + Localized Explanations, Beta Testing, Schedules & Ledger
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Organizations / Tenants & SaaS Entitlements
CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  plan_tier TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'starter', 'pro', 'business', 'enterprise')),
  spending_limit_usd NUMERIC(10, 4) NOT NULL DEFAULT 5.0000,
  data_retention_days INTEGER NOT NULL DEFAULT 90,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Users & TOTP MFA
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  preferred_locale TEXT NOT NULL DEFAULT 'en' CHECK (preferred_locale IN ('en', 'fr', 'de')),
  theme_preference TEXT NOT NULL DEFAULT 'dark' CHECK (theme_preference IN ('light', 'dark')),
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  mfa_secret_encrypted TEXT,
  is_platform_admin BOOLEAN NOT NULL DEFAULT FALSE,
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tenant Memberships (RBAC: owner, admin, auditor, developer, viewer)
CREATE TABLE IF NOT EXISTS memberships (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'auditor', 'developer', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, user_id)
);

-- 4. Authenticated Sessions
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  mfa_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ip_address TEXT,
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Connected Projects
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  connection_type TEXT NOT NULL CHECK (connection_type IN ('url', 'github', 'zip', 'openapi', 'mobile', 'cli', 'infrastructure')),
  target_url TEXT,
  repo_url TEXT,
  repo_branch TEXT DEFAULT 'main',
  openapi_spec_json TEXT,
  archive_storage_path TEXT,
  environment_type TEXT NOT NULL DEFAULT 'production' CHECK (environment_type IN ('sandbox', 'staging', 'production', 'local')),
  detected_stack_json TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_projects_tenant ON projects(tenant_id);

-- 6. Smart Test Access — AES-256-GCM Encrypted Credential Vault (Separated from Reports)
CREATE TABLE IF NOT EXISTS access_credentials (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  access_method TEXT NOT NULL CHECK (access_method IN (
    'public_url', 'test_account', 'multi_role_accounts', 'sandbox_env',
    'staging_env', 'authorized_production', 'api_token', 'git_token', 'private_agent'
  )),
  role_name TEXT NOT NULL DEFAULT 'standard',
  encrypted_payload TEXT NOT NULL,
  iv_hex TEXT NOT NULL,
  auth_tag_hex TEXT NOT NULL,
  key_version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'rotated')),
  authorized_by TEXT NOT NULL REFERENCES users(id),
  scope_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  last_rotated_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_access_project ON access_credentials(tenant_id, project_id);

-- 7. Audits & Durable Worker Queue State
CREATE TABLE IF NOT EXISTS audits (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  triggered_by TEXT REFERENCES users(id),
  mode TEXT NOT NULL CHECK (mode IN ('complete_intelligent', 'specialized', 'beta_feature', 'scheduled', 'cli')),
  selected_modules_json TEXT NOT NULL DEFAULT '[]',
  environment_type TEXT NOT NULL DEFAULT 'production',
  safe_non_destructive BOOLEAN NOT NULL DEFAULT TRUE,
  scope_approved BOOLEAN NOT NULL DEFAULT FALSE,
  scope_approved_by TEXT REFERENCES users(id),
  scope_approved_at TIMESTAMPTZ,
  scope_plan_json TEXT NOT NULL DEFAULT '{}',
  access_credential_ids_json TEXT NOT NULL DEFAULT '[]',
  beta_config_json TEXT,
  baseline_audit_id TEXT REFERENCES audits(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN (
    'awaiting_access', 'queued', 'preparing', 'running', 'verifying',
    'generating_report', 'completed', 'partially_completed', 'failed', 'cancelled'
  )),
  progress_percent INTEGER NOT NULL DEFAULT 0,
  current_stage TEXT NOT NULL DEFAULT 'queued',
  worker_id TEXT,
  worker_heartbeat_at TIMESTAMPTZ,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 2,
  cancel_requested BOOLEAN NOT NULL DEFAULT FALSE,
  coverage_summary_json TEXT NOT NULL DEFAULT '{}',
  untested_areas_json TEXT NOT NULL DEFAULT '[]',
  executive_summary_json TEXT NOT NULL DEFAULT '{}',
  beta_readiness_json TEXT,
  regression_summary_json TEXT,
  score_overall INTEGER,
  error_message TEXT,
  queued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audits_tenant_project ON audits(tenant_id, project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audits_queue ON audits(status, queued_at ASC);

-- 8. Individual Multi-Agent Execution Traces
CREATE TABLE IF NOT EXISTS audit_agent_runs (
  id TEXT PRIMARY KEY,
  audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  agent_key TEXT NOT NULL,
  agent_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'skipped', 'failed', 'timed_out')),
  permissions_json TEXT NOT NULL DEFAULT '[]',
  metrics_json TEXT NOT NULL DEFAULT '{}',
  summary_text TEXT NOT NULL DEFAULT '',
  error_text TEXT,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_agent_runs_audit ON audit_agent_runs(audit_id);

-- 9. Canonical Audit Findings (Technical Evidence Unchanged & Language-Neutral)
CREATE TABLE IF NOT EXISTS findings (
  id TEXT PRIMARY KEY,
  audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  canonical_code TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  module TEXT NOT NULL,
  agent_key TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low', 'info')),
  verification_status TEXT NOT NULL CHECK (verification_status IN ('confirmed', 'suspected')),
  confidence_score NUMERIC(4, 2) NOT NULL DEFAULT 0.85,
  cwe_id TEXT,
  owasp_category TEXT,
  affected_target TEXT NOT NULL,
  file_path TEXT,
  line_number INTEGER,
  evidence_json TEXT NOT NULL DEFAULT '{}',
  reproduction_steps_json TEXT NOT NULL DEFAULT '[]',
  verification_notes TEXT NOT NULL DEFAULT '',
  patch_diff TEXT,
  fix_status TEXT NOT NULL DEFAULT 'suggested' CHECK (fix_status IN ('none', 'suggested', 'verified')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved', 'false_positive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_findings_audit ON findings(audit_id, severity);
CREATE INDEX IF NOT EXISTS idx_findings_project_fp ON findings(project_id, fingerprint);

-- 10. Separated Localized Explanations (EN / FR / DE)
CREATE TABLE IF NOT EXISTS finding_localizations (
  id TEXT PRIMARY KEY,
  finding_id TEXT NOT NULL REFERENCES findings(id) ON DELETE CASCADE,
  locale TEXT NOT NULL CHECK (locale IN ('en', 'fr', 'de')),
  title TEXT NOT NULL,
  explanation TEXT NOT NULL,
  business_impact TEXT NOT NULL,
  recommendation TEXT NOT NULL,
  UNIQUE (finding_id, locale)
);
CREATE INDEX IF NOT EXISTS idx_finding_loc ON finding_localizations(finding_id, locale);

-- 11. Audit Artifacts & Screenshots (Private Storage Metadata)
CREATE TABLE IF NOT EXISTS audit_artifacts (
  id TEXT PRIMARY KEY,
  audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('screenshot', 'trace', 'report_pdf', 'report_json', 'report_sarif', 'evidence_zip', 'patch')),
  locale TEXT,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  byte_size INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Expiring Signed Report Download Links
CREATE TABLE IF NOT EXISTS share_links (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  audit_id TEXT NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
  format TEXT NOT NULL CHECK (format IN ('pdf', 'json', 'sarif', 'zip', 'patch')),
  locale TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'fr', 'de')),
  token_hash TEXT NOT NULL UNIQUE,
  created_by TEXT NOT NULL REFERENCES users(id),
  expires_at TIMESTAMPTZ NOT NULL,
  download_count INTEGER NOT NULL DEFAULT 0,
  max_downloads INTEGER NOT NULL DEFAULT 25,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Automated Audit Schedules
CREATE TABLE IF NOT EXISTS audit_schedules (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('daily', 'weekly', 'monthly', 'post_deploy', 'git_push', 'pre_release')),
  mode TEXT NOT NULL DEFAULT 'complete_intelligent',
  selected_modules_json TEXT NOT NULL DEFAULT '[]',
  webhook_secret_hash TEXT,
  notify_min_severity TEXT NOT NULL DEFAULT 'high',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, trigger_type, mode)
);

-- 14. Cost & Resource Consumption Ledger
CREATE TABLE IF NOT EXISTS usage_ledger (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  audit_id TEXT REFERENCES audits(id) ON DELETE SET NULL,
  ai_model TEXT,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  ai_cost_usd NUMERIC(10, 6) NOT NULL DEFAULT 0,
  worker_ms INTEGER NOT NULL DEFAULT 0,
  browser_ms INTEGER NOT NULL DEFAULT 0,
  storage_bytes INTEGER NOT NULL DEFAULT 0,
  report_cost_usd NUMERIC(10, 6) NOT NULL DEFAULT 0,
  total_cost_usd NUMERIC(10, 6) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_usage_tenant ON usage_ledger(tenant_id, created_at DESC);

-- 15. In-App Notifications & Verifiable Email Outbox
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  audit_id TEXT REFERENCES audits(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('in_app', 'email')),
  locale TEXT NOT NULL DEFAULT 'en',
  recipient_email TEXT,
  subject TEXT NOT NULL,
  body_text TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info',
  delivery_status TEXT NOT NULL DEFAULT 'delivered' CHECK (delivery_status IN ('queued', 'sent_smtp', 'stored_outbox', 'delivered', 'failed')),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Security & Compliance Audit Log
CREATE TABLE IF NOT EXISTS security_audit_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  actor_user_id TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  ip_address TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sec_logs_tenant ON security_audit_logs(tenant_id, created_at DESC);

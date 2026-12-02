# System Architecture — AI Universal Auditor

## 1. High-Level Topology

```mermaid
flowchart TD
  User["Desktop & 390px Mobile Browsers (EN / FR / DE)"] --> Web["Next.js 15 App Router (@aua/web :4300)"]
  CLI["Local Developer CLI (aua-cli)"] --> Engine["Static Security & Code Agents"]
  Web -->|"REST + Bearer Auth + SSE Live Stream"| API["Express Control-Plane API (@aua/api :4400)"]
  Webhook["CI/CD Post-Deploy & Git Webhooks"] --> API
  API --> DB[("PostgreSQL 16 (Cloud) / SQLite WAL (Local)")]
  API --> Vault["AES-256-GCM Credential Vault"]
  Worker["Autonomous Cloud Worker Pool (worker-entry.ts)"] -->|"FOR UPDATE SKIP LOCKED + Heartbeats"| DB
  Worker --> Guard["DNS-Pinning SSRF & Zip-Slip Guards"]
  Guard --> Chromium["Isolated Headless Playwright Chromium + Axe-Core"]
  Guard --> OSV["Live OSV.dev CVE Advisory API"]
  Worker --> Storage[("Artifact & Report Storage (PNG / PDF / SARIF / ZIP / PATCH)")]
  Worker -.->|"Optional Cost-Capped Enrichment"| LLM["Gemini 2.5 Flash / Pro Provider"]
```

## 2. 13-Agent Autonomous Audit Pipeline

Every claimed job in `apps/api/src/agents/orchestrator.ts` executes a deterministic, permission-scoped sequence of 13 agents, recording per-agent duration, permissions used, metrics, and status in `audit_agent_runs`:

1. **Project Discovery Agent** (`project_discovery`): Safely fetches entry URL via `safeFetch`, fingerprints framework/server headers, extracts internal links, inspects uploaded ZIPs in memory, or snapshots GitHub repository trees, and checks `robots.txt` / `.well-known/security.txt`.
2. **Security Agent** (`security`): Evaluates `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options` / `frame-ancestors`, `X-Content-Type-Options`, wildcard `CORS`, insecure `Set-Cookie` flags, exposed secret patterns (`AKIA...`, private keys, live API keys), and queries **OSV.dev** in batch for real dependency CVEs.
3. **Code Analysis Agent** (`code_analysis`): Scans connected GitHub/ZIP source files for dangerous execution sinks (`eval`, `new Function`, unsanitized `innerHTML`/`dangerouslySetInnerHTML`) and SQL string concatenation. Transparently marks itself `skipped` on URL-only targets.
4. **Functional Testing Agent** (`functional_testing`): Drives headless Chromium (`1440×900`) to capture uncaught `pageerror` exceptions, console errors, HTTP 4xx/5xx responses, dead internal links, and executes Beta Feature scenarios.
5. **Performance Agent** (`performance`): Collects real Browser `PerformanceNavigationTiming` and `PerformanceResourceTiming` metrics (`TTFB`, `FCP`, `DOMContentLoaded`, `Load`, resource count, transfer weight).
6. **Mobile Compatibility Agent** (`mobile_compatibility`): Renders the target in an emulated `390×844` touch smartphone context, captures mobile PNG evidence, measures horizontal document overflow (`scrollWidth > 390`), checks `<meta name="viewport">`, and flags undersized tap targets.
7. **UX, Accessibility & Technical SEO Agent** (`ux_accessibility`): Executes `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) and audits `<title>`, `<meta name="description">`, `<html lang>`, `<link rel="canonical">`, and `<h1>` structure.
8. **API & Data Agent** (`api_data`): Parses JSON/YAML OpenAPI 3.x specs or discovered `/api/*` endpoints and performs safe `GET` contract checks for HTTP 5xx failures and stack-trace/SQL error leakage.
9. **Infrastructure Agent** (`infrastructure`): Checks server version banner exposure, `Cache-Control` hygiene, non-root `USER` directives, and `:latest` image tags in `Dockerfile`s.
10. **Regression & Comparison Agent** (`regression_comparison`): Diffs finding fingerprints against the prior completed baseline audit (`new`, `resolved`, `persistent`, and load-time delta).
11. **Verification Agent** (`verification`): Independently validates candidate evidence completeness, deduplicates by SHA-256 fingerprint, enforces `confirmed` vs. `suspected` classification, and calibrates confidence scores.
12. **Remediation & Patch Agent** (`remediation_patch`): Generates non-destructive unified `.patch` diffs (never auto-applied to customer systems) alongside optional cost-capped AI explanations when configured.
13. **Report & Localization Agent** (`report_localization`): Persists canonical findings + pre-localized `en`, `fr`, `de` records in `finding_localizations`, computes category-weighted scores, builds Beta Release-Readiness advisories, records usage in `usage_ledger`, and dispatches localized notifications.

## 3. Multilingual Canonical Data Model

Canonical technical evidence (`canonical_code`, `fingerprint`, `evidence_json`, `reproduction_steps_json`, `patch_diff`, `screenshot` artifacts) is stored once in `findings` and `audit_artifacts`. Human-readable titles, explanations, business impacts, and recommendations are stored per locale (`en`, `fr`, `de`) in `finding_localizations` backed by `@aua/shared` templates. Exporting a completed audit in French, German, or English reads canonical evidence + the requested locale without re-executing any agent.

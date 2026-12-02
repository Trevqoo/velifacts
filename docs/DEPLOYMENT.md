# Cloud Deployment & Operations Guide — AI Universal Auditor

## 1. Production Container Architecture

The platform ships with multi-service container definitions ready for AWS ECS/Fargate, Google Cloud Run / GKE, Fly.io, Railway, Render, or any Docker Compose / Kubernetes cluster:

| Service | Container File | Port | Responsibility |
|---|---|---|---|
| `postgres` | `postgres:16-alpine` | `5432` | Relational multi-tenant state & durable `FOR UPDATE SKIP LOCKED` job queue (`db/schema.postgres.sql`). |
| `api` | `Dockerfile.api` | `4400` | Stateless Express REST + SSE control plane (`EMBEDDED_WORKER=false`). Horizontally scalable behind an HTTPS load balancer. |
| `worker` | `Dockerfile.api` (`worker-entry.js`) | — | Autonomous background worker pool with Playwright Chromium, heartbeat tracking, stale-job crash recovery, and schedule runner. |
| `web` | `Dockerfile.web` | `4300` | Production Next.js 15 frontend (`@aua/web`). |

## 2. Launching with Docker Compose

1. Generate strong production cryptographic secrets:
   ```bash
   export POSTGRES_PASSWORD="$(openssl rand -hex 24)"
   export SESSION_SECRET="$(openssl rand -hex 32)"
   export VAULT_MASTER_KEY="$(openssl rand -hex 32)"   # 64 hex chars = 256-bit AES key
   ```
2. Build and start the stack:
   ```bash
   docker compose up -d --build
   ```
3. Verify health:
   ```bash
   curl -fsS http://localhost:4400/api/v1/health
   ```

## 3. Environment Variables Reference

| Variable | Required in Prod | Default | Purpose |
|---|---|---|---|
| `NODE_ENV` | Yes | `development` | Set to `production` in cloud deployments (forces `ALLOW_LOCALHOST_TARGETS=false`). |
| `DATABASE_URL` | Yes | `sqlite://./storage/aua.db` | `postgresql://...` in cloud; `sqlite://...` WAL fallback for zero-daemon local setups. |
| `SESSION_SECRET` | Yes | *(dev fallback)* | 32+ byte secret for HMAC signed share links. |
| `VAULT_MASTER_KEY` | Yes | *(dev fallback)* | 64-character hex key (32 bytes) for AES-256-GCM credential vault encryption. |
| `EMBEDDED_WORKER` | Recommended `false` | `true` | Set `false` on `api` replicas when running dedicated `worker` containers. |
| `WORKER_CONCURRENCY` | No | `2` | Maximum concurrent Playwright/audit jobs per worker container. |
| `STORAGE_DIR` | No | `./storage` | Shared persistent volume path (or mounted object-storage volume) for screenshots & uploads. |
| `GEMINI_API_KEY` | Optional | `""` | Enables cost-capped Gemini Flash/Pro correlation & remediation enrichment. |
| `AI_MAX_COST_PER_AUDIT_USD` | Optional | `0.50` | Hard per-audit AI token spend ceiling enforced before any LLM call. |
| `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` | Optional | `""` | Enables live SMTP email delivery (falls back to persisted DB email outbox when unset). |

## 4. Worker Crash Recovery & Horizontal Scaling

- Each active worker updates `worker_heartbeat_at` as stages progress.
- On boot and every 15 seconds, `recoverStaleAudits(workerJobTimeoutMs)` identifies jobs stuck in `preparing`, `running`, `verifying`, or `generating_report` with expired heartbeats:
  - Re-queues jobs automatically while `attempt_count < max_attempts`.
  - Marks jobs `failed` with a transparent diagnostic message if `max_attempts` is exhausted.
- On `SIGINT` / `SIGTERM`, `stopAutonomousWorkerLoop()` stops claiming new jobs and drains active slots gracefully before closing DB connections.

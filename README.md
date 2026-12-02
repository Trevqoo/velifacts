<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/velifacts-hero-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/assets/velifacts-hero-light.png" />
  <img alt="VeliFacts — Autonomous Software Quality & Security Auditor" src="./docs/assets/velifacts-hero-dark.png" width="100%" />
</picture>

<br />

# VeliFacts

**Autonomous, Zero-Hallucination Software Quality, Security & Release-Readiness Platform**

*One multilingual, cloud-autonomous SaaS engine to test, audit, secure, understand, and improve live websites, web apps, APIs, OpenAPI specs, and source-code archives — backed by verifiable W3C/RFC/AST evidence and production-ready `.patch` diffs.*

<p>
  <a href="https://velifacts.netlify.app"><img src="https://img.shields.io/badge/Live_App-velifacts.netlify.app-0F172A?style=for-the-badge&logo=netlify&logoColor=00C7B7" alt="Live Production App" /></a>
  <a href="https://github.com/Trevqoo/velifacts/actions/workflows/ci.yml"><img src="https://github.com/Trevqoo/velifacts/actions/workflows/ci.yml/badge.svg" alt="CI Status" /></a>
  <a href="https://trevqoo.com/en/projects/velifacts/"><img src="https://img.shields.io/badge/Case_Study-TREVQOO_Studio-2563EB?style=for-the-badge" alt="TREVQOO Case Study" /></a>
  <img src="https://img.shields.io/badge/Benchmark_F1-97.14%25-16A34A?style=for-the-badge" alt="Benchmark F1 97.14%" />
  <img src="https://img.shields.io/badge/Languages-EN%20|%20FR%20|%20DE-7C3AED?style=for-the-badge" alt="EN FR DE" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-0EA5E9?style=for-the-badge" alt="MIT License" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js_15-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/React_19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Node.js_22-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 22" />
  <img src="https://img.shields.io/badge/PostgreSQL_16-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/Playwright-2EAD33?style=flat-square&logo=playwright&logoColor=white" alt="Playwright" />
  <img src="https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker" />
  <img src="https://img.shields.io/badge/SARIF_2.1.0-0EA5E9?style=flat-square" alt="SARIF 2.1.0" />
</p>

</div>

---

## Live Platform Preview

<p align="center">
  <a href="https://velifacts.netlify.app">
    <img src="./docs/assets/velifacts-ui-preview.png" alt="VeliFacts Live Web Interface" width="100%" />
  </a>
</p>

> **Try it live:** [velifacts.netlify.app](https://velifacts.netlify.app) · **Product Overview:** [trevqoo.com/en/projects/velifacts](https://trevqoo.com/en/projects/velifacts/) · Built by **Jean Steve Pare** & **TREVQOO Studio** (Berlin).

---

## Why VeliFacts?

Most automated scanners either flood teams with noisy false alarms or rely on unverified LLM guesses. **VeliFacts** separates **deterministic verification** from **human-readable reporting**:

- **Zero Fake Data & Verifiable Evidence:** Every audit executes real checks — isolated headless Playwright Chromium sessions, `@axe-core/playwright` WCAG 2.1 A/AA audits, live OSV.dev CVE lookups, HTTP header/cookie/CORS inspection, safe OpenAPI probing, and static AST/secret scanning.
- **Explicit Confidence Separation:** Every finding distinguishes **`CONFIRMED`** (backed by HTTP traces, DOM selectors, screenshots, or CVE IDs) from **`SUSPECTED`** (static pattern needing runtime reachability review) and transparently reports any untested or inaccessible scope boundaries.
- **True Multilingual Evidence Pipeline (`EN` / `FR` / `DE`):** Canonical technical evidence is persisted independently from localized narratives. Export **PDF**, **JSON**, **SARIF 2.1.0**, **ZIP evidence bundles**, or unified **`.patch` diffs** in English, French, or German on demand — without re-running the audit.
- **Cloud-Autonomous Cross-Device Execution:** Durable database-backed worker queues (`PostgreSQL 16` with `FOR UPDATE SKIP LOCKED` in production, `SQLite WAL` locally) let teams start an audit on desktop, close the tab, and stream live SSE progress or download reports from a smartphone.

---

## Architecture Overview

```mermaid
flowchart LR
    T["Targets\nLive URL · OpenAPI\nSource ZIP · Git Repo"] --> WEB["Next.js 15 Web UI\n26 Pages · EN/FR/DE\nDark/Light · Live SSE"]
    T --> API["Express + TS API\nScrypt + TOTP MFA · RBAC\nSSRF & Zip-Slip Guards\nAES-256-GCM Vault"]
    WEB <--> API
    API --> Q["Durable Job Queue\nPostgreSQL 16 (SKIP LOCKED)\nor SQLite WAL"]
    Q --> ENG["13-Agent Autonomous Engine\nPlaywright Chromium · axe-core\nOSV.dev CVEs · HTTP/AST Probes"]
    ENG --> EXP["Multilingual Exports\nPDF · SARIF 2.1.0 · JSON\nZIP Evidence · Unified .patch"]
```

---

## Audit Modes & 9 Specialized Modules

| Execution Mode | Description |
| :--- | :--- |
| **1. Complete Intelligent Audit** | Orchestrates all **9 audit modules** and **13 specialized agents** automatically based on connected targets. |
| **2. Specialized Audit Modules** | Targeted runs across **Security & Protection**, **Functionality & Bugs**, **Performance & Speed**, **Mobile & Compatibility**, **Design & UX**, **Code & Architecture**, **API & Data**, **Accessibility & SEO**, and **Reliability & Infrastructure**. |
| **3. Beta Feature Testing** | Pre-release validation (`Quick Smoke`, `Beta Quick`, `Beta Deep`) producing an advisory **Release-Readiness Report** (`Ready for Beta`, `Ready with Warnings`, `Needs Fixes`, `Not Ready`) requiring explicit human release sign-off. |

---

## Measured Ground-Truth Benchmark

All metrics below come from **actual automated execution** (`npm run test:benchmark`) against a controlled vulnerable multi-layer target (**17 ground-truth defect classes**) and a hardened clean control target — see full details in [`docs/EVALUATION.md`](./docs/EVALUATION.md).

| Metric | Measured Result |
| :--- | :--- |
| **Ground-Truth Defect Classes** | `17` *(HTTP headers, CORS, cookies, secrets, OSV CVEs, SQLi, XSS/`eval`, WCAG, mobile overflow, broken API, Dockerfile)* |
| **True Positives / False Negatives** | **`17 / 17` TP** · **`0` FN** |
| **Recall** | **`100.00%`** |
| **Precision** | **`94.44%`** *(1 transparent low-severity `MOB_SMALL_TAP_TARGET` FP preserved unmassaged)* |
| **F1 Score** | **`97.14%`** |
| **Vulnerable vs. Hardened Score** | `0 / 100` vs. `97 / 100` |
| **Average 13-Agent Audit Runtime** | **`~3.0 s`** (`3,003 ms`) |
| **Compute Cost per Audit** | **`$0.00043 USD`** (`$0.00` AI token spend in deterministic mode) |

---

## Security-by-Design Highlights

- **SSRF & Metadata Guard:** Blocks private IPv4/IPv6 ranges, loopback, link-local, and cloud metadata endpoints (`169.254.169.254`).
- **AES-256-GCM Credential Vault:** Encrypts authenticated test credentials separately from audit reports with tamper rejection, instant rotation, and revocation.
- **Zip-Slip & Archive Protection:** Enforces strict archive path canonicalization and size ceilings on uploaded source bundles.
- **Enterprise Auth & Tenant Isolation:** Scrypt password hashing, RFC 6238 TOTP MFA, role-based access control (`403` viewer enforcement), and strict cross-tenant isolation (`404`).

---

## Monorepo Structure

```text
velifacts/
├── apps/
│   ├── api/                  # Express + TypeScript API, Auth/MFA/RBAC, SSRF/ZIP Guards, 13-Agent Engine, Worker & CLI
│   └── web/                  # Next.js 15 + React 19 + Tailwind CSS Mobile-First SaaS Frontend (26 pages, EN/FR/DE)
├── packages/
│   └── shared/               # Shared Zod schemas, TypeScript contracts, plan entitlements & EN/FR/DE dictionaries
├── db/
│   └── schema.postgres.sql   # Production PostgreSQL 16 relational DDL (16 multi-tenant tables)
├── tests/
│   ├── unit/                 # SSRF, AES-256-GCM vault, Zip-Slip, Scrypt/TOTP MFA, RBAC & i18n tests
│   ├── integration/          # Multi-tenant isolation, worker crash recovery, real Playwright audit & exports
│   ├── benchmark/            # Controlled ground-truth precision/recall/latency/cost harness
│   └── e2e/                  # Playwright Desktop (1440x900) & Mobile (390x844) end-to-end suite
├── docs/                     # Architecture, Security, Deployment, Evaluation & Roadmap + Visual Assets
├── Dockerfile.api            # Production container for API & Autonomous Worker (Node 22 + Playwright Chromium)
├── Dockerfile.web            # Production container for Next.js Web UI
└── docker-compose.yml        # Full cloud stack: PostgreSQL 16 + API + Autonomous Worker + Web
```

---

## Quick Start

### Prerequisites
- **Node.js** `>= 22.5.0`
- **Playwright Chromium** (`npx playwright install chromium` if not already cached)

### Local Development
```bash
cp .env.example .env
npm install
npm run build
```

Run the API + embedded autonomous worker and web platform:
```bash
# Terminal 1 — API & Embedded Worker (http://localhost:4400)
npm run dev:api

# Terminal 2 — Next.js Web Platform (http://localhost:4300)
npm run dev:web
```
*(To run the worker as an independent process, set `EMBEDDED_WORKER=false` and run `npm run dev:worker`.)*

### Docker Compose (Full Stack)
```bash
docker compose up --build
```

### Local Source CLI (`aua-cli`)
```bash
npm run cli -- scan ./packages/shared
```

---

## Automated Verification Gates

```bash
npm run typecheck          # Strict TypeScript check across @aua/shared, @aua/api, @aua/web
npm run lint               # ESLint v9 flat-config static check across monorepo
npm run test:unit          # Security, cryptography, SSRF, ZIP guard, TOTP & i18n unit tests (13/13)
npm run test:integration   # Full API, RBAC, tenant isolation, Playwright audit & exports (6/6)
npm run test:benchmark     # Controlled 17-defect ground-truth precision/recall/cost benchmark
npm run test:e2e           # Desktop (1440x900) + Mobile (390x844) end-to-end Playwright suite
```

---

## Documentation Index

- [Architecture & 13-Agent Engine](./docs/ARCHITECTURE.md)
- [Security, SSRF, Vault & Tenant Isolation](./docs/SECURITY.md)
- [Cloud Deployment & Scaling Guide](./docs/DEPLOYMENT.md)
- [Benchmark & Evaluation Report](./docs/EVALUATION.md)
- [Phased Product Roadmap & Honest Boundaries](./docs/ROADMAP.md)

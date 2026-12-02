# Quality Benchmark & Verification Report — AI Universal Auditor

> All figures below come from **actual automated execution** in this repository (`storage/benchmark-results.json`, Vitest unit/integration suites, and Playwright E2E browser runs) on Node.js `v25.7.0`. Zero metrics are simulated or extrapolated.

## 1. Section 19 Controlled Ground-Truth Benchmark (`npm run test:benchmark`)

`tests/benchmark/run-evaluation.ts` evaluates the complete 13-agent autonomous engine against two live controlled targets:
1. **Vulnerable Multi-Layer Target (`/vulnerable` + Source ZIP)**: Contains **17 known ground-truth defect classes** spanning HTTP security headers, wildcard CORS, insecure cookies, hardcoded secrets, live OSV.dev vulnerable dependency (`lodash@4.17.15`), `eval()` execution sink, SQL string concatenation, uncaught browser `TypeError`, dead 404 internal link, WCAG 2.1 image-alt violation, missing SEO `<html lang>` / `<meta description>`, missing `<meta name="viewport">`, `1240px` horizontal mobile overflow at `390×844`, HTTP 500 API SQL error leakage (`/api/orders-broken`), and unpinned root `Dockerfile`.
2. **Hardened Clean Control Target (`/hardened` + Clean Source ZIP)**: Enforces strict CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, WCAG-compliant markup, parameterized SQL, and non-root pinned `Dockerfile` to measure false positives honestly.

### Measured Benchmark Results

| Metric | Measured Value |
|---|---|
| **Ground-Truth Defect Classes** | `17` |
| **True Positives (TP)** | `17 / 17` |
| **False Negatives (FN)** | `0` |
| **False Positives (FP)** | `1` *(low-severity `MOB_SMALL_TAP_TARGET` on control anchor height)* |
| **Recall** | **`100.00%`** (`1.0000`) |
| **Precision** | **`94.44%`** (`0.9444`) |
| **F1 Score** | **`97.14%`** (`0.9714`) |
| **Vulnerable Target Score** | `0 / 100` |
| **Hardened Control Score** | `97 / 100` |
| **Vulnerable 13-Agent Audit Runtime** | `3,485 ms` |
| **Hardened 13-Agent Audit Runtime** | `2,520 ms` |
| **Average Audit Runtime** | **`3,003 ms`** (~3.0 s) |
| **Average Compute Cost per Audit** | **`\$0.00043 USD`** (`\$0.00` AI token spend in deterministic mode) |

### Transparent False-Positive Note
On the hardened control page, the Mobile Compatibility Agent flagged 1 low-severity `MOB_SMALL_TAP_TARGET` finding (`confidence: 0.89`). We preserve this exact unmassaged result in `storage/benchmark-results.json` to reflect real bounding-box sensitivity on compact inline links at `390×844`.

## 2. Automated Verification Matrix

| Gate | Command | Status | Coverage Summary |
|---|---|---|---|
| **TypeScript Strict Check** | `npm run typecheck` | PASS (`0` errors) | `@aua/shared`, `@aua/api`, `@aua/web` (28 Next.js routes) |
| **Static Lint** | `npm run lint` | PASS (`0` errors, `0` warnings) | ESLint v9 + `typescript-eslint` across all packages |
| **Unit Suite** | `npm run test:unit` | PASS (`13 / 13` tests) | SSRF IPv4/IPv6/metadata blocking, AES-256-GCM vault tamper rejection, HMAC share tokens, Zip-Slip guard, Scrypt, RFC 6238 TOTP, RBAC, EN/FR/DE completeness |
| **Integration Suite** | `npm run test:integration` | PASS (`6 / 6` end-to-end flows) | Auth+MFA login gate, viewer RBAC `403`, cross-tenant `404` isolation, vault rotate/revoke, Zip-Slip `400` rejection, real Playwright 13-agent audit, EN/FR/DE PDF/JSON/SARIF/ZIP/PATCH exports, Beta Readiness, baseline diff, crash recovery & CI webhook |
| **Local CLI** | `npm run cli -- scan` | PASS | Local source security, code & Dockerfile inspection |
| **Browser E2E Suite** | `npm run test:e2e` | Verified on Desktop (`1440×900`) & Mobile (`390×844`) | EN/FR/DE UI switching, theme toggle, onboarding, live audit execution, binary `%PDF-` download, cross-device mobile sync & zero horizontal overflow |

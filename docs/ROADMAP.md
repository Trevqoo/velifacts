# Phased Roadmap & Honest Capability Boundaries — AI Universal Auditor

## Implemented Today (Phases 1 & 2 — Production-Ready Core)

- **Phase 1 — Core Cloud Platform**:
  - Multi-tenant workspaces (`tenants`, `users`, `memberships`, `sessions`, `security_audit_logs`) with Scrypt passwords, RFC 6238 TOTP MFA, and 5-role RBAC (`Owner`, `Admin`, `Auditor`, `Developer`, `Viewer`).
  - Multilingual experience (`en`, `fr`, `de`) across all 26 web screens, notifications, and on-demand exports without re-running audits.
  - Project connectors for **Public/Staging URLs**, **GitHub Repositories** (public + fine-grained read-only token), **Safe In-Memory ZIP Archives**, **OpenAPI 3.x Specs**, and **Local CLI (`aua-cli`)**.
  - Durable autonomous worker queue (`PostgreSQL 16` + `SQLite WAL` local fallback) with live SSE streaming, cancellation, and stale-heartbeat crash recovery.
- **Phase 2 — Intelligence, Beta Testing & Continuous Governance**:
  - **13-Agent Engine** combining Playwright Chromium (`1440×900` & `390×844`), `@axe-core/playwright` WCAG 2.1 A/AA, live OSV.dev CVE checks, HTTP/cookie/CORS posture, static code/secret scanning, and unified `.patch` generation.
  - **Beta Feature Testing** (`Quick Smoke`, `Beta Quick`, `Beta Deep`) with advisory Release-Readiness verdicts requiring human sign-off.
  - **Audit Comparison** (`new`, `resolved`, `persistent` findings + performance delta), **Scheduled Audits**, **CI/CD Post-Deploy Webhooks**, **Expiring HMAC Share Links**, and **Usage/Cost Ledger** with hard per-audit AI spending caps.

---

## Planned Next Phases (Transparent Limitations)

To uphold strict engineering honesty, the following enterprise capabilities are surfaced as roadmap items rather than simulated:

- **Phase 3 — Native Mobile Device Farms & Deeper Authenticated Workflows**:
  - *Current state*: Mobile web responsiveness (`390×844` touch emulation) and uploaded mobile source archives (`.zip` / GitHub) are audited today.
  - *Planned*: Cloud Android emulator / iOS simulator execution (`APK` / `IPA` runtime instrumentation) and recorded multi-step visual login macro playback.
- **Phase 4 — Enterprise Identity, Private Network Agents & Live Merchant Billing**:
  - *SSO / SAML / OIDC*: Enterprise IdP federation (Okta, Entra ID, Google Workspace SAML).
  - *Signed Zero-Trust Private VPC Agents*: Outbound-only signed agent binary for auditing internal staging clusters behind corporate firewalls without public ingress.
  - *Live Subscription Checkout*: Plan entitlements (`Free`, `Starter`, `Pro`, `Business`, `Enterprise`), usage metering, and spending caps are active today, while paid Stripe credit-card checkout remains intentionally disabled (`billingCheckoutEnabled: false`) pending merchant tax and compliance sign-off.

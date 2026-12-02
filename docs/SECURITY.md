# Security Posture & Controls — AI Universal Auditor

## 1. Authorized Defensive Testing Only

AI Universal Auditor is strictly an authorized quality, security, and release-readiness verification platform:
- Explicit scope confirmation (`scopeApproved: true`) is required before an audit transitions from `awaiting_access` to `queued`.
- Production environments enforce `safeNonDestructive: true` by default — mutating, brute-force, denial-of-service, and exploit payloads are prohibited.
- Generated `.patch` files are advisory unified diffs; the platform never writes to customer repositories or servers automatically.

## 2. SSRF & Cloud Metadata Protection (`apps/api/src/security/ssrf-guard.ts`)

All outbound HTTP probes and Playwright browser navigations validate URLs through `assertSafeTargetUrl` and `safeFetch`:
- **Protocol & Credential Filter**: Permits only `http:` and `https:`; rejects `file:`, `ftp:`, `gopher:`, `data:`, and embedded `user:pass@host` URLs.
- **Unconditional Cloud Metadata Block**: `169.254.169.254`, `169.254.170.2`, `100.100.100.200`, `fd00:ec2::254`, `metadata.google.internal`, and `*.internal` are blocked unconditionally in every environment.
- **Private & Loopback Range Block**: Blocks `127.0.0.0/8`, `0.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `100.64.0.0/10`, `224.0.0.0/4`, `::1`, `fe80::/10`, and `fc00::/7` across both literal IPs and DNS `A`/`AAAA` lookups.
- **Manual Redirect Hop Validation**: `safeFetch` disables automatic redirects (`redirect: 'manual'`) and re-validates every `Location` hop (max 4 hops) against DNS rebinding/redirect-to-internal attacks.
- **Test-Only Localhost Flag**: `ALLOW_LOCALHOST_TARGETS=true` is honored strictly when `NODE_ENV !== 'production'`, and still blocks RFC1918 private networks and cloud metadata IPs.

## 3. Safe Archive Inspection (`apps/api/src/security/zip-guard.ts`)

Uploaded `.zip` archives are validated in memory without writing untrusted paths to disk:
- Verifies `PK` magic bytes, enforces 25 MB upload limit, 80 MB uncompressed ceiling, max 500 entries, 2 MB single-file cap, and compression-ratio bomb checks (`> 60:1`).
- Rejects Zip-Slip traversal (`..`), absolute POSIX/Windows paths (`/etc/...`, `C:\...`), null bytes, and Unix symbolic links (`0120000`).

## 4. Smart Test Access Vault (`apps/api/src/security/crypto-vault.ts`)

- Test credentials (`test_account`, `api_token`, `git_token`) are encrypted using **`AES-256-GCM`** with a random 96-bit IV and verified 128-bit authentication tag per write.
- Stored in `access_credentials` with key versioning, completely isolated from `findings` and exported reports.
- `GET /api/v1/access-credentials` returns metadata only — plaintext secrets and ciphertexts are never returned to clients.
- Revoking a credential immediately overwrites `encrypted_payload` with `'REVOKED'` and records a `vault.credential_revoked` entry in `security_audit_logs`.

## 5. Authentication, TOTP MFA, RBAC & Multi-Tenancy

- **Passwords**: Hashed with `crypto.scryptSync` + 128-bit per-user random salt and verified via `crypto.timingSafeEqual`.
- **Sessions**: High-entropy bearer tokens (`aua_sess_...`); only SHA-256 hashes (`token_hash`) are stored in `sessions`.
- **MFA**: Standards-compliant RFC 6238 6-digit TOTP authenticator setup, verification, and encrypted secret storage.
- **RBAC**: Five hierarchical workspace roles (`owner > admin > auditor > developer > viewer`) enforced by `requireRole(...)`, plus `requirePlatformAdmin` for `/api/v1/admin/overview`.
- **Tenant Isolation**: Every SQL query on `projects`, `access_credentials`, `audits`, `findings`, `audit_artifacts`, `share_links`, `audit_schedules`, `usage_ledger`, and `notifications` scopes by `tenant_id`. Cross-tenant lookups return `404`.
- **Expiring Report Share Links**: Signed with `HMAC-SHA256`, hashed in DB, bounded by expiration timestamp and download count.

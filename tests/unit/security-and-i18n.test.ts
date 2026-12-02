import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import JSZip from 'jszip';
import {
  isBlockedIpAddress,
  assertSafeTargetUrl,
  SsrfBlockedError
} from '../../apps/api/src/security/ssrf-guard';
import {
  encryptVaultSecret,
  decryptVaultSecret,
  generateSignedShareToken,
  verifySignedShareTokenSyntax
} from '../../apps/api/src/security/crypto-vault';
import {
  assertSafeEntryPath,
  inspectZipBufferSafely,
  UnsafeArchiveError
} from '../../apps/api/src/security/zip-guard';
import {
  hashPassword,
  verifyPassword,
  generateTotpSecret,
  computeTotpCode,
  verifyTotpCode,
  hasMinimumRole
} from '../../apps/api/src/security/auth';
import {
  FINDING_TEMPLATES,
  getLocalizedFindingCopy,
  DICTIONARIES,
  computeSmartAccessAdvice,
  PLAN_ENTITLEMENTS,
  AUDIT_MODULES
} from '@aua/shared';

describe('Unit Suite 1 — SSRF Network & Cloud Metadata Protection', () => {
  const originalAllowLocalhost = process.env.ALLOW_LOCALHOST_TARGETS;
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.ALLOW_LOCALHOST_TARGETS = 'false';
  });

  afterEach(() => {
    process.env.ALLOW_LOCALHOST_TARGETS = originalAllowLocalhost;
    process.env.NODE_ENV = originalNodeEnv;
  });

  it('blocks loopback, RFC1918 private networks, CGNAT, and link-local addresses by default', () => {
    expect(isBlockedIpAddress('127.0.0.1', false).blocked).toBe(true);
    expect(isBlockedIpAddress('::1', false).blocked).toBe(true);
    expect(isBlockedIpAddress('10.12.0.5', true).blocked).toBe(true);
    expect(isBlockedIpAddress('172.20.1.9', true).blocked).toBe(true);
    expect(isBlockedIpAddress('192.168.1.25', true).blocked).toBe(true);
    expect(isBlockedIpAddress('100.64.10.1', true).blocked).toBe(true);
    expect(isBlockedIpAddress('fe80::1', true).blocked).toBe(true);
  });

  it('unconditionally blocks cloud metadata IPs and hostnames even when localhost is permitted', async () => {
    process.env.ALLOW_LOCALHOST_TARGETS = 'true';
    expect(isBlockedIpAddress('169.254.169.254', true).blocked).toBe(true);
    expect(isBlockedIpAddress('100.100.100.200', true).blocked).toBe(true);
    expect(isBlockedIpAddress('fd00:ec2::254', true).blocked).toBe(true);

    await expect(assertSafeTargetUrl('http://169.254.169.254/latest/meta-data/')).rejects.toThrow(
      SsrfBlockedError
    );
    await expect(
      assertSafeTargetUrl('http://metadata.google.internal/computeMetadata/v1/')
    ).rejects.toThrow(SsrfBlockedError);
  });

  it('rejects non-HTTP(S) schemes and embedded URL credentials, while allowing public IPv4', async () => {
    await expect(assertSafeTargetUrl('file:///etc/passwd')).rejects.toThrow(SsrfBlockedError);
    await expect(assertSafeTargetUrl('ftp://93.184.216.34/pub')).rejects.toThrow(SsrfBlockedError);
    await expect(assertSafeTargetUrl('https://admin:secret@93.184.216.34/')).rejects.toThrow(
      SsrfBlockedError
    );

    const safe = await assertSafeTargetUrl('https://93.184.216.34/health');
    expect(safe.hostname).toBe('93.184.216.34');
  });

  it('disallows localhost in production even if ALLOW_LOCALHOST_TARGETS=true', async () => {
    process.env.NODE_ENV = 'production';
    process.env.ALLOW_LOCALHOST_TARGETS = 'true';
    await expect(assertSafeTargetUrl('http://127.0.0.1:4500/')).rejects.toThrow(SsrfBlockedError);
  });
});

describe('Unit Suite 2 — AES-256-GCM Credential Vault & HMAC Signed Share Tokens', () => {
  it('encrypts secrets with unique IVs and fails closed on ciphertext or authTag tampering', () => {
    const secret = 'sk_test_synthetic_token_9988776655';
    const env1 = encryptVaultSecret(secret);
    const env2 = encryptVaultSecret(secret);

    expect(env1.ivHex).not.toBe(env2.ivHex);
    expect(env1.ciphertextHex).not.toContain(secret);
    expect(decryptVaultSecret(env1)).toBe(secret);
    expect(decryptVaultSecret(env2)).toBe(secret);

    const tamperedCipher = {
      ...env1,
      ciphertextHex:
        (env1.ciphertextHex[0] === 'a' ? 'b' : 'a') + env1.ciphertextHex.slice(1)
    };
    expect(() => decryptVaultSecret(tamperedCipher)).toThrow();

    const tamperedTag = {
      ...env1,
      authTagHex: (env1.authTagHex[0] === 'a' ? 'b' : 'a') + env1.authTagHex.slice(1)
    };
    expect(() => decryptVaultSecret(tamperedTag)).toThrow();
  });

  it('generates verifiable HMAC share tokens and rejects forged signatures', () => {
    const { rawToken, tokenHash } = generateSignedShareToken();
    expect(tokenHash).toHaveLength(64);
    expect(verifySignedShareTokenSyntax(rawToken)).toBe(true);
    expect(verifySignedShareTokenSyntax(`${rawToken}x`)).toBe(false);
    const [payload] = rawToken.split('.');
    expect(verifySignedShareTokenSyntax(`${payload}.0123456789abcdef`)).toBe(false);
  });
});

describe('Unit Suite 3 — Safe ZIP Archive Inspection (Zip-Slip & Malformed Payload Guard)', () => {
  it('blocks Zip-Slip traversal, Windows/Unix absolute paths, and null bytes', () => {
    expect(() => assertSafeEntryPath('../../etc/passwd')).toThrow(UnsafeArchiveError);
    expect(() => assertSafeEntryPath('src/../../../evil.sh')).toThrow(UnsafeArchiveError);
    expect(() => assertSafeEntryPath('/etc/shadow')).toThrow(UnsafeArchiveError);
    expect(() => assertSafeEntryPath('C:\\Windows\\System32\\cmd.exe')).toThrow(UnsafeArchiveError);
    expect(() => assertSafeEntryPath('src/index.ts\0.png')).toThrow(UnsafeArchiveError);
    expect(assertSafeEntryPath('src\\utils\\helper.ts')).toBe('src/utils/helper.ts');
  });

  it('rejects non-ZIP buffers and safely extracts source files in memory while skipping node_modules and binaries', async () => {
    await expect(inspectZipBufferSafely(Buffer.from('#!/bin/bash\nrm -rf /'))).rejects.toThrow(
      UnsafeArchiveError
    );

    const zip = new JSZip();
    zip.file('package.json', JSON.stringify({ name: 'sample-app', dependencies: { express: '4.21.2' } }));
    zip.file('src/index.ts', 'export const ok = true;\n');
    zip.file('Dockerfile', 'FROM node:22-alpine\nUSER node\n');
    zip.file('node_modules/left-pad/index.js', 'module.exports = {};');
    zip.file('assets/logo.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01, 0x02]));

    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    const inspected = await inspectZipBufferSafely(buf);

    const paths = inspected.textFiles.map((f) => f.relativePath).sort();
    expect(paths).toEqual(['Dockerfile', 'package.json', 'src/index.ts']);
    expect(inspected.skippedBinaryPaths).toContain('assets/logo.png');
  });
});

describe('Unit Suite 4 — Password Scrypt, RFC 6238 TOTP MFA & RBAC Hierarchy', () => {
  it('hashes and verifies passwords accurately with scrypt', () => {
    const hash = hashPassword('CorrectHorseBatteryStaple!99');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(verifyPassword('CorrectHorseBatteryStaple!99', hash)).toBe(true);
    expect(verifyPassword('WrongPassword!99', hash)).toBe(false);
  });

  it('computes and validates 6-digit RFC 6238 TOTP codes within +/- 1 step window', () => {
    const secret = generateTotpSecret();
    const fixedNow = 1_762_000_000_000;
    const currentCode = computeTotpCode(secret, fixedNow);
    const prevWindowCode = computeTotpCode(secret, fixedNow - 30_000);
    const expiredCode = computeTotpCode(secret, fixedNow - 150_000);

    expect(currentCode).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, currentCode, fixedNow)).toBe(true);
    expect(verifyTotpCode(secret, prevWindowCode, fixedNow)).toBe(true);
    expect(verifyTotpCode(secret, expiredCode, fixedNow)).toBe(false);
  });

  it('enforces RBAC role ordering from viewer up to owner', () => {
    expect(hasMinimumRole('viewer', 'viewer')).toBe(true);
    expect(hasMinimumRole('viewer', 'developer')).toBe(false);
    expect(hasMinimumRole('auditor', 'developer')).toBe(true);
    expect(hasMinimumRole('admin', 'auditor')).toBe(true);
    expect(hasMinimumRole('owner', 'admin')).toBe(true);
  });
});

describe('Unit Suite 5 — Multilingual Canonical Localization (EN / FR / DE) & Smart Access Advisor', () => {
  it('provides complete EN, FR, and DE translations for all canonical finding templates and UI dictionaries', () => {
    const codes = Object.keys(FINDING_TEMPLATES);
    expect(codes.length).toBeGreaterThanOrEqual(20);

    for (const code of codes) {
      const enCopy = getLocalizedFindingCopy(code, 'en');
      const frCopy = getLocalizedFindingCopy(code, 'fr');
      const deCopy = getLocalizedFindingCopy(code, 'de');

      expect(enCopy.title.length).toBeGreaterThan(5);
      expect(frCopy.title.length).toBeGreaterThan(5);
      expect(deCopy.title.length).toBeGreaterThan(5);
      expect(enCopy.recommendation.length).toBeGreaterThan(10);
      expect(frCopy.recommendation.length).toBeGreaterThan(10);
      expect(deCopy.recommendation.length).toBeGreaterThan(10);
      expect(frCopy.title).not.toBe(enCopy.title);
    }

    expect(Object.keys(DICTIONARIES.fr)).toEqual(Object.keys(DICTIONARIES.en));
    expect(Object.keys(DICTIONARIES.de)).toEqual(Object.keys(DICTIONARIES.en));
    expect(AUDIT_MODULES).toHaveLength(9);
    expect(Object.keys(PLAN_ENTITLEMENTS)).toEqual(['free', 'starter', 'pro', 'business', 'enterprise']);
  });

  it('computes minimum-privilege Smart Test Access recommendations with non-destructive production defaults', () => {
    const prodBeta = computeSmartAccessAdvice({
      connectionType: 'url',
      mode: 'beta_feature',
      modules: ['functionality', 'security'],
      environmentType: 'production'
    });
    expect(prodBeta.requiresExplicitScopeApproval).toBe(true);
    expect(prodBeta.safeNonDestructiveDefault).toBe(true);
    expect(prodBeta.recommendedEnvironment).toBe('staging');

    const githubAdvice = computeSmartAccessAdvice({
      connectionType: 'github',
      mode: 'specialized',
      modules: ['code_architecture'],
      environmentType: 'staging'
    });
    expect(githubAdvice.minimumMethod).toBe('git_token');
    expect(githubAdvice.safeNonDestructiveDefault).toBe(true);
  });
});

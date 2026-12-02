import dns from 'node:dns/promises';
import net from 'node:net';
import { getConfig } from '../config';

export class SsrfBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SsrfBlockedError';
  }
}

export function isBlockedIpAddress(ip: string, allowLocalhost: boolean): { blocked: boolean; reason?: string } {
  const cleanIp = ip.replace(/^::ffff:/i, '');

  // Cloud metadata endpoints are ALWAYS blocked without exception (AWS/GCP/Azure/Alibaba)
  if (
    cleanIp === '169.254.169.254' ||
    cleanIp === '169.254.170.2' ||
    cleanIp === '100.100.100.200' ||
    ip.toLowerCase() === 'fd00:ec2::254'
  ) {
    return { blocked: true, reason: 'Cloud metadata IP address is strictly prohibited.' };
  }

  const version = net.isIP(cleanIp);
  if (version === 4) {
    const octets = cleanIp.split('.').map(Number);
    const [a, b] = octets;

    if (a === 127) {
      return allowLocalhost
        ? { blocked: false }
        : { blocked: true, reason: 'Loopback IPv4 (127.0.0.0/8) is blocked.' };
    }
    if (a === 0) {
      return { blocked: true, reason: 'Unspecified IPv4 (0.0.0.0/8) is blocked.' };
    }
    if (a === 10) {
      return { blocked: true, reason: 'Private RFC1918 network (10.0.0.0/8) is blocked.' };
    }
    if (a === 172 && b >= 16 && b <= 31) {
      return { blocked: true, reason: 'Private RFC1918 network (172.16.0.0/12) is blocked.' };
    }
    if (a === 192 && b === 168) {
      return { blocked: true, reason: 'Private RFC1918 network (192.168.0.0/16) is blocked.' };
    }
    if (a === 169 && b === 254) {
      return { blocked: true, reason: 'Link-local / metadata network (169.254.0.0/16) is blocked.' };
    }
    if (a === 100 && b >= 64 && b <= 127) {
      return { blocked: true, reason: 'Carrier-grade NAT network (100.64.0.0/10) is blocked.' };
    }
    if (a >= 224) {
      return { blocked: true, reason: 'Multicast / reserved IPv4 range is blocked.' };
    }
    return { blocked: false };
  }

  const lower = ip.toLowerCase();
  if (lower === '::1') {
    return allowLocalhost
      ? { blocked: false }
      : { blocked: true, reason: 'Loopback IPv6 (::1) is blocked.' };
  }
  if (lower === '::' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
    return { blocked: true, reason: 'Private or link-local IPv6 range is blocked.' };
  }

  return { blocked: false };
}

export async function assertSafeTargetUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new SsrfBlockedError('Invalid target URL syntax.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SsrfBlockedError(`Unsupported URL protocol "${parsed.protocol}". Only http: and https: are permitted.`);
  }

  if (parsed.username || parsed.password) {
    throw new SsrfBlockedError('Embedded credentials in target URLs are prohibited.');
  }

  const allowLocalhost = getConfig().allowLocalhostTargets;
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();

  if (
    hostname === 'metadata.google.internal' ||
    hostname === 'metadata' ||
    hostname.endsWith('.internal')
  ) {
    throw new SsrfBlockedError('Internal or cloud metadata hostnames are strictly prohibited.');
  }

  if ((hostname === 'localhost' || hostname.endsWith('.localhost')) && !allowLocalhost) {
    throw new SsrfBlockedError('Localhost targets are blocked by SSRF security policy.');
  }

  if (net.isIP(hostname)) {
    const verdict = isBlockedIpAddress(hostname, allowLocalhost);
    if (verdict.blocked) {
      throw new SsrfBlockedError(verdict.reason || 'Target IP blocked by SSRF policy.');
    }
    return parsed;
  }

  const resolved = await dns.lookup(hostname, { all: true });
  if (!resolved.length) {
    throw new SsrfBlockedError(`Could not resolve DNS records for ${hostname}.`);
  }

  for (const entry of resolved) {
    const verdict = isBlockedIpAddress(entry.address, allowLocalhost);
    if (verdict.blocked) {
      throw new SsrfBlockedError(
        `DNS resolution for ${hostname} pointed to restricted address (${entry.address}): ${verdict.reason}`
      );
    }
  }

  return parsed;
}

export async function safeFetch(
  targetUrl: string,
  init: RequestInit = {},
  maxRedirects = 4
): Promise<{ response: Response; finalUrl: string; redirectChain: string[] }> {
  let currentUrl = targetUrl;
  const redirectChain: string[] = [];

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const validated = await assertSafeTargetUrl(currentUrl);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);

    try {
      const response = await fetch(validated.toString(), {
        ...init,
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'AI-Universal-Auditor/1.0 (+Authorized-Audit)',
          ...(init.headers || {})
        }
      });

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location) {
          return { response, finalUrl: validated.toString(), redirectChain };
        }
        const nextUrl = new URL(location, validated).toString();
        redirectChain.push(nextUrl);
        currentUrl = nextUrl;
        continue;
      }

      return { response, finalUrl: validated.toString(), redirectChain };
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new SsrfBlockedError(`Maximum safe redirect hops (${maxRedirects}) exceeded.`);
}

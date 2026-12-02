import { handleCloudFallbackRequest } from './cloud-fallback-engine';

export const API_ORIGIN =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4400';

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('aua_token');
}

/** True when the app runs on a public host (e.g. Netlify) without a configured dedicated API. */
export function isCloudFallbackHost(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1' &&
    !process.env.NEXT_PUBLIC_API_URL
  );
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) {
    window.localStorage.setItem('aua_token', token);
  } else {
    window.localStorage.removeItem('aua_token');
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string> | undefined)
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_ORIGIN}/api/v1${path}`, {
      ...options,
      headers
    });
  } catch {
    // Seamless Cloud Edge Engine when visited on Netlify without a local 4400 daemon
    return (await handleCloudFallbackRequest(path, options, token)) as T;
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const err: any = new Error(
      (typeof data === 'object' && data?.error) || `Request failed (${res.status})`
    );
    err.status = res.status;
    err.payload = data;
    throw err;
  }

  return data as T;
}

export function buildAuthenticatedDownloadUrl(path: string): string {
  const token = getStoredToken();
  if (
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1' &&
    !process.env.NEXT_PUBLIC_API_URL
  ) {
    const expMatch = path.match(/^\/reports\/([^/?]+)\/export(?:\?(.*))?$/);
    if (expMatch) {
      const auditId = expMatch[1];
      const qs = expMatch[2] || '';
      return `/api/cloud-export?auditId=${encodeURIComponent(auditId)}${qs ? `&${qs}` : ''}`;
    }
  }
  const sep = path.includes('?') ? '&' : '?';
  return `${API_ORIGIN}/api/v1${path}${token ? `${sep}token=${encodeURIComponent(token)}` : ''}`;
}

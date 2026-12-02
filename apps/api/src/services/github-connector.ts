import { getConfig } from '../config';
import { InspectedSourceFile } from '../security/zip-guard';

export interface GitHubRepoSnapshot {
  owner: string;
  repo: string;
  branch: string;
  defaultBranch: string;
  files: InspectedSourceFile[];
  skippedCount: number;
}

export function parseGitHubRepoUrl(repoUrl: string): { owner: string; repo: string } | null {
  try {
    const u = new URL(repoUrl);
    if (u.hostname !== 'github.com' && u.hostname !== 'www.github.com') return null;
    const parts = u.pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '').split('/');
    if (parts.length < 2) return null;
    return { owner: parts[0], repo: parts[1] };
  } catch {
    return null;
  }
}

export async function fetchGitHubRepoSnapshot(params: {
  repoUrl: string;
  branch?: string;
  accessToken?: string;
  maxFiles?: number;
}): Promise<GitHubRepoSnapshot> {
  const parsed = parseGitHubRepoUrl(params.repoUrl);
  if (!parsed) {
    throw new Error('Invalid GitHub repository URL. Expected https://github.com/<owner>/<repo>.');
  }

  const cfg = getConfig();
  const token = params.accessToken || cfg.githubDefaultToken;
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'AI-Universal-Auditor/1.0'
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const repoMetaRes = await fetch(`${cfg.githubApiBase}/repos/${parsed.owner}/${parsed.repo}`, {
    headers
  });
  if (!repoMetaRes.ok) {
    throw new Error(`GitHub API returned HTTP ${repoMetaRes.status} for ${parsed.owner}/${parsed.repo}.`);
  }
  const repoMeta = (await repoMetaRes.json()) as { default_branch?: string };
  const targetBranch = params.branch || repoMeta.default_branch || 'main';

  const treeRes = await fetch(
    `${cfg.githubApiBase}/repos/${parsed.owner}/${parsed.repo}/git/trees/${encodeURIComponent(targetBranch)}?recursive=1`,
    { headers }
  );
  if (!treeRes.ok) {
    throw new Error(`GitHub tree API returned HTTP ${treeRes.status} for branch "${targetBranch}".`);
  }
  const treeData = (await treeRes.json()) as {
    tree?: Array<{ path: string; type: string; size?: number; url?: string }>;
  };

  const inspectableExts = [
    '.json', '.ts', '.tsx', '.js', '.jsx', '.py', '.go', '.yml', '.yaml', 'dockerfile', '.md', '.html'
  ];

  const candidates = (treeData.tree || []).filter((item) => {
    if (item.type !== 'blob') return false;
    if ((item.size || 0) > 250_000) return false;
    const lower = item.path.toLowerCase();
    if (lower.includes('node_modules/') || lower.includes('dist/') || lower.includes('vendor/')) {
      return false;
    }
    return inspectableExts.some((ext) => lower.endsWith(ext));
  });

  // Prioritize manifests and security-relevant entrypoints first
  candidates.sort((a, b) => {
    const score = (p: string) =>
      p.endsWith('package.json') || p.endsWith('requirements.txt') || p.toLowerCase().includes('dockerfile')
        ? 0
        : 1;
    return score(a.path) - score(b.path);
  });

  const maxFiles = params.maxFiles ?? 25;
  const selected = candidates.slice(0, maxFiles);
  const files: InspectedSourceFile[] = [];

  for (const blob of selected) {
    if (!blob.url) continue;
    const blobRes = await fetch(blob.url, { headers });
    if (!blobRes.ok) continue;
    const blobJson = (await blobRes.json()) as { content?: string; encoding?: string };
    if (blobJson.content && blobJson.encoding === 'base64') {
      const decoded = Buffer.from(blobJson.content.replace(/\n/g, ''), 'base64').toString('utf8');
      files.push({
        relativePath: blob.path,
        sizeBytes: Buffer.byteLength(decoded, 'utf8'),
        content: decoded
      });
    }
  }

  return {
    owner: parsed.owner,
    repo: parsed.repo,
    branch: targetBranch,
    defaultBranch: repoMeta.default_branch || 'main',
    files,
    skippedCount: Math.max(0, candidates.length - selected.length)
  };
}

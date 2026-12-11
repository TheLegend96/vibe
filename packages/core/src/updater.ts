import type { ReleaseUpdateInfo } from './types.js';

export const DEFAULT_GITHUB_REPO = 'TheLegend96/vibe';

export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  pre: string[];
}

export interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
  size?: number;
  digest?: string;
}

export interface GitHubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubReleaseAsset[];
}

export function parseSemver(raw: string): ParsedSemver | null {
  const cleaned = raw.trim().replace(/^v/i, '');
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    pre: match[4] ? match[4].split('.') : [],
  };
}

export function compareSemver(aRaw: string, bRaw: string): number {
  const a = parseSemver(aRaw);
  const b = parseSemver(bRaw);
  if (!a || !b) {
    return aRaw.localeCompare(bRaw, undefined, { numeric: true, sensitivity: 'base' });
  }
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if (a.pre.length === 0 && b.pre.length === 0) return 0;
  if (a.pre.length === 0) return 1;
  if (b.pre.length === 0) return -1;

  const maxLen = Math.max(a.pre.length, b.pre.length);
  for (let i = 0; i < maxLen; i++) {
    const ap = a.pre[i];
    const bp = b.pre[i];
    if (ap === undefined) return -1;
    if (bp === undefined) return 1;
    const aNum = /^\d+$/.test(ap) ? Number(ap) : null;
    const bNum = /^\d+$/.test(bp) ? Number(bp) : null;
    if (aNum !== null && bNum !== null) {
      if (aNum !== bNum) return aNum - bNum;
    } else if (aNum !== null) {
      return -1;
    } else if (bNum !== null) {
      return 1;
    } else if (ap !== bp) {
      return ap < bp ? -1 : 1;
    }
  }
  return 0;
}

export function pickMacUpdateAssets(
  assets: GitHubReleaseAsset[],
  arch: string = process.arch,
): { zip?: GitHubReleaseAsset; dmg?: GitHubReleaseAsset; sha256?: string } {
  const isArchMatch = (name: string) => {
    const lower = name.toLowerCase();
    if (arch === 'arm64') return lower.includes('arm64') || lower.includes('universal');
    if (arch === 'x64') return lower.includes('x64') || lower.includes('universal') || !lower.includes('arm64');
    return true;
  };

  const valid = assets.filter((a) => a.name && a.browser_download_url);
  const zip =
    valid.find((a) => {
      const l = a.name!.toLowerCase();
      return l.endsWith('.zip') && (l.includes('mac') || l.includes('darwin')) && isArchMatch(l);
    }) ??
    valid.find((a) => a.name!.toLowerCase().endsWith('.zip') && isArchMatch(a.name!));

  const dmg =
    valid.find((a) => a.name!.toLowerCase().endsWith('.dmg') && isArchMatch(a.name!)) ??
    valid.find((a) => a.name!.toLowerCase().endsWith('.dmg'));

  const digest = zip?.digest?.trim();
  const sha256 = digest?.startsWith('sha256:') ? digest.slice('sha256:'.length).toLowerCase() : undefined;

  return { zip, dmg, sha256 };
}

export async function checkLatestGitHubRelease(options: {
  currentVersion: string;
  repo?: string;
  arch?: string;
  fetch?: typeof globalThis.fetch;
}): Promise<{ available: boolean; checkedAt: number; latest: ReleaseUpdateInfo | null }> {
  const repo = options.repo ?? DEFAULT_GITHUB_REPO;
  const fetcher = options.fetch ?? globalThis.fetch;
  const checkedAt = Date.now();

  const res = await fetcher(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': `Vibe/${options.currentVersion}`,
    },
  });

  if (res.status === 404) {
    return { available: false, checkedAt, latest: null };
  }
  if (!res.ok) {
    throw new Error(`Update check failed (GitHub HTTP ${res.status})`);
  }

  const release = (await res.json()) as GitHubReleasePayload;
  const tagName = (release.tag_name ?? '').trim();
  if (!tagName || release.draft) {
    return { available: false, checkedAt, latest: null };
  }

  const normalizedVersion = tagName.replace(/^v/i, '');
  const { zip, dmg, sha256 } = pickMacUpdateAssets(release.assets ?? [], options.arch);
  const latest: ReleaseUpdateInfo = {
    version: normalizedVersion,
    tagName,
    releaseName: release.name?.trim() || tagName,
    notes: release.body?.trim() || undefined,
    publishedAt: release.published_at,
    releaseUrl: release.html_url || `https://github.com/${repo}/releases/latest`,
    downloadUrl: zip?.browser_download_url,
    dmgUrl: dmg?.browser_download_url,
    sizeBytes: zip?.size ?? dmg?.size,
    ...(sha256 ? { sha256 } : {}),
  };

  const available = compareSemver(normalizedVersion, options.currentVersion) > 0;
  return { available, checkedAt, latest };
}

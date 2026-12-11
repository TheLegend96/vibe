import { describe, expect, it, vi } from 'vitest';
import { checkLatestGitHubRelease, compareSemver, parseSemver, pickMacUpdateAssets } from './updater.js';

describe('updater SemVer & GitHub Releases', () => {
  it('compares SemVer versions accurately including prereleases', () => {
    expect(parseSemver('v2.2.0')).toEqual({ major: 2, minor: 2, patch: 0, pre: [] });
    expect(compareSemver('2.2.0', '2.1.0')).toBeGreaterThan(0);
    expect(compareSemver('2.10.0', '2.2.0')).toBeGreaterThan(0);
    expect(compareSemver('v2.2.0', '2.2.0')).toBe(0);
    expect(compareSemver('2.2.0', '2.2.0-beta.1')).toBeGreaterThan(0);
    expect(compareSemver('2.2.0-beta.2', '2.2.0-beta.1')).toBeGreaterThan(0);
  });

  it('picks arm64 mac zip, dmg, and sha256 digest from release assets', () => {
    const picked = pickMacUpdateAssets(
      [
        { name: 'Vibe-2.2.0-arm64.dmg', browser_download_url: 'https://example.com/vibe.dmg', size: 120 },
        {
          name: 'Vibe-2.2.0-arm64-mac.zip',
          browser_download_url: 'https://example.com/vibe.zip',
          size: 110,
          digest: 'sha256:ABCDEF0123',
        },
        { name: 'Vibe-2.2.0-x64-mac.zip', browser_download_url: 'https://example.com/vibe-x64.zip', size: 112 },
      ],
      'arm64',
    );
    expect(picked.zip?.name).toBe('Vibe-2.2.0-arm64-mac.zip');
    expect(picked.dmg?.name).toBe('Vibe-2.2.0-arm64.dmg');
    expect(picked.sha256).toBe('abcdef0123');
  });

  it('detects newer GitHub release and marks up-to-date when equal', async () => {
    const mockFetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(
        JSON.stringify({
          tag_name: 'v2.2.0',
          name: 'Vibe v2.2.0',
          body: 'Added OTA updates.',
          html_url: 'https://github.com/TheLegend96/vibe/releases/tag/v2.2.0',
          assets: [
            {
              name: 'Vibe-2.2.0-arm64-mac.zip',
              browser_download_url: 'https://github.com/TheLegend96/vibe/releases/download/v2.2.0/Vibe-2.2.0-arm64-mac.zip',
              size: 115000000,
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const newer = await checkLatestGitHubRelease({ currentVersion: '2.1.0', arch: 'arm64', fetch: mockFetch });
    expect(newer.available).toBe(true);
    expect(newer.latest?.version).toBe('2.2.0');
    expect(newer.latest?.downloadUrl).toContain('Vibe-2.2.0-arm64-mac.zip');

    const current = await checkLatestGitHubRelease({ currentVersion: '2.2.0', arch: 'arm64', fetch: mockFetch });
    expect(current.available).toBe(false);
  });

  it('handles 404 empty release cleanly', async () => {
    const res = await checkLatestGitHubRelease({
      currentVersion: '2.2.0',
      fetch: vi.fn(async () => new Response('{}', { status: 404 })),
    });
    expect(res.available).toBe(false);
    expect(res.latest).toBeNull();
  });
});

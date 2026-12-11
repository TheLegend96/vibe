import { describe, expect, it, vi } from 'vitest';
import { isIpv4NetworkFallbackError } from './ipv4Fetch.js';

describe('ipv4Fetch helpers', () => {
  it('identifies IPv4 unreachable/DNS errors eligible for IPv6 fallback', () => {
    expect(isIpv4NetworkFallbackError(Object.assign(new Error('net'), { code: 'ENETUNREACH' }))).toBe(true);
    expect(isIpv4NetworkFallbackError(Object.assign(new Error('host'), { code: 'EHOSTUNREACH' }))).toBe(true);
    expect(isIpv4NetworkFallbackError(Object.assign(new Error('addr'), { code: 'EADDRNOTAVAIL' }))).toBe(true);
    expect(isIpv4NetworkFallbackError(Object.assign(new Error('dns'), { code: 'ENOTFOUND' }))).toBe(true);
    expect(isIpv4NetworkFallbackError(new Error('ordinary HTTP failure'))).toBe(false);
  });

  it('delegates http:// URLs cleanly to fallback fetch without forcing https', async () => {
    const { createIpv4PreferredFetch } = await import('./ipv4Fetch.js');
    const fallback = vi.fn<typeof globalThis.fetch>(async () => new Response('ok', { status: 200 }));
    const fetcher = createIpv4PreferredFetch(fallback);

    const res = await fetcher('http://127.0.0.1:17419/api/health');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
    expect(fallback).toHaveBeenCalledTimes(1);
  });
});

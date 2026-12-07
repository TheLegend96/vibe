import { describe, expect, it } from 'vitest';
import { buildSapisidAuthHeader, extractCookieValue, normalizeCookieString } from './ytAuth.js';

describe('ytAuth helpers', () => {
  it('extracts cookie header from copied cURL or raw Cookie prefix', () => {
    const curl = `curl 'https://music.youtube.com/' -H 'accept: */*' -b 'SAPISID=abc/123; SID=xyz'`;
    expect(normalizeCookieString(curl)).toBe('SAPISID=abc/123; SID=xyz');
    expect(normalizeCookieString('Cookie: SAPISID=foo; HSID=bar')).toBe('SAPISID=foo; HSID=bar');
  });

  it('computes SAPISIDHASH authorization header tokens', () => {
    const cookie = 'SAPISID=secret1; __Secure-1PAPISID=secret2; __Secure-3PAPISID=secret3';
    expect(extractCookieValue(cookie, 'SAPISID')).toBe('secret1');
    const auth = buildSapisidAuthHeader(cookie);
    expect(auth).toMatch(/^SAPISIDHASH \d+_[a-f0-9]{40} SAPISID1PHASH \d+_[a-f0-9]{40} SAPISID3PHASH \d+_[a-f0-9]{40}$/);
  });
});

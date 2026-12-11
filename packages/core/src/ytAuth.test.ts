import { describe, expect, it } from 'vitest';
import { AuthValidationError, buildSapisidAuthHeader, extractCookieValue, normalizeCookieString } from './ytAuth.js';

describe('ytAuth helpers', () => {
  it('extracts cookie header from Chrome/Safari/Firefox cURL, fetch, and raw Cookie prefix', () => {
    const chromeCurl = `curl 'https://music.youtube.com/' \\\n  -H 'accept: */*' \\\n  -b 'SAPISID=abc/123; SID=xyz'`;
    expect(normalizeCookieString(chromeCurl)).toBe('SAPISID=abc/123; SID=xyz');

    const safariCurl = `curl 'https://music.youtube.com/' --header 'Cookie: SAPISID=saf/1; HSID=saf2'`;
    expect(normalizeCookieString(safariCurl)).toBe('SAPISID=saf/1; HSID=saf2');

    const doubleQuotedHeaderCurl = `curl "https://music.youtube.com/" -H "Cookie: SAPISID=ff/1; SID=ff2"`;
    expect(normalizeCookieString(doubleQuotedHeaderCurl)).toBe('SAPISID=ff/1; SID=ff2');

    const fetchSnippet = `fetch("https://music.youtube.com/", {\n  "headers": {\n    "cookie": "SAPISID=fetch1; SID=fetch2"\n  }\n});`;
    expect(normalizeCookieString(fetchSnippet)).toBe('SAPISID=fetch1; SID=fetch2');

    const rawHeaders = `accept: */*\ncookie: SAPISID=raw1; HSID=raw2\norigin: https://music.youtube.com`;
    expect(normalizeCookieString(rawHeaders)).toBe('SAPISID=raw1; HSID=raw2');
  });

  it('throws AuthValidationError with guidance when SAPISID is missing', async () => {
    const { saveLocalCookie } = await import('./ytAuth.js');
    expect(() => saveLocalCookie('SID=only-sid')).toThrowError(AuthValidationError);
  });

  it('computes SAPISIDHASH authorization header tokens', () => {
    const cookie = 'SAPISID=secret1; __Secure-1PAPISID=secret2; __Secure-3PAPISID=secret3';
    expect(extractCookieValue(cookie, 'SAPISID')).toBe('secret1');
    const auth = buildSapisidAuthHeader(cookie);
    expect(auth).toMatch(/^SAPISIDHASH \d+_[a-f0-9]{40} SAPISID1PHASH \d+_[a-f0-9]{40} SAPISID3PHASH \d+_[a-f0-9]{40}$/);
  });
});

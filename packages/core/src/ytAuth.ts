import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import type { AuthState } from './types.js';

const AUTH_FILE = join(homedir(), '.vibe', 'auth.json');
const LEGACY_AUTH_FILE = join(homedir(), '.cadence', 'auth.json');
const MUSIC_ORIGIN = 'https://music.youtube.com';

interface StoredAuth {
  cookie: string;
  profile?: {
    name?: string;
    handle?: string;
    avatarUrl?: string;
  };
  updatedAt: number;
}

let cachedAuth: StoredAuth | null | undefined;

export class AuthValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthValidationError';
  }
}

export function normalizeCookieString(raw: string): string {
  // Collapse shell backslash-newline continuations from multiline `Copy as cURL` snippets
  let text = raw.replace(/\\\r?\n\s*/g, ' ').trim();
  if (!text) return '';

  // Chrome / Arc `Copy as cURL` uses `-b '...'` or `--cookie '...'`
  const flagMatch = text.match(/(?:^|\s)(?:-b|--cookie)\s+(?:\$?'([^']+)'|"([^"]+)"|([^\s]+))/);
  const flagCookie = flagMatch?.[1] ?? flagMatch?.[2] ?? flagMatch?.[3];
  if (flagCookie) {
    text = flagCookie.trim();
  } else {
    // Safari / Firefox `Copy as cURL` uses `-H 'Cookie: ...'` or `--header 'cookie: ...'`
    const headerFlagMatch = text.match(
      /(?:^|\s)(?:-H|--header)\s+(?:\$?'cookie:\s*([^']+)'|"cookie:\s*([^"]+)")/i,
    );
    const headerFlagCookie = headerFlagMatch?.[1] ?? headerFlagMatch?.[2];
    if (headerFlagCookie) {
      text = headerFlagCookie.trim();
    } else {
      // `Copy as fetch` includes `"cookie": "..."` or `'cookie': '...'`
      const fetchMatch = text.match(/(?:['"])cookie(?:['"])\s*:\s*(?:'([^']+)'|"([^"]+)")/i);
      const fetchCookie = fetchMatch?.[1] ?? fetchMatch?.[2];
      if (fetchCookie) {
        text = fetchCookie.trim();
      } else {
        // Raw header block (`Cookie: ...`) or copied request headers list
        const rawHeaderMatch = text.match(/^cookie\s*:\s*([^\r\n]+)$/im);
        if (rawHeaderMatch?.[1]) {
          text = rawHeaderMatch[1].trim();
        }
      }
    }
  }

  return text
    .replace(/^['"]|['"]$/g, '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
}

export function extractCookieValue(cookieHeader: string, name: string): string | undefined {
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) return part.slice(idx + 1).trim();
  }
  return undefined;
}

export function hasYouTubeSigningCookie(cookieHeader: string): boolean {
  return Boolean(
    extractCookieValue(cookieHeader, 'SAPISID') ||
      extractCookieValue(cookieHeader, '__Secure-3PAPISID') ||
      extractCookieValue(cookieHeader, '__Secure-1PAPISID'),
  );
}

export function buildSapisidAuthHeader(cookieHeader: string, origin = MUSIC_ORIGIN): string | undefined {
  const sapisid =
    extractCookieValue(cookieHeader, 'SAPISID') ??
    extractCookieValue(cookieHeader, '__Secure-3PAPISID') ??
    extractCookieValue(cookieHeader, '__Secure-1PAPISID');
  if (!sapisid) return undefined;

  const ts = Math.floor(Date.now() / 1000);
  const digest = (secret: string) =>
    createHash('sha1').update(`${ts} ${secret} ${origin}`).digest('hex');

  const tokens = [`SAPISIDHASH ${ts}_${digest(sapisid)}`];
  const p1 = extractCookieValue(cookieHeader, '__Secure-1PAPISID');
  if (p1) tokens.push(`SAPISID1PHASH ${ts}_${digest(p1)}`);
  const p3 = extractCookieValue(cookieHeader, '__Secure-3PAPISID');
  if (p3) tokens.push(`SAPISID3PHASH ${ts}_${digest(p3)}`);
  return tokens.join(' ');
}

function readStoredAuth(): StoredAuth | null {
  if (cachedAuth !== undefined) return cachedAuth;
  const candidate = existsSync(AUTH_FILE) ? AUTH_FILE : existsSync(LEGACY_AUTH_FILE) ? LEGACY_AUTH_FILE : null;
  if (!candidate) {
    cachedAuth = null;
    return null;
  }
  try {
    const parsed = JSON.parse(readFileSync(candidate, 'utf8')) as StoredAuth;
    if (!parsed?.cookie || !hasYouTubeSigningCookie(parsed.cookie)) {
      cachedAuth = null;
      return null;
    }
    cachedAuth = parsed;
    return parsed;
  } catch {
    cachedAuth = null;
    return null;
  }
}

export function getActiveCookie(): string | undefined {
  return readStoredAuth()?.cookie;
}

export function getAuthState(): AuthState {
  const stored = readStoredAuth();
  if (!stored) return { signedIn: false };
  return {
    signedIn: true,
    name: stored.profile?.name ?? 'YouTube Music',
    handle: stored.profile?.handle,
    avatarUrl: stored.profile?.avatarUrl,
  };
}

export function saveLocalCookie(
  rawCookie: string,
  profile?: { name?: string; handle?: string; avatarUrl?: string },
): AuthState {
  const cookie = normalizeCookieString(rawCookie);
  if (!cookie || !hasYouTubeSigningCookie(cookie)) {
    throw new AuthValidationError(
      'Missing YouTube session cookies (SAPISID). Make sure you are signed in to music.youtube.com in your browser and use Copy as cURL.',
    );
  }
  const payload: StoredAuth = {
    cookie,
    ...(profile && { profile }),
    updatedAt: Date.now(),
  };
  mkdirSync(dirname(AUTH_FILE), { recursive: true });
  writeFileSync(AUTH_FILE, JSON.stringify(payload, null, 2), { mode: 0o600 });
  cachedAuth = payload;
  return getAuthState();
}

export function updateStoredProfile(profile: { name?: string; handle?: string; avatarUrl?: string }): void {
  const current = readStoredAuth();
  if (!current) return;
  const updated: StoredAuth = { ...current, profile };
  mkdirSync(dirname(AUTH_FILE), { recursive: true });
  writeFileSync(AUTH_FILE, JSON.stringify(updated, null, 2), { mode: 0o600 });
  cachedAuth = updated;
}

export function clearLocalCookie(): AuthState {
  cachedAuth = null;
  for (const f of [AUTH_FILE, LEGACY_AUTH_FILE]) {
    try {
      if (existsSync(f)) rmSync(f, { force: true });
    } catch {
      // Ignore missing/locked files.
    }
  }
  return { signedIn: false };
}

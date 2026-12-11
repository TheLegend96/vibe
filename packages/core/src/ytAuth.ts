import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import type { AuthState } from './types.js';

declare const __VIBE_BUNDLED_GOOGLE_CLIENT_ID__: string | undefined;
declare const __VIBE_BUNDLED_GOOGLE_CLIENT_SECRET__: string | undefined;

const AUTH_FILE = join(homedir(), '.vibe', 'auth.json');
const LEGACY_AUTH_FILE = join(homedir(), '.cadence', 'auth.json');
const MUSIC_ORIGIN = 'https://music.youtube.com';

export interface AuthProfile {
  name?: string;
  handle?: string;
  avatarUrl?: string;
}

export interface CookieStoredAuth {
  authType: 'cookie';
  cookie: string;
  profile?: AuthProfile;
  updatedAt: number;
}

export interface GoogleStoredAuth {
  authType: 'google';
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  scope?: string;
  profile?: AuthProfile;
  updatedAt: number;
}

export type StoredAuth = CookieStoredAuth | GoogleStoredAuth;

interface RawLegacyCookieAuth {
  cookie?: string;
  profile?: AuthProfile;
  updatedAt?: number;
}

let cachedAuth: StoredAuth | null | undefined;

export class AuthValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthValidationError';
  }
}

export function resolveGoogleOAuthConfig(
  env: Record<string, string | undefined> = process.env,
): { clientId: string; clientSecret: string } | null {
  const bundledId = typeof __VIBE_BUNDLED_GOOGLE_CLIENT_ID__ === 'string' ? __VIBE_BUNDLED_GOOGLE_CLIENT_ID__ : '';
  const bundledSecret =
    typeof __VIBE_BUNDLED_GOOGLE_CLIENT_SECRET__ === 'string' ? __VIBE_BUNDLED_GOOGLE_CLIENT_SECRET__ : '';

  const clientId = (env.VIBE_GOOGLE_CLIENT_ID || bundledId).trim();
  const clientSecret = (env.VIBE_GOOGLE_CLIENT_SECRET || bundledSecret).trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function isGoogleOAuthConfigured(): boolean {
  return resolveGoogleOAuthConfig() !== null;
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

function writeStoredAuth(payload: StoredAuth): void {
  mkdirSync(dirname(AUTH_FILE), { recursive: true });
  writeFileSync(AUTH_FILE, JSON.stringify(payload, null, 2), { mode: 0o600 });
  cachedAuth = payload;
}

export function readStoredAuth(): StoredAuth | null {
  if (cachedAuth !== undefined) return cachedAuth;
  const candidate = existsSync(AUTH_FILE) ? AUTH_FILE : existsSync(LEGACY_AUTH_FILE) ? LEGACY_AUTH_FILE : null;
  if (!candidate) {
    cachedAuth = null;
    return null;
  }
  try {
    const parsed = JSON.parse(readFileSync(candidate, 'utf8')) as Partial<StoredAuth> & RawLegacyCookieAuth;
    if (parsed?.authType === 'google' && typeof parsed.accessToken === 'string' && parsed.accessToken) {
      cachedAuth = {
        authType: 'google',
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken,
        expiresAt: typeof parsed.expiresAt === 'number' ? parsed.expiresAt : 0,
        scope: parsed.scope,
        profile: parsed.profile,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
      return cachedAuth;
    }
    if (typeof parsed?.cookie === 'string' && hasYouTubeSigningCookie(parsed.cookie)) {
      cachedAuth = {
        authType: 'cookie',
        cookie: parsed.cookie,
        profile: parsed.profile,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
      return cachedAuth;
    }
    cachedAuth = null;
    return null;
  } catch {
    cachedAuth = null;
    return null;
  }
}

export function resetAuthCache(): void {
  cachedAuth = undefined;
}

export function getAuthMode(): 'google' | 'cookie' | null {
  return readStoredAuth()?.authType ?? null;
}

export function getActiveCookie(): string | undefined {
  const stored = readStoredAuth();
  return stored?.authType === 'cookie' ? stored.cookie : undefined;
}

export function getStoredGoogleAuth(): GoogleStoredAuth | null {
  const stored = readStoredAuth();
  return stored?.authType === 'google' ? stored : null;
}

export function getAuthState(): AuthState {
  const stored = readStoredAuth();
  const oauthConfigured = isGoogleOAuthConfigured();
  if (!stored) {
    return { signedIn: false, oauthConfigured };
  }
  return {
    signedIn: true,
    provider: stored.authType,
    name: stored.profile?.name ?? (stored.authType === 'google' ? 'Google Account' : 'YouTube Music'),
    handle: stored.profile?.handle,
    avatarUrl: stored.profile?.avatarUrl,
    oauthConfigured,
  };
}

export function saveLocalCookie(rawCookie: string, profile?: AuthProfile): AuthState {
  const cookie = normalizeCookieString(rawCookie);
  if (!cookie || !hasYouTubeSigningCookie(cookie)) {
    throw new AuthValidationError(
      'Missing YouTube session cookies (SAPISID). Make sure you are signed in to music.youtube.com in your browser and use Copy as cURL.',
    );
  }
  writeStoredAuth({
    authType: 'cookie',
    cookie,
    ...(profile && { profile }),
    updatedAt: Date.now(),
  });
  return getAuthState();
}

export function saveGoogleAuth(
  tokens: { accessToken: string; refreshToken?: string; expiresAt: number; scope?: string },
  profile?: AuthProfile,
): AuthState {
  if (!tokens.accessToken) {
    throw new AuthValidationError('Missing Google access token.');
  }
  writeStoredAuth({
    authType: 'google',
    accessToken: tokens.accessToken,
    ...(tokens.refreshToken && { refreshToken: tokens.refreshToken }),
    expiresAt: tokens.expiresAt,
    ...(tokens.scope && { scope: tokens.scope }),
    ...(profile && { profile }),
    updatedAt: Date.now(),
  });
  return getAuthState();
}

export function updateStoredGoogleTokens(patch: {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  scope?: string;
}): void {
  const current = getStoredGoogleAuth();
  if (!current) return;
  writeStoredAuth({
    ...current,
    accessToken: patch.accessToken,
    refreshToken: patch.refreshToken ?? current.refreshToken,
    expiresAt: patch.expiresAt,
    scope: patch.scope ?? current.scope,
    updatedAt: Date.now(),
  });
}

export function updateStoredProfile(profile: AuthProfile): void {
  const current = readStoredAuth();
  if (!current) return;
  writeStoredAuth({ ...current, profile, updatedAt: Date.now() });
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
  return getAuthState();
}

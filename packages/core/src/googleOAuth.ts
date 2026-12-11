import { createHash, randomBytes } from 'node:crypto';
import { upgradeArtworkUrl } from './innertubeMappers.js';
import type { AuthState } from './types.js';
import {
  type AuthProfile,
  AuthValidationError,
  clearLocalCookie,
  getAuthState,
  getStoredGoogleAuth,
  resolveGoogleOAuthConfig,
  saveGoogleAuth,
  updateStoredGoogleTokens,
} from './ytAuth.js';

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';
const GOOGLE_USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';
const YOUTUBE_CHANNELS_ENDPOINT = 'https://www.googleapis.com/youtube/v3/channels';

const OAUTH_SCOPES = [
  'openid',
  'profile',
  'email',
  'https://www.googleapis.com/auth/youtube.readonly',
].join(' ');

const SESSION_TTL_MS = 10 * 60_000;
const REFRESH_BUFFER_MS = 60_000;

interface PendingOAuthSession {
  status: 'pending' | 'complete' | 'error';
  redirectUri: string;
  codeVerifier: string;
  createdAt: number;
  error?: string;
}

const pendingSessions = new Map<string, PendingOAuthSession>();
let inFlightRefresh: Promise<string> | null = null;

function pruneExpiredSessions(): void {
  const now = Date.now();
  for (const [key, session] of pendingSessions.entries()) {
    if (now - session.createdAt > SESSION_TTL_MS) {
      pendingSessions.delete(key);
    }
  }
}

export function createPkceChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderCallbackHtml(params: { ok: boolean; title: string; subtitle: string }): string {
  const safeTitle = escapeHtml(params.title);
  const safeSubtitle = escapeHtml(params.subtitle);
  const accent = params.ok ? '#34d399' : '#f87171';
  const mark = params.ok ? '✓' : '!';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeTitle}</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #0a0a0c;
      color: #f4f4f6;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif;
      padding: 24px;
    }
    .card {
      width: 100%;
      max-width: 400px;
      background: rgba(24, 24, 28, 0.84);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 20px;
      padding: 28px;
      text-align: center;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.6);
    }
    .badge {
      width: 48px;
      height: 48px;
      margin: 0 auto 16px;
      border-radius: 999px;
      display: grid;
      place-items: center;
      font-size: 22px;
      font-weight: 600;
      color: ${accent};
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.12);
    }
    h1 {
      margin: 0 0 8px;
      font-size: 18px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    p {
      margin: 0;
      font-size: 14px;
      line-height: 1.5;
      color: #a1a1aa;
    }
  </style>
</head>
<body>
  <main class="card">
    <div class="badge">${mark}</div>
    <h1>${safeTitle}</h1>
    <p>${safeSubtitle}</p>
  </main>
  <script>
    if (${params.ok ? 'true' : 'false'}) {
      setTimeout(() => { try { window.close(); } catch {} }, 1200);
    }
  </script>
</body>
</html>`;
}

export function startGoogleOAuth(options: { origin: string }): { authUrl: string; state: string } {
  const cfg = resolveGoogleOAuthConfig();
  if (!cfg) {
    throw new AuthValidationError(
      'Google sign-in is not configured in this build. Set VIBE_GOOGLE_CLIENT_ID and VIBE_GOOGLE_CLIENT_SECRET.',
    );
  }

  pruneExpiredSessions();
  const state = randomBytes(24).toString('base64url');
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createPkceChallenge(codeVerifier);
  const redirectUri = `${options.origin.replace(/\/$/, '')}/api/auth/google/callback`;

  pendingSessions.set(state, {
    status: 'pending',
    redirectUri,
    codeVerifier,
    createdAt: Date.now(),
  });

  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set('client_id', cfg.clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', OAUTH_SCOPES);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'select_account consent');

  return { authUrl: url.toString(), state };
}

async function fetchGoogleProfile(
  accessToken: string,
  fetcher: typeof globalThis.fetch,
): Promise<AuthProfile> {
  const headers = { Authorization: `Bearer ${accessToken}` };
  const [userRes, channelRes] = await Promise.all([
    fetcher(GOOGLE_USERINFO_ENDPOINT, { headers }).catch(() => null),
    fetcher(`${YOUTUBE_CHANNELS_ENDPOINT}?part=snippet&mine=true`, { headers }).catch(() => null),
  ]);

  let oidcName: string | undefined;
  let oidcEmail: string | undefined;
  let oidcPicture: string | undefined;
  if (userRes?.ok) {
    const u = (await userRes.json().catch(() => null)) as {
      name?: string;
      email?: string;
      picture?: string;
    } | null;
    oidcName = u?.name;
    oidcEmail = u?.email;
    oidcPicture = u?.picture;
  }

  let ytTitle: string | undefined;
  let ytHandle: string | undefined;
  let ytAvatar: string | undefined;
  if (channelRes?.ok) {
    const c = (await channelRes.json().catch(() => null)) as {
      items?: Array<{
        snippet?: {
          title?: string;
          customUrl?: string;
          thumbnails?: { high?: { url?: string }; medium?: { url?: string }; default?: { url?: string } };
        };
      }>;
    } | null;
    const snippet = c?.items?.[0]?.snippet;
    ytTitle = snippet?.title;
    ytHandle = snippet?.customUrl;
    ytAvatar = snippet?.thumbnails?.high?.url ?? snippet?.thumbnails?.medium?.url ?? snippet?.thumbnails?.default?.url;
  }

  const rawAvatar = ytAvatar ?? oidcPicture;
  const displayName = (ytTitle || oidcName || oidcEmail || 'Google Account').trim();
  const handle = (ytHandle ?? oidcEmail)?.trim();
  return {
    name: displayName,
    ...(handle ? { handle } : {}),
    ...(rawAvatar ? { avatarUrl: upgradeArtworkUrl(rawAvatar, 128) } : {}),
  };
}

export async function handleGoogleOAuthCallback(
  params: { code?: string; state?: string; error?: string; errorDescription?: string },
  fetcher: typeof globalThis.fetch = globalThis.fetch,
): Promise<{ ok: boolean; html: string }> {
  pruneExpiredSessions();
  const state = params.state ?? '';
  const pending = pendingSessions.get(state);

  if (!pending) {
    return {
      ok: false,
      html: renderCallbackHtml({
        ok: false,
        title: 'Sign-in link expired',
        subtitle: 'Return to Vibe and click Continue with Google to try again.',
      }),
    };
  }

  if (params.error) {
    const message =
      params.error === 'access_denied'
        ? 'Google sign-in was canceled or access was declined.'
        : params.errorDescription || `Google sign-in failed (${params.error}).`;
    pending.status = 'error';
    pending.error = message;
    return {
      ok: false,
      html: renderCallbackHtml({
        ok: false,
        title: 'Sign-in not completed',
        subtitle: message,
      }),
    };
  }

  if (!params.code) {
    pending.status = 'error';
    pending.error = 'Missing authorization code from Google.';
    return {
      ok: false,
      html: renderCallbackHtml({
        ok: false,
        title: 'Sign-in failed',
        subtitle: 'No authorization code was returned. Please try again from Vibe.',
      }),
    };
  }

  const cfg = resolveGoogleOAuthConfig();
  if (!cfg) {
    pending.status = 'error';
    pending.error = 'Google OAuth client credentials are missing.';
    return {
      ok: false,
      html: renderCallbackHtml({
        ok: false,
        title: 'Configuration missing',
        subtitle: 'Google OAuth credentials are not configured in this build.',
      }),
    };
  }

  try {
    const body = new URLSearchParams({
      code: params.code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: pending.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: pending.codeVerifier,
    });

    const tokenRes = await fetcher(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error(tokenJson.error_description || tokenJson.error || `Token exchange failed (${tokenRes.status})`);
    }

    const expiresAt = Date.now() + Number(tokenJson.expires_in ?? 3600) * 1000;
    const profile = await fetchGoogleProfile(tokenJson.access_token, fetcher);

    saveGoogleAuth(
      {
        accessToken: tokenJson.access_token,
        ...(tokenJson.refresh_token && { refreshToken: tokenJson.refresh_token }),
        expiresAt,
        ...(tokenJson.scope && { scope: tokenJson.scope }),
      },
      profile,
    );

    pending.status = 'complete';
    return {
      ok: true,
      html: renderCallbackHtml({
        ok: true,
        title: 'Connected to Vibe',
        subtitle: 'You can close this tab and return to the app.',
      }),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    pending.status = 'error';
    pending.error = msg;
    return {
      ok: false,
      html: renderCallbackHtml({
        ok: false,
        title: 'Could not connect Google account',
        subtitle: msg,
      }),
    };
  }
}

export function pollGoogleOAuth(state: string): {
  status: 'pending' | 'complete' | 'error' | 'expired';
  error?: string;
  auth?: AuthState;
} {
  pruneExpiredSessions();
  const pending = pendingSessions.get(state);
  if (!pending) return { status: 'expired' };
  if (pending.status === 'complete') {
    pendingSessions.delete(state);
    return { status: 'complete', auth: getAuthState() };
  }
  if (pending.status === 'error') {
    const error = pending.error;
    pendingSessions.delete(state);
    return { status: 'error', error };
  }
  return { status: 'pending' };
}

export function cancelGoogleOAuth(state?: string): void {
  if (state) {
    pendingSessions.delete(state);
  }
}

export async function getValidGoogleAccessToken(
  fetcher: typeof globalThis.fetch = globalThis.fetch,
): Promise<string> {
  const stored = getStoredGoogleAuth();
  if (!stored) {
    throw new AuthValidationError('Sign in with Google to view your playlists and liked songs.');
  }
  if (stored.expiresAt - Date.now() > REFRESH_BUFFER_MS) {
    return stored.accessToken;
  }

  if (!stored.refreshToken) {
    clearLocalCookie();
    throw new AuthValidationError('Google session expired. Click Sign in to reconnect.');
  }

  if (!inFlightRefresh) {
    inFlightRefresh = (async () => {
      const cfg = resolveGoogleOAuthConfig();
      if (!cfg) {
        throw new AuthValidationError('Google sign-in is not configured in this build.');
      }

      const body = new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        refresh_token: stored.refreshToken!,
        grant_type: 'refresh_token',
      });

      const res = await fetcher(GOOGLE_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });

      const json = (await res.json().catch(() => ({}))) as {
        access_token?: string;
        expires_in?: number;
        scope?: string;
        error?: string;
        error_description?: string;
      };

      if (!res.ok || !json.access_token) {
        if (res.status === 400 || res.status === 401 || json.error === 'invalid_grant') {
          clearLocalCookie();
          throw new AuthValidationError('Google session expired. Sign in with Google again.');
        }
        throw new Error(json.error_description || json.error || `Token refresh failed (${res.status})`);
      }

      const expiresAt = Date.now() + Number(json.expires_in ?? 3600) * 1000;
      updateStoredGoogleTokens({
        accessToken: json.access_token,
        expiresAt,
        ...(json.scope && { scope: json.scope }),
      });
      return json.access_token;
    })().finally(() => {
      inFlightRefresh = null;
    });
  }

  return inFlightRefresh;
}

export async function revokeStoredGoogleToken(
  fetcher: typeof globalThis.fetch = globalThis.fetch,
): Promise<void> {
  const stored = getStoredGoogleAuth();
  if (!stored) return;
  const token = stored.refreshToken || stored.accessToken;
  try {
    await fetcher(`${GOOGLE_REVOKE_ENDPOINT}?token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
  } catch {
    // Best-effort revocation; local session still gets cleared.
  }
}

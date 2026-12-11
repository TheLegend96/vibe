import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = {
  config: { clientId: 'test-client.apps.googleusercontent.com', clientSecret: 'test-secret' } as {
    clientId: string;
    clientSecret: string;
  } | null,
  stored: null as {
    authType: 'google';
    accessToken: string;
    refreshToken?: string;
    expiresAt: number;
    scope?: string;
    profile?: { name?: string; handle?: string; avatarUrl?: string };
    updatedAt: number;
  } | null,
};

vi.mock('./ytAuth.js', () => {
  class AuthValidationError extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'AuthValidationError';
    }
  }
  return {
    AuthValidationError,
    resolveGoogleOAuthConfig: () => mockState.config,
    getStoredGoogleAuth: () => mockState.stored,
    saveGoogleAuth: (
      tokens: { accessToken: string; refreshToken?: string; expiresAt: number; scope?: string },
      profile?: { name?: string; handle?: string; avatarUrl?: string },
    ) => {
      mockState.stored = {
        authType: 'google',
        ...tokens,
        profile,
        updatedAt: Date.now(),
      };
      return {
        signedIn: true,
        provider: 'google',
        name: profile?.name ?? 'Google Account',
        handle: profile?.handle,
        avatarUrl: profile?.avatarUrl,
        oauthConfigured: true,
      };
    },
    updateStoredGoogleTokens: (patch: { accessToken: string; expiresAt: number; scope?: string }) => {
      if (!mockState.stored) return;
      mockState.stored = { ...mockState.stored, ...patch };
    },
    clearLocalCookie: () => {
      mockState.stored = null;
      return { signedIn: false, oauthConfigured: Boolean(mockState.config) };
    },
    getAuthState: () =>
      mockState.stored
        ? {
            signedIn: true,
            provider: 'google',
            name: mockState.stored.profile?.name ?? 'Google Account',
            handle: mockState.stored.profile?.handle,
            avatarUrl: mockState.stored.profile?.avatarUrl,
            oauthConfigured: true,
          }
        : { signedIn: false, oauthConfigured: Boolean(mockState.config) },
  };
});

describe('googleOAuth PKCE loopback flow', () => {
  beforeEach(() => {
    mockState.config = { clientId: 'test-client.apps.googleusercontent.com', clientSecret: 'test-secret' };
    mockState.stored = null;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('generates RFC 7636 S256 PKCE code challenge', async () => {
    const { createPkceChallenge } = await import('./googleOAuth.js');
    const verifier = 'sample-verifier-123';
    const expected = createHash('sha256').update(verifier).digest('base64url');
    expect(createPkceChallenge(verifier)).toBe(expected);
  });

  it('starts Google OAuth, exchanges callback code with PKCE, and completes polling', async () => {
    const { startGoogleOAuth, handleGoogleOAuthCallback, pollGoogleOAuth } = await import('./googleOAuth.js');

    const { authUrl, state } = startGoogleOAuth({ origin: 'http://127.0.0.1:17419' });
    const parsed = new URL(authUrl);
    expect(parsed.origin + parsed.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(parsed.searchParams.get('client_id')).toBe('test-client.apps.googleusercontent.com');
    expect(parsed.searchParams.get('redirect_uri')).toBe('http://127.0.0.1:17419/api/auth/google/callback');
    expect(parsed.searchParams.get('code_challenge_method')).toBe('S256');
    expect(parsed.searchParams.get('scope')).toContain('https://www.googleapis.com/auth/youtube.readonly');
    expect(pollGoogleOAuth(state).status).toBe('pending');

    const mockFetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://oauth2.googleapis.com/token') {
        const params = new URLSearchParams(String(init?.body ?? ''));
        expect(params.get('grant_type')).toBe('authorization_code');
        expect(params.get('client_id')).toBe('test-client.apps.googleusercontent.com');
        expect(params.get('client_secret')).toBe('test-secret');
        expect(params.get('code')).toBe('auth-code-xyz');
        expect(params.get('code_verifier')).toBeTruthy();
        return new Response(
          JSON.stringify({
            access_token: 'access-123',
            refresh_token: 'refresh-456',
            expires_in: 3600,
          }),
          { status: 200 },
        );
      }
      if (url.includes('openidconnect.googleapis.com/v1/userinfo')) {
        return new Response(
          JSON.stringify({
            name: 'Alex Rivera',
            email: 'alex@example.com',
            picture: 'https://lh3.googleusercontent.com/avatar=s64-c',
          }),
          { status: 200 },
        );
      }
      if (url.includes('youtube/v3/channels')) {
        return new Response(
          JSON.stringify({
            items: [{ snippet: { title: 'Alex Music', customUrl: '@alexmusic' } }],
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    });

    const cb = await handleGoogleOAuthCallback({ code: 'auth-code-xyz', state }, mockFetch);
    expect(cb.ok).toBe(true);
    expect(cb.html).toContain('Connected to Vibe');

    const poll = pollGoogleOAuth(state);
    expect(poll.status).toBe('complete');
    expect(poll.auth?.signedIn).toBe(true);
    expect(poll.auth?.name).toBe('Alex Music');
    expect(poll.auth?.handle).toBe('@alexmusic');
  });

  it('escapes HTML error strings cleanly when Google denies access', async () => {
    const { startGoogleOAuth, handleGoogleOAuthCallback, pollGoogleOAuth } = await import('./googleOAuth.js');
    const { state } = startGoogleOAuth({ origin: 'http://127.0.0.1:17419' });

    const cb = await handleGoogleOAuthCallback({
      state,
      error: 'server_error',
      errorDescription: '<script>alert(1)</script>',
    });
    expect(cb.ok).toBe(false);
    expect(cb.html).not.toContain('<script>alert(1)</script>');
    expect(cb.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');

    const poll = pollGoogleOAuth(state);
    expect(poll.status).toBe('error');
    expect(poll.error).toBe('<script>alert(1)</script>');
  });

  it('refreshes expired tokens and clears auth on invalid_grant', async () => {
    const { getValidGoogleAccessToken } = await import('./googleOAuth.js');
    mockState.stored = {
      authType: 'google',
      accessToken: 'stale-token',
      refreshToken: 'refresh-ok',
      expiresAt: Date.now() - 10_000,
      updatedAt: Date.now(),
    };

    const refreshed = await getValidGoogleAccessToken(
      vi.fn(async () => new Response(JSON.stringify({ access_token: 'fresh-token', expires_in: 3600 }), { status: 200 })),
    );
    expect(refreshed).toBe('fresh-token');
    expect(mockState.stored?.accessToken).toBe('fresh-token');

    mockState.stored.expiresAt = Date.now() - 10_000;
    await expect(
      getValidGoogleAccessToken(
        vi.fn(async () => new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 })),
      ),
    ).rejects.toThrow('Google session expired');
    expect(mockState.stored).toBeNull();
  });
});

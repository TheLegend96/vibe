import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { cancelGoogleOAuth, handleGoogleOAuthCallback, pollGoogleOAuth, startGoogleOAuth } from './googleOAuth.js';
import { parseTasteSeeds } from './homeDiscovery.js';
import {
  configureCoreHooks,
  connectCookieAndSyncProfile,
  type CoreHooks,
  disconnectAuth,
  fetchAlbum,
  fetchArtist,
  fetchAutoBestPart,
  fetchExplore,
  fetchHome,
  fetchLibrarySection,
  fetchLyrics,
  fetchPlaylist,
  fetchSearch,
  fetchSearchSuggestions,
  fetchUpNext,
  resetAuthClients,
  resolveTrackStream,
  setTrackLiked,
  StreamResolutionError,
} from './innertubeClient.js';
import { createIpv4PreferredFetch } from './ipv4Fetch.js';
import type { DesktopUpdaterBridge, UpdateState } from './types.js';
import { checkLatestGitHubRelease } from './updater.js';
import { getAuthState } from './ytAuth.js';

const MEDIA_HOSTS = ['googlevideo.com', 'googleusercontent.com', 'ggpht.com', 'ytimg.com'];

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.json': 'application/json; charset=utf-8',
};

function isAllowedMediaHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return MEDIA_HOSTS.some((suffix) => lower === suffix || lower.endsWith(`.${suffix}`));
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  if (res.headersSent) return;
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return (text ? JSON.parse(text) : {}) as T;
}

async function handleMediaProxy(req: IncomingMessage, res: ServerResponse, urlObj: URL, customFetch?: typeof globalThis.fetch): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': '*',
    });
    res.end();
    return;
  }

  const rawTarget = urlObj.searchParams.get('url');
  let target: URL;
  try {
    if (!rawTarget) throw new Error('Missing url');
    target = new URL(rawTarget);
  } catch {
    sendJson(res, 400, { error: 'Invalid media url' });
    return;
  }

  if (target.protocol !== 'https:' || !isAllowedMediaHost(target.hostname)) {
    sendJson(res, 403, { error: `Disallowed host: ${target.hostname}` });
    return;
  }

  const headers = new Headers();
  headers.set('Accept-Encoding', 'identity');
  for (const key of ['range', 'if-range', 'accept', 'user-agent'] as const) {
    const v = req.headers[key];
    if (v) headers.set(key, Array.isArray(v) ? v.join(', ') : v);
  }
  const streamClient = target.searchParams.get('c') ?? '';
  if (!['VISIONOS', 'ANDROID_VR', 'IOS', 'ANDROID'].includes(streamClient)) {
    headers.set('Origin', 'https://www.youtube.com');
    headers.set('Referer', 'https://www.youtube.com/');
  }

  const controller = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) controller.abort();
  };
  res.on('close', onClose);

  try {
    const fetcher = customFetch ?? globalThis.fetch;
    const upstream = await fetcher(target, {
      method: req.method === 'HEAD' ? 'HEAD' : 'GET',
      headers,
      signal: controller.signal,
    });

    res.statusCode = upstream.status;
    for (const key of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'cache-control'] as const) {
      const val = upstream.headers.get(key);
      if (val) res.setHeader(key, val);
    }
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Expose-Headers', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    if (!upstream.body || req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = Readable.fromWeb(upstream.body as unknown as NodeReadableStream);
    await new Promise<void>((done) => {
      stream.on('error', () => done());
      res.on('error', () => done());
      stream.on('end', () => done());
      stream.pipe(res);
    });
  } catch (err) {
    if (!controller.signal.aborted && !res.writableEnded) {
      sendJson(res, 502, { error: err instanceof Error ? err.message : String(err) });
    }
  } finally {
    res.off('close', onClose);
  }
}

function serveStaticFile(distDir: string, pathname: string, res: ServerResponse): boolean {
  const safePath = normalize(decodeURIComponent(pathname)).replace(/^(\.\.(\/|\\|$))+/, '');
  const candidate = resolve(join(distDir, safePath === '/' ? 'index.html' : safePath));
  if (!candidate.startsWith(resolve(distDir))) return false;

  if (existsSync(candidate) && statSync(candidate).isFile()) {
    const ext = extname(candidate).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_BY_EXT[ext] ?? 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    });
    res.end(readFileSync(candidate));
    return true;
  }

  // SPA fallback for client routes
  if (!extname(pathname)) {
    const index = join(distDir, 'index.html');
    if (existsSync(index)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(readFileSync(index));
      return true;
    }
  }
  return false;
}

export interface ServerOptions extends CoreHooks {
  port?: number;
  host?: string;
  distDir?: string;
  appVersion?: string;
  onAuthComplete?: () => void;
  updater?: DesktopUpdaterBridge;
}

function readPackageVersion(): string {
  try {
    const pkgUrl = new URL('../package.json', import.meta.url);
    const parsed = JSON.parse(readFileSync(pkgUrl, 'utf8')) as { version?: string };
    if (parsed.version) return parsed.version;
  } catch {
    // Bundled builds pass explicit appVersion.
  }
  return '2.9.0';
}

function createFallbackUpdater(currentVersion: string, fetcher?: typeof globalThis.fetch): DesktopUpdaterBridge {
  let state: UpdateState = {
    currentVersion,
    supported: false,
    supportReason: 'In-app update installation requires packaged Vibe.app.',
    status: 'idle',
    update: null,
  };
  return {
    getState: () => state,
    checkForUpdates: async () => {
      state = { ...state, status: 'checking', error: undefined };
      try {
        const res = await checkLatestGitHubRelease({ currentVersion, arch: process.arch, fetch: fetcher });
        state = {
          ...state,
          status: res.available && res.latest ? 'available' : 'up-to-date',
          checkedAt: res.checkedAt,
          update: res.latest,
          totalBytes: res.latest?.sizeBytes,
          error: undefined,
        };
      } catch (err) {
        state = {
          ...state,
          status: 'error',
          error: err instanceof Error ? err.message : 'Unable to check for updates.',
        };
      }
      return state;
    },
    downloadUpdate: async () => ({
      ...state,
      status: 'error',
      error: state.supportReason,
    }),
    cancelDownload: () => state,
    installUpdate: async () => ({ ok: false, error: state.supportReason }),
  };
}

export async function startServer(options: ServerOptions = {}): Promise<{ server: Server; url: string }> {
  const upstreamFetch = createIpv4PreferredFetch(options.fetch ?? globalThis.fetch);
  configureCoreHooks({
    fetch: upstreamFetch,
    ...(options.poTokenProvider && { poTokenProvider: options.poTokenProvider }),
  });

  const host = options.host ?? '127.0.0.1';
  const port = options.port ?? 5175;
  const distDir = options.distDir;
  const currentVersion = options.appVersion ?? readPackageVersion();
  const updater = options.updater ?? createFallbackUpdater(currentVersion, upstreamFetch);
  let resolvedPort = port;

  const server = createServer(async (req, res) => {
    const reqUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? `${host}:${port}`}`);
    const path = reqUrl.pathname;
    const loopbackOrigin = `http://127.0.0.1:${resolvedPort}`;

    try {
      if (path === '/proxy/stream') {
        await handleMediaProxy(req, res, reqUrl, upstreamFetch);
        return;
      }

      if (path === '/api/health' && req.method === 'GET') {
        sendJson(res, 200, { ok: true, name: 'vibe', version: currentVersion });
        return;
      }

      if (path === '/api/updates/status' && req.method === 'GET') {
        sendJson(res, 200, updater.getState());
        return;
      }

      if (path === '/api/updates/check' && req.method === 'POST') {
        sendJson(res, 200, await updater.checkForUpdates());
        return;
      }

      if (path === '/api/updates/download' && req.method === 'POST') {
        void updater.downloadUpdate();
        sendJson(res, 200, updater.getState());
        return;
      }

      if (path === '/api/updates/cancel' && req.method === 'POST') {
        sendJson(res, 200, updater.cancelDownload());
        return;
      }

      if (path === '/api/updates/install' && req.method === 'POST') {
        sendJson(res, 200, await updater.installUpdate());
        return;
      }

      if (path === '/api/updates/move-to-applications' && req.method === 'POST') {
        const moved = (await updater.moveToApplications?.()) ?? false;
        sendJson(res, 200, { moved });
        return;
      }

      if (path === '/api/auth/status' && req.method === 'GET') {
        sendJson(res, 200, getAuthState());
        return;
      }

      if (path === '/api/auth/google/start' && req.method === 'POST') {
        sendJson(res, 200, startGoogleOAuth({ origin: loopbackOrigin }));
        return;
      }

      if (path === '/api/auth/google/callback' && req.method === 'GET') {
        const result = await handleGoogleOAuthCallback(
          {
            code: reqUrl.searchParams.get('code') ?? undefined,
            state: reqUrl.searchParams.get('state') ?? undefined,
            error: reqUrl.searchParams.get('error') ?? undefined,
            errorDescription: reqUrl.searchParams.get('error_description') ?? undefined,
          },
          upstreamFetch,
        );
        if (result.ok) {
          resetAuthClients();
          options.onAuthComplete?.();
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(result.html);
        return;
      }

      if (path === '/api/auth/google/poll' && req.method === 'GET') {
        const state = reqUrl.searchParams.get('state') ?? '';
        sendJson(res, 200, pollGoogleOAuth(state));
        return;
      }

      if (path === '/api/auth/google/cancel' && req.method === 'POST') {
        const body = await readJsonBody<{ state?: string }>(req);
        cancelGoogleOAuth(body.state);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (path === '/api/auth/cookie' && req.method === 'POST') {
        const body = await readJsonBody<{ cookie?: string }>(req);
        const state = await connectCookieAndSyncProfile(body.cookie ?? '');
        sendJson(res, 200, state);
        return;
      }

      if ((path === '/api/auth/session' || path === '/api/auth/cookie') && req.method === 'DELETE') {
        sendJson(res, 200, await disconnectAuth());
        return;
      }

      if (path === '/api/music/home' && req.method === 'GET') {
        const mood = reqUrl.searchParams.get('mood') ?? 'all';
        const cursor = Number(reqUrl.searchParams.get('cursor') ?? '0') || 0;
        const seeds = parseTasteSeeds(reqUrl.searchParams.get('seeds'));
        const hourParam = reqUrl.searchParams.get('hour');
        const hour = hourParam !== null && Number.isFinite(Number(hourParam)) ? Number(hourParam) : undefined;
        const sessionKey = reqUrl.searchParams.get('session') ?? 'default';
        sendJson(res, 200, await fetchHome({ mood, cursor, seeds, hour, sessionKey }));
        return;
      }

      if (path === '/api/music/explore' && req.method === 'GET') {
        const regionParam = new URL(req.url ?? '/', 'http://127.0.0.1').searchParams.get('region');
        const region = regionParam === 'india' || regionParam === 'usa' ? regionParam : 'worldwide';
        sendJson(res, 200, await fetchExplore(region));
        return;
      }

      if (path === '/api/music/search' && req.method === 'GET') {
        const q = reqUrl.searchParams.get('q') ?? '';
        sendJson(res, 200, await fetchSearch(q));
        return;
      }

      if (path === '/api/music/suggest' && req.method === 'GET') {
        const q = reqUrl.searchParams.get('q') ?? '';
        sendJson(res, 200, { suggestions: await fetchSearchSuggestions(q) });
        return;
      }

      if (path.startsWith('/api/music/artist/') && req.method === 'GET') {
        const id = decodeURIComponent(path.slice('/api/music/artist/'.length));
        sendJson(res, 200, await fetchArtist(id));
        return;
      }

      if (path.startsWith('/api/music/album/') && req.method === 'GET') {
        const id = decodeURIComponent(path.slice('/api/music/album/'.length));
        sendJson(res, 200, await fetchAlbum(id));
        return;
      }

      if (path.startsWith('/api/music/playlist/') && req.method === 'GET') {
        const id = decodeURIComponent(path.slice('/api/music/playlist/'.length));
        sendJson(res, 200, await fetchPlaylist(id));
        return;
      }

      if (path.startsWith('/api/music/upnext/') && req.method === 'GET') {
        const id = decodeURIComponent(path.slice('/api/music/upnext/'.length));
        sendJson(res, 200, { items: await fetchUpNext(id) });
        return;
      }

      if (path === '/api/music/library' && req.method === 'GET') {
        const section = (reqUrl.searchParams.get('section') ?? 'playlists') as 'liked' | 'history' | 'playlists';
        sendJson(res, 200, { items: await fetchLibrarySection(section) });
        return;
      }

      if (path === '/api/music/like' && req.method === 'POST') {
        const body = await readJsonBody<{ videoId: string; liked: boolean }>(req);
        await setTrackLiked(body.videoId, body.liked);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (path === '/api/music/lyrics' && req.method === 'GET') {
        const videoId = reqUrl.searchParams.get('videoId') ?? '';
        const title = reqUrl.searchParams.get('title') ?? '';
        const artist = reqUrl.searchParams.get('artist') ?? '';
        const duration = Number(reqUrl.searchParams.get('duration') ?? '0') || undefined;
        sendJson(res, 200, await fetchLyrics({ videoId, title, artist, durationSec: duration }));
        return;
      }

      if (path === '/api/music/best-part' && req.method === 'GET') {
        const videoId = reqUrl.searchParams.get('videoId') ?? '';
        const title = reqUrl.searchParams.get('title') ?? '';
        const artist = reqUrl.searchParams.get('artist') ?? '';
        const duration = Number(reqUrl.searchParams.get('duration') ?? '0') || undefined;
        const bestPart = videoId ? await fetchAutoBestPart({ videoId, title, artist, durationSec: duration }) : null;
        sendJson(res, 200, { bestPart });
        return;
      }

      if (path === '/api/music/stream' && req.method === 'GET') {
        const videoId = reqUrl.searchParams.get('videoId') ?? '';
        const includeVideo = reqUrl.searchParams.get('video') === '1';
        if (!videoId) {
          sendJson(res, 400, { error: 'Missing videoId', code: 'unavailable' });
          return;
        }
        sendJson(res, 200, await resolveTrackStream(videoId, includeVideo));
        return;
      }

      if (distDir && serveStaticFile(distDir, path, res)) {
        return;
      }

      sendJson(res, 404, { error: `Not found: ${path}` });
    } catch (err) {
      if (err instanceof StreamResolutionError) {
        sendJson(res, 422, { error: err.message, code: err.code });
        return;
      }
      if (err instanceof Error && err.name === 'AuthValidationError') {
        sendJson(res, 400, { error: err.message, code: 'AUTH_INVALID' });
        return;
      }
      sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
    }
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(port, host, () => resolveListen());
  });

  const addr = server.address();
  resolvedPort = typeof addr === 'object' && addr ? addr.port : port;
  return { server, url: `http://${host}:${resolvedPort}` };
}

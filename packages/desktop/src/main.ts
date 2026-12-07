import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, ipcMain, Menu, nativeTheme, session, shell, type MenuItemConstructorOptions } from 'electron';
import { startServer } from '@vibe/core';

const here = dirname(fileURLToPath(import.meta.url));
const PREFERRED_PORTS = [17419, 17420, 17421, 17422, 0] as const;
const YT_AUTH_PARTITION = 'persist:vibe-yt-auth';
const YT_MUSIC_URL = 'https://music.youtube.com/';
const YT_LOGIN_URL =
  'https://accounts.google.com/ServiceLogin?service=youtube&passive=true&continue=https%3A%2F%2Fmusic.youtube.com%2F';

const SIGNING_COOKIE_NAMES = new Set(['SAPISID', '__Secure-3PAPISID', '__Secure-1PAPISID']);
const SESSION_COOKIE_NAMES = new Set(['SID', '__Secure-3PSID', '__Secure-1PSID', 'HSID', 'SSID']);

let mainWindow: BrowserWindow | null = null;
let bgWindow: BrowserWindow | null = null;
let loginWindow: BrowserWindow | null = null;
let serverHandle: { server: Server; url: string } | null = null;
let isQuitting = false;

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setName('Vibe');

function sanitizeUserAgent(raw: string): string {
  return raw.replace(/\s+(?:Electron|Vibe)\/\S+/g, '');
}

/**
 * Stateless Chromium-backed `fetch` preserving TLS / HTTP2 profiles and avoiding
 * Node's >16 KB response header overflow limit on YouTube InnerTube endpoints.
 */
function createDesktopFetch(): typeof globalThis.fetch {
  const upstreamSession = session.fromPartition('vibe-upstream');
  upstreamSession.webRequest.onHeadersReceived((details, callback) => {
    const responseHeaders = { ...details.responseHeaders };
    for (const key of Object.keys(responseHeaders)) {
      if (key.toLowerCase() === 'set-cookie') delete responseHeaders[key];
    }
    callback({ responseHeaders });
  });

  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const req = input instanceof Request ? input : null;
    const method = (init?.method ?? req?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init?.headers ?? req?.headers);

    if (url.includes('/youtubei/') && /youtube\.com$/i.test(new URL(url).hostname)) {
      const origin = new URL(url).hostname === 'music.youtube.com' ? 'https://music.youtube.com' : 'https://www.youtube.com';
      if (!headers.has('Origin')) headers.set('Origin', origin);
      if (!headers.has('Referer')) headers.set('Referer', `${origin}/`);
      if (!headers.has('X-Origin')) headers.set('X-Origin', origin);
    }

    let body: string | Uint8Array<ArrayBuffer> | undefined;
    const rawBody = init?.body;
    if (rawBody === undefined && req && method !== 'GET' && method !== 'HEAD') {
      body = new Uint8Array(await req.arrayBuffer());
    } else if (typeof rawBody === 'string') {
      body = rawBody;
    } else if (rawBody instanceof ArrayBuffer) {
      body = new Uint8Array(rawBody);
    } else if (ArrayBuffer.isView(rawBody)) {
      body = Uint8Array.from(new Uint8Array(rawBody.buffer, rawBody.byteOffset, rawBody.byteLength));
    }

    const res = await upstreamSession.fetch(url, {
      method,
      headers: Object.fromEntries(headers.entries()),
      ...(body !== undefined ? { body } : {}),
    });

    const outHeaders = new Headers(res.headers);
    outHeaders.delete('set-cookie');
    const wrapped = new Response(res.body, { status: res.status, statusText: res.statusText, headers: outHeaders });
    if (!wrapped.url) {
      Object.defineProperty(wrapped, 'url', { value: res.url || url });
    }
    return wrapped;
  };
}

/**
 * Hidden Chromium window on `https://www.youtube.com/robots.txt` to mint WebPO
 * BotGuard integrity tokens when anonymous player streams require attestation.
 */
async function mintBotguardToken(binding: string): Promise<string | undefined> {
  try {
    if (!bgWindow || bgWindow.isDestroyed()) {
      const ses = session.fromPartition('vibe-botguard');
      bgWindow = new BrowserWindow({
        show: false,
        webPreferences: { session: ses, contextIsolation: true, nodeIntegration: false },
      });
      await bgWindow.loadURL('https://www.youtube.com/robots.txt');
      const bundle = readFileSync(join(here, 'botguard-sandbox.js'), 'utf8');
      await bgWindow.webContents.executeJavaScript(bundle);
    }
    return await bgWindow.webContents.executeJavaScript(`window.__vibeMintWebPo(${JSON.stringify(binding)})`);
  } catch {
    return undefined;
  }
}

async function startLocalBackend() {
  const distDir = app.isPackaged ? join(process.resourcesPath, 'app-dist') : resolve(here, '..', 'app-dist');
  const desktopFetch = createDesktopFetch();

  for (const port of PREFERRED_PORTS) {
    try {
      return await startServer({
        host: '127.0.0.1',
        port,
        distDir,
        fetch: desktopFetch,
        poTokenProvider: mintBotguardToken,
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'EADDRINUSE' && port !== 0) continue;
      throw error;
    }
  }
  throw new Error('Could not bind local Vibe backend port');
}

async function runYouTubeSignIn(): Promise<{ ok: true; cookie: string } | { ok: false; cancelled?: boolean; error?: string }> {
  if (loginWindow && !loginWindow.isDestroyed()) {
    loginWindow.focus();
    return { ok: false, error: 'Sign-in window is already open' };
  }

  const authSession = session.fromPartition(YT_AUTH_PARTITION);
  authSession.setUserAgent(sanitizeUserAgent(authSession.getUserAgent()));

  return new Promise((resolveResult) => {
    let settled = false;
    const finish = (result: { ok: true; cookie: string } | { ok: false; cancelled?: boolean; error?: string }) => {
      if (settled) return;
      settled = true;
      if (win && !win.isDestroyed()) win.close();
      loginWindow = null;
      resolveResult(result);
    };

    const win = new BrowserWindow({
      width: 480,
      height: 680,
      title: 'Sign in to YouTube Music',
      backgroundColor: '#0d0c11',
      ...(mainWindow && { parent: mainWindow, modal: true }),
      webPreferences: {
        session: authSession,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    loginWindow = win;

    const tryCaptureCookies = async () => {
      if (settled) return;
      const cookies = await authSession.cookies.get({ url: YT_MUSIC_URL });
      const hasSigning = cookies.some((c) => SIGNING_COOKIE_NAMES.has(c.name));
      const hasSession = cookies.some((c) => SESSION_COOKIE_NAMES.has(c.name));
      if (!hasSigning || !hasSession) return;

      const byName = new Map<string, string>();
      for (const c of cookies) byName.set(c.name, c.value);
      const header = [...byName.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
      finish({ ok: true, cookie: header });
    };

    win.webContents.on('did-navigate', (_e, targetUrl) => {
      if (targetUrl.startsWith(YT_MUSIC_URL)) {
        void tryCaptureCookies();
      }
    });

    win.webContents.on('did-finish-load', () => {
      if (win.webContents.getURL().startsWith(YT_MUSIC_URL)) {
        void tryCaptureCookies();
      }
    });

    win.on('closed', () => finish({ ok: false, cancelled: true }));
    void win.loadURL(YT_LOGIN_URL);
  });
}

function buildAppMenu(): void {
  const isMac = process.platform === 'darwin';
  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const },
              { type: 'separator' as const },
              { role: 'services' as const },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const },
            ],
          },
        ]
      : []),
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createMainWindow(appUrl: string): void {
  nativeTheme.themeSource = 'dark';
  const win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 780,
    minHeight: 540,
    title: 'Vibe',
    backgroundColor: '#0d0c11',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 20, y: 18 },
    webPreferences: {
      preload: join(here, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  mainWindow = win;

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Hiding instead of closing on macOS keeps audio playing from the Dock until Cmd+Q.
  win.on('close', (event) => {
    if (process.platform === 'darwin' && !isQuitting) {
      event.preventDefault();
      win.hide();
    }
  });

  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  void win.loadURL(appUrl);
}

app.whenReady().then(async () => {
  buildAppMenu();

  ipcMain.handle('vibe:yt-sign-in', () => runYouTubeSignIn());
  ipcMain.handle('vibe:yt-sign-out', async () => {
    await session.fromPartition(YT_AUTH_PARTITION).clearStorageData({ storages: ['cookies'] });
  });

  serverHandle = await startLocalBackend();
  createMainWindow(serverHandle.url);

  app.on('activate', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    } else if (serverHandle) {
      createMainWindow(serverHandle.url);
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
  if (bgWindow && !bgWindow.isDestroyed()) bgWindow.destroy();
  serverHandle?.server.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

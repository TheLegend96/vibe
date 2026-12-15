import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, clipboard, ipcMain, Menu, nativeTheme, session, shell, type MenuItemConstructorOptions } from 'electron';
import { startServer, type DesktopUpdaterBridge } from '@vibe/core';
import { createDesktopUpdater } from './otaUpdater.js';

const here = dirname(fileURLToPath(import.meta.url));
const PREFERRED_PORTS = [17419, 17420, 17421, 17422, 0] as const;
const YT_MUSIC_URL = 'https://music.youtube.com/';

let mainWindow: BrowserWindow | null = null;
let bgWindow: BrowserWindow | null = null;
let serverHandle: { server: Server; url: string } | null = null;
let desktopUpdater: DesktopUpdaterBridge | null = null;
let isQuitting = false;

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setName('Vibe');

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

  desktopUpdater = createDesktopUpdater({
    beforeQuitForUpdate: () => {
      isQuitting = true;
    },
    onStateChange: (nextState) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('vibe:update-state', nextState);
      }
    },
  });

  for (const port of PREFERRED_PORTS) {
    try {
      return await startServer({
        host: '127.0.0.1',
        port,
        distDir,
        appVersion: app.getVersion(),
        updater: desktopUpdater,
        fetch: desktopFetch,
        poTokenProvider: mintBotguardToken,
        onAuthComplete: () => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.show();
            mainWindow.focus();
          }
        },
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'EADDRINUSE' && port !== 0) continue;
      throw error;
    }
  }
  throw new Error('Could not bind local Vibe backend port');
}

function buildAppMenu(): void {
  const isMac = process.platform === 'darwin';
  const checkUpdatesItem: MenuItemConstructorOptions = {
    label: 'Check for Updates…',
    click: () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.send('vibe:open-updates');
      }
      void desktopUpdater?.checkForUpdates();
    },
  };
  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const },
              checkUpdatesItem,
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
  const isMac = process.platform === 'darwin';
  const win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 780,
    minHeight: 540,
    title: 'VYBE Music',
    icon: resolve(here, '../build/icon.png'),
    backgroundColor: '#0a0a0c',
    ...(isMac
      ? {
          titleBarStyle: 'hiddenInset' as const,
          trafficLightPosition: { x: 20, y: 18 },
        }
      : {
          titleBarStyle: 'hidden' as const,
          titleBarOverlay: {
            color: '#0a0a0c',
            symbolColor: '#f5f5f7',
            height: 44,
          },
        }),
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
  if (!app.isPackaged && process.platform === 'darwin') {
    try {
      app.dock?.setIcon(resolve(here, '../build/icon.png'));
    } catch {
      // Packaged builds load build/icon.icns automatically.
    }
  }
  buildAppMenu();

  ipcMain.handle('vibe:open-external', (_event, rawUrl: string) => {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
      throw new Error('Only HTTPS URLs can be opened externally');
    }
    return shell.openExternal(parsed.toString());
  });
  ipcMain.handle('vibe:open-yt-music', () => shell.openExternal(YT_MUSIC_URL));
  ipcMain.handle('vibe:read-clipboard', () => clipboard.readText());

  serverHandle = await startLocalBackend();
  createMainWindow(serverHandle.url);

  setTimeout(() => {
    void desktopUpdater?.checkForUpdates();
  }, 4000);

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

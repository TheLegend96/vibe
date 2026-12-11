import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, constants, createWriteStream, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { checkLatestGitHubRelease, type DesktopUpdaterBridge, type UpdateState } from '@vibe/core';
import { app } from 'electron';

const execFileAsync = promisify(execFile);

function resolveAppBundlePath(execPath: string): string | null {
  let cursor = resolve(execPath);
  for (let i = 0; i < 6; i++) {
    if (cursor.endsWith('.app') && existsSync(join(cursor, 'Contents', 'Info.plist'))) {
      return cursor;
    }
    const parent = dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  return null;
}

function getInstallCapabilities(): {
  supported: boolean;
  supportReason?: string;
  needsApplicationsMove: boolean;
  bundlePath: string | null;
} {
  if (process.platform !== 'darwin') {
    return {
      supported: false,
      supportReason: 'Automatic in-app install is available on macOS packaged builds.',
      needsApplicationsMove: false,
      bundlePath: null,
    };
  }
  if (!app.isPackaged) {
    return {
      supported: false,
      supportReason: 'Running from source in dev mode. Release DMG builds install updates automatically.',
      needsApplicationsMove: false,
      bundlePath: null,
    };
  }

  const bundlePath = resolveAppBundlePath(process.execPath);
  if (!bundlePath) {
    return {
      supported: false,
      supportReason: 'Could not locate the Vibe.app bundle path.',
      needsApplicationsMove: false,
      bundlePath: null,
    };
  }

  const translocated = bundlePath.includes('/AppTranslocation/') || bundlePath.startsWith('/Volumes/');
  const inApps = typeof app.isInApplicationsFolder === 'function' ? app.isInApplicationsFolder() : true;
  if (translocated || !inApps) {
    return {
      supported: false,
      supportReason: 'Move Vibe to Applications to enable automatic in-app updates.',
      needsApplicationsMove: !bundlePath.startsWith('/Applications/'),
      bundlePath,
    };
  }

  try {
    accessSync(dirname(bundlePath), constants.W_OK);
  } catch {
    return {
      supported: false,
      supportReason: 'Write access to Applications is required for automatic install.',
      needsApplicationsMove: false,
      bundlePath,
    };
  }

  return {
    supported: true,
    needsApplicationsMove: false,
    bundlePath,
  };
}

export function createDesktopUpdater(options: {
  beforeQuitForUpdate: () => void;
  onStateChange?: (state: UpdateState) => void;
}): DesktopUpdaterBridge {
  const caps = getInstallCapabilities();
  const currentVersion = app.getVersion();

  let state: UpdateState = {
    currentVersion,
    supported: caps.supported,
    ...(caps.supportReason ? { supportReason: caps.supportReason } : {}),
    needsApplicationsMove: caps.needsApplicationsMove,
    status: 'idle',
    update: null,
  };

  let downloadController: AbortController | null = null;
  let stagingRoot: string | null = null;
  let stagedAppPath: string | null = null;
  let inFlightCheck: Promise<UpdateState> | null = null;

  const setState = (patch: Partial<UpdateState>) => {
    state = { ...state, ...patch };
    options.onStateChange?.(state);
    return state;
  };

  const cleanupStaging = () => {
    if (stagingRoot) {
      try {
        rmSync(stagingRoot, { recursive: true, force: true });
      } catch {
        // Ignore cleanup failures in temp directory.
      }
    }
    stagingRoot = null;
    stagedAppPath = null;
  };

  const checkForUpdates = async (): Promise<UpdateState> => {
    if (state.status === 'downloading' || state.status === 'verifying' || state.status === 'ready') {
      return state;
    }
    if (inFlightCheck) return inFlightCheck;

    inFlightCheck = (async () => {
      setState({ status: 'checking', error: undefined });
      try {
        const res = await checkLatestGitHubRelease({ currentVersion, arch: process.arch });
        if (res.available && res.latest) {
          return setState({
            status: 'available',
            checkedAt: res.checkedAt,
            update: res.latest,
            progress: undefined,
            downloadedBytes: undefined,
            totalBytes: res.latest.sizeBytes,
            error: undefined,
          });
        }
        return setState({
          status: 'up-to-date',
          checkedAt: res.checkedAt,
          update: res.latest,
          progress: undefined,
          error: undefined,
        });
      } catch (err) {
        return setState({
          status: 'error',
          error: err instanceof Error ? err.message : 'Unable to check for updates.',
        });
      }
    })().finally(() => {
      inFlightCheck = null;
    });

    return inFlightCheck;
  };

  const downloadUpdate = async (): Promise<UpdateState> => {
    if (state.status === 'downloading' || state.status === 'verifying' || state.status === 'ready') {
      return state;
    }

    if (!state.update || state.status === 'idle' || state.status === 'error') {
      setState({ status: 'checking', error: undefined });
      await checkForUpdates();
    }

    const release = state.update;
    if (!release?.downloadUrl) {
      return setState({
        status: 'error',
        error: 'No downloadable macOS update package was found in the latest release.',
      });
    }

    const liveCaps = getInstallCapabilities();
    if (!liveCaps.supported || !liveCaps.bundlePath) {
      return setState({
        supported: liveCaps.supported,
        supportReason: liveCaps.supportReason,
        needsApplicationsMove: liveCaps.needsApplicationsMove,
        status: 'error',
        error: liveCaps.supportReason || 'Automatic updates are unavailable in this environment.',
      });
    }

    cleanupStaging();
    stagingRoot = join(app.getPath('temp'), `vibe-ota-${release.version}-${Date.now()}`);
    mkdirSync(stagingRoot, { recursive: true });
    const zipPath = join(stagingRoot, 'update.zip');
    const extractDir = join(stagingRoot, 'extracted');
    mkdirSync(extractDir, { recursive: true });

    downloadController = new AbortController();
    const signal = downloadController.signal;
    const totalExpected = release.sizeBytes ?? 0;

    setState({
      status: 'downloading',
      progress: 0,
      downloadedBytes: 0,
      totalBytes: totalExpected || undefined,
      error: undefined,
    });

    try {
      const response = await fetch(release.downloadUrl, {
        headers: { 'User-Agent': `Vibe/${currentVersion}` },
        signal,
      });
      if (!response.ok || !response.body) {
        throw new Error(`Download failed (HTTP ${response.status})`);
      }

      const contentLen = Number(response.headers.get('content-length') ?? 0) || totalExpected;
      if (contentLen) setState({ totalBytes: contentLen });

      const hasher = createHash('sha256');
      const out = createWriteStream(zipPath);
      const reader = response.body.getReader();
      let received = 0;
      let lastReportAt = 0;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            received += value.byteLength;
            hasher.update(value);
            await new Promise<void>((resolveWrite, rejectWrite) => {
              const ok = out.write(value, (err) => (err ? rejectWrite(err) : resolveWrite()));
              if (!ok) {
                out.once('drain', resolveWrite);
              }
            }).catch((err) => {
              throw err;
            });

            const now = Date.now();
            if (now - lastReportAt >= 120) {
              lastReportAt = now;
              const pct = contentLen ? Math.min(99, Math.round((received / contentLen) * 100)) : undefined;
              setState({
                downloadedBytes: received,
                ...(pct !== undefined ? { progress: pct } : {}),
              });
            }
          }
        }
        await new Promise<void>((resolveEnd, rejectEnd) => {
          out.on('error', rejectEnd);
          out.end(() => resolveEnd());
        });
      } catch (streamErr) {
        out.destroy();
        throw streamErr;
      }

      setState({
        status: 'verifying',
        downloadedBytes: received,
        totalBytes: contentLen || received,
        progress: 100,
      });

      if (release.sha256) {
        const digest = hasher.digest('hex').toLowerCase();
        if (digest !== release.sha256) {
          throw new Error('Downloaded update checksum verification failed.');
        }
      }

      await execFileAsync('/usr/bin/ditto', ['-x', '-k', zipPath, extractDir]);
      rmSync(zipPath, { force: true });

      const entries = readdirSync(extractDir);
      const appEntry = entries.find((e) => e.endsWith('.app'));
      if (!appEntry) {
        throw new Error('Update archive does not contain Vibe.app.');
      }

      const candidateApp = join(extractDir, appEntry);
      const plistPath = join(candidateApp, 'Contents', 'Info.plist');
      const executablePath = join(candidateApp, 'Contents', 'MacOS', 'Vibe');
      if (!existsSync(plistPath) || !existsSync(executablePath)) {
        throw new Error('Update package is missing required Vibe.app contents.');
      }

      const { stdout: bundleIdOut } = await execFileAsync('/usr/bin/plutil', [
        '-extract',
        'CFBundleIdentifier',
        'raw',
        plistPath,
      ]);
      if (bundleIdOut.trim() !== 'app.vibe.music') {
        throw new Error('Update bundle identifier mismatch.');
      }

      stagedAppPath = candidateApp;
      return setState({
        status: 'ready',
        progress: 100,
        error: undefined,
      });
    } catch (err) {
      const aborted = signal.aborted;
      cleanupStaging();
      if (aborted) {
        return setState({
          status: state.update ? 'available' : 'idle',
          progress: undefined,
          downloadedBytes: undefined,
          error: undefined,
        });
      }
      return setState({
        status: 'error',
        progress: undefined,
        error: err instanceof Error ? err.message : 'Failed to prepare update.',
      });
    } finally {
      downloadController = null;
    }
  };

  const cancelDownload = (): UpdateState => {
    downloadController?.abort();
    downloadController = null;
    cleanupStaging();
    return setState({
      status: state.update ? 'available' : 'idle',
      progress: undefined,
      downloadedBytes: undefined,
      error: undefined,
    });
  };

  const installUpdate = async (): Promise<{ ok: boolean; error?: string }> => {
    if (state.status !== 'ready' || !stagedAppPath || !stagingRoot) {
      return { ok: false, error: 'No downloaded update is ready to install.' };
    }

    const liveCaps = getInstallCapabilities();
    if (!liveCaps.supported || !liveCaps.bundlePath) {
      return { ok: false, error: liveCaps.supportReason || 'Cannot install update in this environment.' };
    }

    const targetApp = liveCaps.bundlePath;
    setState({ status: 'installing', error: undefined });

    const swapScript = `
      PID="$1"
      STAGED_APP="$2"
      TARGET_APP="$3"
      STAGING_ROOT="$4"
      BACKUP_APP="$STAGING_ROOT/Vibe-previous.app"

      i=0
      while kill -0 "$PID" 2>/dev/null && [ "$i" -lt 200 ]; do
        sleep 0.1
        i=$((i + 1))
      done

      if [ ! -d "$STAGED_APP" ]; then
        exit 1
      fi

      if [ -e "$TARGET_APP" ]; then
        rm -rf "$BACKUP_APP"
        if ! mv "$TARGET_APP" "$BACKUP_APP"; then
          exit 1
        fi
      fi

      if ! mv "$STAGED_APP" "$TARGET_APP"; then
        if [ -d "$BACKUP_APP" ]; then
          mv "$BACKUP_APP" "$TARGET_APP"
        fi
        exit 1
      fi

      rm -rf "$STAGING_ROOT"
      open "$TARGET_APP"
    `;

    try {
      const child = spawn(
        '/bin/sh',
        ['-c', swapScript, 'vibe-ota-swap', String(process.pid), stagedAppPath, targetApp, stagingRoot],
        {
          detached: true,
          stdio: 'ignore',
        },
      );
      child.unref();

      options.beforeQuitForUpdate();
      setTimeout(() => {
        app.quit();
      }, 120);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to launch update installer.';
      setState({ status: 'error', error: msg });
      return { ok: false, error: msg };
    }
  };

  return {
    getState: () => state,
    checkForUpdates,
    downloadUpdate,
    cancelDownload,
    installUpdate,
    moveToApplications: async () => {
      if (process.platform !== 'darwin' || typeof app.moveToApplicationsFolder !== 'function') return false;
      return app.moveToApplicationsFolder();
    },
  };
}

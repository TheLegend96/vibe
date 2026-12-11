import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowUpCircle, Check, Download, ExternalLink, FolderInput, Loader2, RefreshCw, RotateCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Modal } from '@/components/Modal';
import { api, formatBytes, isDesktopApp } from '@/lib/api';
import { usePlayerStore } from '@/state/store';
import type { UpdateState } from '@/types';

const ACTIVE_PHASES = new Set<UpdateState['status']>(['checking', 'downloading', 'verifying', 'installing']);

export function useUpdateStatus() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['updates', 'status'],
    queryFn: ({ signal }) => api.updatesStatus(signal),
    staleTime: 30_000,
    refetchInterval: (q) => (q.state.data && ACTIVE_PHASES.has(q.state.data.status) ? 450 : false),
  });

  useEffect(() => {
    const bridge = typeof window !== 'undefined' ? window.vibeDesktop : undefined;
    if (!bridge?.onUpdateState) return;
    return bridge.onUpdateState((next) => {
      queryClient.setQueryData(['updates', 'status'], next);
    });
  }, [queryClient]);

  return query;
}

function formatCheckedAt(ts?: number): string {
  if (!ts) return 'Check GitHub Releases for newer builds';
  const diffMin = Math.floor((Date.now() - ts) / 60_000);
  if (diffMin < 1) return 'Up to date · Checked just now';
  if (diffMin < 60) return `Up to date · Checked ${diffMin}m ago`;
  return `Up to date · Checked at ${new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

export function UpdatePanel({ inModal = false }: { inModal?: boolean }) {
  const queryClient = useQueryClient();
  const { data } = useUpdateStatus();
  const [notesOpen, setNotesOpen] = useState(inModal);
  const [localError, setLocalError] = useState<string | null>(null);

  const openExternal = async (url: string) => {
    const desktop = isDesktopApp();
    if (desktop && window.vibeDesktop?.openExternal) {
      await window.vibeDesktop.openExternal(url);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const setStatus = (next: UpdateState) => {
    setLocalError(null);
    queryClient.setQueryData(['updates', 'status'], next);
  };

  const checkMut = useMutation({
    mutationFn: () => api.checkForUpdates(),
    onSuccess: setStatus,
    onError: (err) => setLocalError(err instanceof Error ? err.message : 'Unable to check for updates.'),
  });

  const downloadMut = useMutation({
    mutationFn: () => api.downloadUpdate(),
    onSuccess: setStatus,
    onError: (err) => setLocalError(err instanceof Error ? err.message : 'Unable to start download.'),
  });

  const cancelMut = useMutation({
    mutationFn: () => api.cancelUpdateDownload(),
    onSuccess: setStatus,
  });

  const installMut = useMutation({
    mutationFn: () => api.installUpdate(),
    onSuccess: (res) => {
      if (!res.ok && res.error) setLocalError(res.error);
    },
    onError: (err) => setLocalError(err instanceof Error ? err.message : 'Unable to install update.'),
  });

  const moveMut = useMutation({
    mutationFn: () => api.moveToApplications(),
    onError: (err) => setLocalError(err instanceof Error ? err.message : 'Unable to move Vibe to Applications.'),
  });

  const status = data?.status ?? 'idle';
  const currentVersion = data?.currentVersion ?? '2.2.0';
  const latest = data?.update;
  const errorText = localError ?? data?.error;

  const isChecking = checkMut.isPending || status === 'checking';
  const isDownloading = status === 'downloading';
  const isVerifying = status === 'verifying';
  const isInstalling = installMut.isPending || status === 'installing';
  const isReady = status === 'ready';
  const hasUpdate = Boolean(
    latest && (status === 'available' || status === 'downloading' || status === 'verifying' || status === 'ready' || status === 'installing'),
  );

  const sizeLabel = formatBytes(data?.totalBytes ?? latest?.sizeBytes);
  const downloadedLabel = formatBytes(data?.downloadedBytes);
  const pct = typeof data?.progress === 'number' ? data.progress : 0;

  let title = `Vibe ${currentVersion}`;
  let subtitle = formatCheckedAt(data?.checkedAt);

  if (isChecking) {
    subtitle = 'Checking GitHub Releases…';
  } else if (isDownloading && latest) {
    title = `Downloading Vibe ${latest.version}`;
    subtitle =
      downloadedLabel && sizeLabel
        ? `${downloadedLabel} of ${sizeLabel} · ${pct}%`
        : sizeLabel
          ? `Preparing ${sizeLabel}…`
          : 'Downloading update…';
  } else if (isVerifying && latest) {
    title = `Verifying Vibe ${latest.version}`;
    subtitle = 'Checking archive integrity…';
  } else if (isInstalling && latest) {
    title = `Installing Vibe ${latest.version}`;
    subtitle = 'Restarting Vibe…';
  } else if (isReady && latest) {
    title = `Vibe ${latest.version} is ready`;
    subtitle = 'Restart to finish installing the update.';
  } else if (hasUpdate && latest) {
    title = `Vibe ${latest.version} available`;
    subtitle = sizeLabel ? `New release ready · ${sizeLabel}` : 'A newer release is available on GitHub.';
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {isReady ? (
              <Check size={15} strokeWidth={1.75} className="shrink-0 text-emerald-400" />
            ) : hasUpdate ? (
              <ArrowUpCircle size={15} strokeWidth={1.6} className="shrink-0 text-[var(--text-primary)]" />
            ) : null}
            <span className="truncate text-[14px] font-medium text-[var(--text-primary)]">{title}</span>
          </div>
          <div className="mt-0.5 text-[13px] tabular-nums text-[var(--text-secondary)]">{subtitle}</div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isDownloading ? (
            <button
              type="button"
              onClick={() => cancelMut.mutate()}
              disabled={cancelMut.isPending}
              className="inline-flex h-9 items-center rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-raised)] px-4 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-white/10 hover:text-[var(--text-primary)] transition-colors"
            >
              Cancel
            </button>
          ) : isReady ? (
            <button
              type="button"
              onClick={() => installMut.mutate()}
              disabled={isInstalling}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-4 text-[13px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-50 transition-colors"
            >
              <RotateCw size={14} strokeWidth={1.6} />
              <span>Restart to update</span>
            </button>
          ) : isVerifying || isInstalling ? (
            <span className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--hairline)] bg-[var(--bg-raised)] px-4 text-[13px] font-medium text-[var(--text-secondary)]">
              <Loader2 size={14} strokeWidth={1.75} className="animate-spin" />
              <span>{isInstalling ? 'Installing…' : 'Verifying…'}</span>
            </span>
          ) : hasUpdate && latest ? (
            data?.supported && latest.downloadUrl ? (
              <button
                type="button"
                onClick={() => downloadMut.mutate()}
                disabled={downloadMut.isPending}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-4 text-[13px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-50 transition-colors"
              >
                <Download size={14} strokeWidth={1.6} />
                <span>Download & install</span>
              </button>
            ) : data?.needsApplicationsMove ? (
              <button
                type="button"
                onClick={() => moveMut.mutate()}
                disabled={moveMut.isPending}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-4 text-[13px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] transition-colors"
              >
                <FolderInput size={14} strokeWidth={1.6} />
                <span>Move to Applications</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void openExternal(latest.dmgUrl || latest.releaseUrl)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-4 text-[13px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] transition-colors"
              >
                <ExternalLink size={14} strokeWidth={1.6} />
                <span>Download release</span>
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => checkMut.mutate()}
              disabled={isChecking}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-raised)] px-4 text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/12 disabled:opacity-50 transition-colors"
            >
              {isChecking ? <Loader2 size={14} strokeWidth={1.75} className="animate-spin" /> : <RefreshCw size={14} strokeWidth={1.5} />}
              <span>{isChecking ? 'Checking…' : 'Check for updates'}</span>
            </button>
          )}
        </div>
      </div>

      {(isDownloading || isVerifying) && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div
            className="h-full rounded-full bg-[var(--accent-solid)] transition-[width] duration-150"
            style={{ width: `${Math.max(4, pct)}%` }}
          />
        </div>
      )}

      {!data?.supported && data?.supportReason && hasUpdate && (
        <p className="text-[12px] leading-5 text-[var(--text-secondary)]">
          {data.supportReason}
          {latest?.releaseUrl && data.needsApplicationsMove && (
            <>
              {' '}
              <button
                type="button"
                onClick={() => void openExternal(latest.dmgUrl || latest.releaseUrl)}
                className="underline underline-offset-2 text-[var(--text-primary)] hover:text-white"
              >
                Or open GitHub Releases
              </button>
            </>
          )}
        </p>
      )}

      {latest?.notes && hasUpdate && (
        <div className="flex flex-col gap-2">
          {!inModal && (
            <button
              type="button"
              onClick={() => setNotesOpen((v) => !v)}
              className="self-start text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors"
            >
              {notesOpen ? 'Hide release notes' : 'View release notes'}
            </button>
          )}
          {(inModal || notesOpen) && (
            <div className="max-h-36 overflow-y-auto rounded-xl border border-[var(--hairline)] bg-[var(--bg-page)]/60 p-3 text-[12px] leading-5 text-[var(--text-secondary)] whitespace-pre-wrap">
              {latest.notes}
            </div>
          )}
        </div>
      )}

      {errorText && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-400/25 bg-red-500/10 px-3 py-2 text-[12px] leading-4 text-red-200"
        >
          <AlertCircle size={15} strokeWidth={1.5} className="mt-0.5 shrink-0 text-red-300" />
          <span>{errorText}</span>
        </div>
      )}
    </div>
  );
}

export function UpdateDialog() {
  const open = usePlayerStore((s) => s.updateModalOpen);
  const setOpen = usePlayerStore((s) => s.setUpdateModalOpen);

  return (
    <Modal open={open} onClose={() => setOpen(false)} title="App Updates">
      <div className="flex flex-col gap-4">
        <UpdatePanel inModal />
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex h-9 items-center rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-raised)] px-4 text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/10 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}

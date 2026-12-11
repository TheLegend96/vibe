import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Check, ClipboardPaste, ExternalLink, LogOut } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Modal } from '@/components/Modal';
import { api, isDesktopApp } from '@/lib/api';
import { usePlayerStore } from '@/state/store';

export function useAuthStatus() {
  return useQuery({
    queryKey: ['auth', 'status'],
    queryFn: ({ signal }) => api.authStatus(signal),
    staleTime: 60_000,
  });
}

export function ConnectDialog() {
  const open = usePlayerStore((s) => s.authModalOpen);
  const setOpen = usePlayerStore((s) => s.setAuthModalOpen);
  const queryClient = useQueryClient();
  const auth = useAuthStatus();

  const desktop = isDesktopApp();
  const bridge = typeof window !== 'undefined' ? (window.vibeDesktop ?? window.cadenceDesktop) : undefined;

  const [cookieInput, setCookieInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [openingBrowser, setOpeningBrowser] = useState(false);
  const [pasting, setPasting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) {
      setErrorMsg(null);
    }
  }, [open]);

  const saveMutation = useMutation({
    mutationFn: (raw: string) => api.saveCookie(raw),
    onSuccess: (next) => {
      setCookieInput('');
      setErrorMsg(null);
      queryClient.setQueryData(['auth', 'status'], next);
      void queryClient.invalidateQueries({ queryKey: ['music'] });
      setOpen(false);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    },
  });

  const signOutMutation = useMutation({
    mutationFn: () => api.signOut(),
    onSuccess: (next) => {
      setErrorMsg(null);
      queryClient.setQueryData(['auth', 'status'], next);
      void queryClient.invalidateQueries({ queryKey: ['music'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    },
  });

  const handleOpenBrowser = async () => {
    setErrorMsg(null);
    setOpeningBrowser(true);
    try {
      if (desktop && bridge?.openYouTubeMusic) {
        await bridge.openYouTubeMusic();
      } else {
        window.open('https://music.youtube.com/', '_blank', 'noopener,noreferrer');
      }
      textareaRef.current?.focus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open your default browser.');
    } finally {
      setOpeningBrowser(false);
    }
  };

  const handlePasteClipboard = async () => {
    setErrorMsg(null);
    setPasting(true);
    try {
      const text =
        desktop && bridge?.readClipboardText
          ? await bridge.readClipboardText()
          : await navigator.clipboard.readText();
      const cleaned = text.trim();
      if (!cleaned) {
        setErrorMsg('Clipboard is empty. Copy a request as cURL from DevTools first.');
        return;
      }
      setCookieInput(cleaned);
      textareaRef.current?.focus();
    } catch {
      setErrorMsg('Clipboard permission denied. Paste directly with Cmd+V.');
      textareaRef.current?.focus();
    } finally {
      setPasting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!cookieInput.trim() || saveMutation.isPending) return;
    setErrorMsg(null);
    saveMutation.mutate(cookieInput);
  };

  const busy = saveMutation.isPending || signOutMutation.isPending;

  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Connect YouTube Music">
      {auth.data?.signedIn ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3 rounded-xl border border-[var(--hairline)] bg-[var(--bg-raised)]/60 p-4">
            {auth.data.avatarUrl ? (
              <img
                src={auth.data.avatarUrl}
                alt={auth.data.name ?? 'YouTube account avatar'}
                className="size-10 shrink-0 rounded-full object-cover border border-[var(--hairline-strong)]"
              />
            ) : (
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-raised)] text-[14px] font-medium text-[var(--text-primary)]">
                {(auth.data.name ?? 'Y').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                {auth.data.name || 'YouTube Music connected'}
              </div>
              {auth.data.handle ? (
                <div className="truncate text-[12px] text-[var(--text-secondary)]">{auth.data.handle}</div>
              ) : null}
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--hairline-strong)] bg-[var(--accent-soft)] px-2.5 py-1 text-[12px] font-medium text-[var(--accent)]">
              <Check size={14} strokeWidth={1.75} />
              Connected
            </span>
          </div>

          <p className="text-[12px] leading-5 text-[var(--text-secondary)]">
            Your browser session is stored locally at <code className="text-[var(--text-primary)]">~/.vibe/auth.json</code> to sync playlists, liked songs, and restricted tracks.
          </p>

          {errorMsg ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-400/25 bg-red-500/10 px-3 py-2 text-[12px] leading-4 text-red-200"
            >
              <AlertCircle size={15} strokeWidth={1.5} className="mt-0.5 shrink-0 text-red-300" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => signOutMutation.mutate()}
              disabled={busy}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-raised)] px-4 text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/10 disabled:opacity-50 transition-colors"
            >
              <LogOut size={15} strokeWidth={1.5} />
              Sign out
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex h-9 items-center rounded-xl bg-[var(--accent-solid)] px-4 text-[13px] font-medium text-white hover:bg-[var(--accent-hover)] transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 max-h-[calc(90dvh-112px)] overflow-y-auto pr-0.5">
          <p className="text-[13px] leading-5 text-[var(--text-secondary)]">
            Sync personal playlists, liked tracks, and age-restricted streams using your own browser session. Because Google blocks sign-ins inside embedded Electron views, connect once from Chrome, Safari, or Arc.
          </p>

          <div className="flex flex-col gap-3 rounded-xl border border-[var(--hairline)] bg-[var(--bg-page)]/50 p-4">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-raised)] text-[12px] font-medium tabular-nums text-[var(--text-primary)]">
                1
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-[var(--text-primary)]">
                  Sign in with Chrome, Safari, or Arc
                </div>
                <button
                  type="button"
                  onClick={() => void handleOpenBrowser()}
                  disabled={openingBrowser || busy}
                  className="mt-2 inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-raised)] px-3.5 text-[12px] font-medium text-[var(--text-primary)] hover:bg-white/10 disabled:opacity-50 transition-colors"
                >
                  <ExternalLink size={14} strokeWidth={1.5} />
                  Open music.youtube.com
                </button>
              </div>
            </div>

            <div className="border-t border-[var(--hairline)] pt-3 flex items-start gap-2.5">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-raised)] text-[12px] font-medium tabular-nums text-[var(--text-primary)]">
                2
              </span>
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[var(--text-primary)]">
                  Copy a signed-in request
                </div>
                <p className="mt-1 text-[12px] leading-5 text-[var(--text-secondary)]">
                  Press <code className="text-[var(--text-primary)]">Cmd+Opt+I</code> on music.youtube.com, open <strong className="font-medium text-[var(--text-primary)]">Network</strong>, reload (<code className="text-[var(--text-primary)]">Cmd+R</code>), then right-click any <code className="text-[var(--text-primary)]">music.youtube.com</code> request and select <strong className="font-medium text-[var(--text-primary)]">Copy as cURL</strong>.
                </p>
              </div>
            </div>

            <div className="border-t border-[var(--hairline)] pt-3 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-raised)] text-[12px] font-medium tabular-nums text-[var(--text-primary)]">
                    3
                  </span>
                  <span className="text-[13px] font-medium text-[var(--text-primary)]">
                    Paste cURL or cookie
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handlePasteClipboard()}
                  disabled={pasting || busy}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-raised)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-white/10 hover:text-[var(--text-primary)] disabled:opacity-50 transition-colors"
                >
                  <ClipboardPaste size={14} strokeWidth={1.5} />
                  Paste from clipboard
                </button>
              </div>

              <textarea
                ref={textareaRef}
                value={cookieInput}
                onChange={(e) => {
                  setCookieInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                aria-label="Paste cURL snippet or YouTube Cookie header"
                placeholder="curl 'https://music.youtube.com/...' -b 'SAPISID=...' or Cookie: SAPISID=..."
                spellCheck={false}
                className="h-20 w-full resize-none rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-page)] px-3 py-2 font-mono text-[12px] leading-4 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          {errorMsg ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-400/25 bg-red-500/10 px-3 py-2 text-[12px] leading-4 text-red-200"
            >
              <AlertCircle size={15} strokeWidth={1.5} className="mt-0.5 shrink-0 text-red-300" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-3">
            <span className="text-[12px] text-[var(--text-muted)]">
              Stored locally at <code className="text-[var(--text-secondary)]">~/.vibe/auth.json</code>
            </span>
            <button
              type="submit"
              disabled={busy || !cookieInput.trim()}
              className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-solid)] px-5 text-[13px] font-medium text-white hover:bg-[var(--accent-hover)] disabled:border disabled:border-[var(--hairline)] disabled:bg-[var(--bg-raised)] disabled:text-[var(--text-muted)] disabled:cursor-not-allowed transition-colors"
            >
              {saveMutation.isPending ? 'Connecting…' : 'Connect account'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

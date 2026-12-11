import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ClipboardPaste,
  ExternalLink,
  Loader2,
  LogOut,
  User,
} from 'lucide-react';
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

export function UserAvatar({
  src,
  name,
  sizeClass = 'size-10',
  textClass = 'text-[14px]',
}: {
  src?: string;
  name?: string;
  sizeClass?: string;
  textClass?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name ? `${name} avatar` : 'Account avatar'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full object-cover border border-[var(--hairline-strong)]`}
      />
    );
  }

  return (
    <div
      className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-raised)] font-medium text-[var(--text-primary)] ${textClass}`}
      aria-hidden="true"
    >
      {name ? name.trim().slice(0, 1).toUpperCase() : <User size={14} strokeWidth={1.5} />}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function ConnectDialog() {
  const open = usePlayerStore((s) => s.authModalOpen);
  const authModalTab = usePlayerStore((s) => s.authModalTab);
  const setOpen = usePlayerStore((s) => s.setAuthModalOpen);
  const queryClient = useQueryClient();
  const auth = useAuthStatus();

  const desktop = isDesktopApp();
  const bridge = typeof window !== 'undefined' ? (window.vibeDesktop ?? window.cadenceDesktop) : undefined;

  const [pendingGoogle, setPendingGoogle] = useState<{ state: string; authUrl: string } | null>(null);
  const [startingGoogle, setStartingGoogle] = useState(false);
  const [showAdvancedCookie, setShowAdvancedCookie] = useState(false);
  const [cookieInput, setCookieInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const openExternalUrl = async (url: string) => {
    if (desktop && bridge?.openExternal) {
      await bridge.openExternal(url);
      return;
    }
    if (desktop && url.startsWith('https://music.youtube.com') && bridge?.openYouTubeMusic) {
      await bridge.openYouTubeMusic();
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  useEffect(() => {
    if (open) {
      setShowAdvancedCookie(authModalTab === 'cookie');
    } else {
      setErrorMsg(null);
      setStartingGoogle(false);
      setPendingGoogle((prev) => {
        if (prev) void api.cancelGoogleAuth(prev.state).catch(() => {});
        return null;
      });
    }
  }, [open, authModalTab]);

  useEffect(() => {
    if (!open || !pendingGoogle) return;
    let active = true;
    const ac = new AbortController();

    const tick = async () => {
      try {
        const res = await api.pollGoogleAuth(pendingGoogle.state, ac.signal);
        if (!active) return;
        if (res.status === 'complete') {
          setPendingGoogle(null);
          setErrorMsg(null);
          if (res.auth) {
            queryClient.setQueryData(['auth', 'status'], res.auth);
          } else {
            void queryClient.invalidateQueries({ queryKey: ['auth', 'status'] });
          }
          void queryClient.invalidateQueries({ queryKey: ['music'] });
          setOpen(false);
          return;
        }
        if (res.status === 'error' || res.status === 'expired') {
          setPendingGoogle(null);
          setErrorMsg(res.error || 'Google sign-in timed out. Please try again.');
        }
      } catch (err) {
        if (!active || ac.signal.aborted) return;
        setPendingGoogle(null);
        setErrorMsg(err instanceof Error ? err.message : 'Unable to finish Google sign-in.');
      }
    };

    const timer = window.setInterval(() => {
      void tick();
    }, 900);

    return () => {
      active = false;
      ac.abort();
      window.clearInterval(timer);
    };
  }, [open, pendingGoogle, queryClient, setOpen]);

  const handleStartGoogle = async () => {
    if (startingGoogle) return;
    setErrorMsg(null);
    setStartingGoogle(true);
    try {
      const started = await api.startGoogleAuth();
      setPendingGoogle(started);
      await openExternalUrl(started.authUrl);
    } catch (err) {
      setPendingGoogle(null);
      setErrorMsg(err instanceof Error ? err.message : 'Could not start Google sign-in.');
    } finally {
      setStartingGoogle(false);
    }
  };

  const handleCancelGoogle = () => {
    if (pendingGoogle) {
      void api.cancelGoogleAuth(pendingGoogle.state).catch(() => {});
    }
    setPendingGoogle(null);
    setErrorMsg(null);
  };

  const saveCookieMutation = useMutation({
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

  const handleCookieSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!cookieInput.trim() || saveCookieMutation.isPending) return;
    setErrorMsg(null);
    saveCookieMutation.mutate(cookieInput);
  };

  const busy = startingGoogle || saveCookieMutation.isPending || signOutMutation.isPending;
  const oauthConfigured = auth.data?.oauthConfigured !== false;

  return (
    <Modal open={open} onClose={() => setOpen(false)} title={auth.data?.signedIn ? 'Account' : 'Sign in'}>
      {auth.data?.signedIn ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3 rounded-xl border border-[var(--hairline)] bg-[var(--bg-raised)]/60 p-4">
            <UserAvatar src={auth.data.avatarUrl} name={auth.data.name || 'Google Account'} sizeClass="size-10" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                {auth.data.name || 'Google Account'}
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

          <p className="text-[13px] leading-5 text-[var(--text-secondary)]">
            {auth.data.provider === 'cookie'
              ? 'Connected with your YouTube Music browser session.'
              : 'Your YouTube playlists and liked songs are synced in Library.'}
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
              className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-raised)] px-4 text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/10 disabled:opacity-50 transition-colors"
            >
              <LogOut size={15} strokeWidth={1.5} />
              Sign out
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex h-9 items-center rounded-full bg-[var(--accent-solid)] px-5 text-[13px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4 max-h-[calc(90dvh-112px)] overflow-y-auto pr-0.5">
          <p className="text-[13px] leading-5 text-[var(--text-secondary)]">
            Sync your YouTube playlists and liked songs in one click.
          </p>

          {pendingGoogle ? (
            <div className="flex flex-col gap-4 rounded-xl border border-[var(--hairline)] bg-[var(--bg-page)]/60 p-4">
              <div className="flex items-center gap-3">
                <Loader2 size={18} strokeWidth={1.75} className="animate-spin text-[var(--text-primary)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-[14px] font-medium text-[var(--text-primary)]">
                    Finish signing in with your browser
                  </div>
                  <p className="text-[12px] leading-5 text-[var(--text-secondary)] mt-0.5">
                    Pick your Google account and allow access. Vibe will connect automatically.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void openExternalUrl(pendingGoogle.authUrl)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-raised)] px-3.5 text-[12px] font-medium text-[var(--text-primary)] hover:bg-white/10 transition-colors"
                >
                  <ExternalLink size={13} strokeWidth={1.5} />
                  Reopen browser
                </button>
                <button
                  type="button"
                  onClick={handleCancelGoogle}
                  className="inline-flex h-9 items-center rounded-full px-3.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-white/8 hover:text-[var(--text-primary)] transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleStartGoogle()}
              disabled={busy || !oauthConfigured}
              className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-[var(--accent-solid)] px-5 text-[14px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {startingGoogle ? <Loader2 size={16} strokeWidth={1.75} className="animate-spin" /> : <GoogleMark />}
              <span>{startingGoogle ? 'Opening browser…' : 'Continue with Google'}</span>
            </button>
          )}

          {!oauthConfigured && (
            <p className="text-[12px] leading-5 text-[var(--text-secondary)]">
              This build does not include Google OAuth credentials. Add them to <code className="text-[var(--text-primary)]">.env.local</code> before building or use a browser cookie below.
            </p>
          )}

          {errorMsg ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-400/25 bg-red-500/10 px-3 py-2 text-[12px] leading-4 text-red-200"
            >
              <AlertCircle size={15} strokeWidth={1.5} className="mt-0.5 shrink-0 text-red-300" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          <div className="border-t border-[var(--hairline)] pt-3">
            <button
              type="button"
              onClick={() => setShowAdvancedCookie((v) => !v)}
              aria-expanded={showAdvancedCookie}
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors"
            >
              <ChevronDown
                size={14}
                strokeWidth={1.5}
                className={`transition-transform duration-150 ${showAdvancedCookie ? 'rotate-180' : ''}`}
              />
              <span>Browser cookie (advanced)</span>
            </button>

            {showAdvancedCookie && (
              <form onSubmit={handleCookieSubmit} className="mt-3 flex flex-col gap-3 rounded-xl border border-[var(--hairline)] bg-[var(--bg-page)]/50 p-3.5">
                <p className="text-[12px] leading-5 text-[var(--text-secondary)]">
                  Optional: paste a copied cURL or <code className="text-[var(--text-primary)]">Cookie</code> header from{' '}
                  <button
                    type="button"
                    onClick={() => void openExternalUrl('https://music.youtube.com/')}
                    className="underline underline-offset-2 text-[var(--text-primary)] hover:text-white"
                  >
                    music.youtube.com
                  </button>{' '}
                  for age-restricted tracks.
                </p>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handlePasteClipboard()}
                    disabled={pasting || busy}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-raised)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-white/10 hover:text-[var(--text-primary)] disabled:opacity-50 transition-colors"
                  >
                    <ClipboardPaste size={13} strokeWidth={1.5} />
                    Paste clipboard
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
                  placeholder="Paste copied cURL or Cookie header…"
                  spellCheck={false}
                  className="h-20 w-full resize-none rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-page)] px-3 py-2 font-mono text-[12px] leading-4 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-white/40 focus:outline-none"
                />

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy || !cookieInput.trim()}
                    className="inline-flex h-9 items-center justify-center rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-raised)] px-4 text-[12px] font-medium text-[var(--text-primary)] hover:bg-white/12 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  >
                    {saveCookieMutation.isPending ? 'Connecting…' : 'Connect cookie'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, LogOut, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { api, isDesktopApp } from '@/lib/api';
import { usePlayerStore } from '@/state/store';
import { Modal } from './Modal';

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
  const [showAdvanced, setShowAdvanced] = useState(!desktop);
  const [desktopBusy, setDesktopBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: (cookie: string) => api.saveCookie(cookie),
    onSuccess: (nextState) => {
      queryClient.setQueryData(['auth', 'status'], nextState);
      void queryClient.invalidateQueries({ queryKey: ['music'] });
      setCookieInput('');
      setErrorMsg(null);
      setOpen(false);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save session');
    },
  });

  const signOutMutation = useMutation({
    mutationFn: async () => {
      if (desktop && bridge) {
        await bridge.signOutYouTubeSession().catch(() => undefined);
      }
      return api.signOut();
    },
    onSuccess: (nextState) => {
      queryClient.setQueryData(['auth', 'status'], nextState);
      void queryClient.invalidateQueries({ queryKey: ['music'] });
      setErrorMsg(null);
      setOpen(false);
    },
  });

  const handleDesktopSignIn = async () => {
    if (!bridge) return;
    setErrorMsg(null);
    setDesktopBusy(true);
    try {
      const res = await bridge.signInYouTube();
      if (!res.ok) {
        if (!res.cancelled) setErrorMsg(res.error ?? 'YouTube sign-in failed');
        return;
      }
      await saveMutation.mutateAsync(res.cookie);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'YouTube sign-in failed');
    } finally {
      setDesktopBusy(false);
    }
  };

  const close = () => {
    setErrorMsg(null);
    setOpen(false);
  };

  return (
    <Modal open={open} onClose={close} title={auth.data?.signedIn ? 'YouTube Music Account' : 'Connect YouTube Music'}>
      <div className="flex flex-col gap-4">
        {auth.data?.signedIn && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--bg-raised)] border border-[var(--hairline)] p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              {auth.data.avatarUrl ? (
                <img src={auth.data.avatarUrl} alt="" className="size-10 rounded-full object-cover" />
              ) : (
                <div className="flex size-10 items-center justify-center rounded-full bg-white/10 text-[var(--text-primary)]">
                  <UserCheck size={18} strokeWidth={1.5} />
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-[14px] font-medium text-[var(--text-primary)]">{auth.data.name}</div>
                {auth.data.handle && (
                  <div className="truncate text-[12px] text-[var(--text-secondary)]">{auth.data.handle}</div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => signOutMutation.mutate()}
              disabled={signOutMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] px-3 py-1.5 text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/6 transition-colors"
            >
              <LogOut size={14} strokeWidth={1.5} />
              <span>Sign out</span>
            </button>
          </div>
        )}

        <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
          Sign in to sync your personal YouTube Music playlists, liked songs, and play age-restricted tracks. Credentials stay locally on your Mac.
        </p>

        {desktop && (
          <button
            type="button"
            autoFocus
            onClick={() => void handleDesktopSignIn()}
            disabled={desktopBusy || saveMutation.isPending}
            className="flex h-10 w-full items-center justify-center rounded-xl bg-[var(--accent-solid)] text-[14px] font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 transition-colors"
          >
            {desktopBusy || saveMutation.isPending ? 'Waiting for YouTube sign-in…' : 'Sign in with YouTube Music'}
          </button>
        )}

        {desktop && (
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex items-center justify-between min-h-8 py-1.5 text-[12px] text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
          >
            <span>Advanced: paste Cookie header or cURL</span>
            {showAdvanced ? <ChevronUp size={14} strokeWidth={1.5} /> : <ChevronDown size={14} strokeWidth={1.5} />}
          </button>
        )}

        {showAdvanced && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (cookieInput.trim()) saveMutation.mutate(cookieInput.trim());
            }}
            className="flex flex-col gap-3"
          >
            <textarea
              rows={3}
              value={cookieInput}
              onChange={(e) => setCookieInput(e.currentTarget.value)}
              placeholder="Paste music.youtube.com Cookie header or Copy as cURL"
              className="w-full rounded-xl bg-[var(--bg-page)] border border-[var(--hairline-strong)] p-3 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={!cookieInput.trim() || saveMutation.isPending}
              className="flex h-9 items-center justify-center rounded-lg bg-[var(--text-primary)] px-4 text-[13px] font-medium text-[var(--bg-page)] hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              {saveMutation.isPending ? 'Connecting…' : 'Connect with Cookie'}
            </button>
          </form>
        )}

        {errorMsg && (
          <p role="alert" className="text-[12px] text-red-400">
            {errorMsg}
          </p>
        )}
      </div>
    </Modal>
  );
}

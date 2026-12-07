import {
  Bookmark,
  Clock,
  Heart,
  Keyboard,
  ListMusic,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Artwork } from '@/components/Artwork';
import { useAuthStatus } from '@/components/ConnectDialog';
import { LogoMark } from '@/components/LogoMark';
import { Modal } from '@/components/Modal';
import { api, isDesktopApp } from '@/lib/api';
import { viewNavigate } from '@/lib/viewTransition';
import { useLibraryStore } from '@/state/store';

interface SidebarProps {
  onOpenShortcuts: () => void;
}

export function Sidebar({ onOpenShortcuts }: SidebarProps) {
  const navigate = useNavigate();
  const desktop = isDesktopApp();
  const auth = useAuthStatus();

  const collapsed = useLibraryStore((s) => s.sidebarCollapsed);
  const setCollapsed = useLibraryStore((s) => s.setSidebarCollapsed);
  const localPlaylists = useLibraryStore((s) => s.playlists);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const likedCount = useLibraryStore((s) => s.likedTracks.length);
  const recentCount = useLibraryStore((s) => s.recentlyPlayed.length);
  const totalBestParts = useLibraryStore((s) =>
    Object.values(s.bestPartsBySong).reduce((acc, list) => acc + list.length, 0),
  );

  const [autoCompact, setAutoCompact] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 1120px)').matches : false,
  );
  const [newPlOpen, setNewPlOpen] = useState(false);
  const [newPlName, setNewPlName] = useState('');

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1120px)');
    const sync = () => setAutoCompact(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const ytPlaylists = useQuery({
    queryKey: ['music', 'library', 'playlists'],
    enabled: Boolean(auth.data?.signedIn),
    queryFn: ({ signal }) => api.library('playlists', signal),
    staleTime: 5 * 60_000,
  });

  // Automatically collapse to clean icon rail below 1120px viewport so stage space stays generous
  const isCompact = autoCompact || collapsed;

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    `group relative flex items-center ${
      isCompact ? 'justify-center px-0 vibe-rail-tip' : 'justify-between px-2.5'
    } h-9 rounded-xl text-[13px] font-medium transition-[background-color,color] duration-150 ${
      isActive
        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
        : 'text-[var(--text-secondary)] hover:bg-white/6 hover:text-[var(--text-primary)]'
    }`;

  return (
    <>
      <aside
        aria-label="Your Collection"
        className={`hidden md:flex shrink-0 flex-col m-2.5 mr-0 rounded-2xl bg-[var(--bg-rail)]/95 border border-[var(--hairline)] shadow-[0_14px_40px_rgba(0,0,0,0.45)] select-none overflow-hidden transition-[width] duration-200 ease-[var(--ease-out)] ${
          isCompact ? 'w-[68px]' : 'w-[220px]'
        }`}
      >
        {/* Separate macOS traffic-light drag strip above interactive row (zero app-drag over buttons) */}
        <div className={desktop ? 'h-9 shrink-0 app-drag' : 'h-3 shrink-0'} aria-hidden="true" />
        <div
          className={`flex items-center app-no-drag pb-2 ${
            isCompact ? 'flex-col gap-2 px-2' : 'justify-between px-3.5'
          }`}
        >
          <NavLink
            to="/home"
            className="flex h-9 items-center gap-2.5 px-1 text-[var(--text-primary)] rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            <LogoMark size={24} />
            {!isCompact && (
              <span className="vibe-heading text-[18px] tracking-tight text-[var(--text-primary)]">
                Vibe
              </span>
            )}
          </NavLink>

          {!autoCompact && (
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar (⌘\\)' : 'Collapse sidebar (⌘\\)'}
              className="flex size-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-white/8 hover:text-[var(--text-primary)] transition-colors"
            >
              {collapsed ? <PanelLeftOpen size={16} strokeWidth={1.5} /> : <PanelLeftClose size={16} strokeWidth={1.5} />}
            </button>
          )}
        </div>

        {/* Dedicated Collection Navigation (zero browse duplication) */}
        <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2 flex flex-col gap-5 shelf-scroll">
          <nav aria-label="Collection" className="flex flex-col gap-0.5">
            {!isCompact && (
              <div className="px-2.5 pb-1 text-[11px] font-medium text-[var(--text-muted)]">Collection</div>
            )}

            <NavLink to="/library/best-parts" data-tip="Best Parts" className={navItemClass}>
              <span className="flex items-center gap-2.5">
                <Bookmark size={16} strokeWidth={1.5} className="shrink-0 text-[var(--accent)]" />
                {!isCompact && <span>Best Parts</span>}
              </span>
              {!isCompact && totalBestParts > 0 && (
                <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] tabular-nums text-[var(--accent)]">
                  {totalBestParts}
                </span>
              )}
            </NavLink>

            <NavLink to="/library/liked" data-tip="Liked Songs" className={navItemClass}>
              <span className="flex items-center gap-2.5">
                <Heart size={16} strokeWidth={1.5} className="shrink-0" />
                {!isCompact && <span>Liked Songs</span>}
              </span>
              {!isCompact && likedCount > 0 && (
                <span className="text-[11px] tabular-nums text-[var(--text-muted)]">{likedCount}</span>
              )}
            </NavLink>

            <NavLink to="/library/recent" data-tip="Recently Played" className={navItemClass}>
              <span className="flex items-center gap-2.5">
                <Clock size={16} strokeWidth={1.5} className="shrink-0" />
                {!isCompact && <span>Recently Played</span>}
              </span>
              {!isCompact && recentCount > 0 && (
                <span className="text-[11px] tabular-nums text-[var(--text-muted)]">{recentCount}</span>
              )}
            </NavLink>

            {isCompact && (
              <NavLink to="/library/playlists" data-tip="Playlists" className={navItemClass}>
                <ListMusic size={16} strokeWidth={1.5} className="shrink-0" />
              </NavLink>
            )}
          </nav>

          {/* Playlists */}
          {!isCompact && (
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between pl-2.5 pr-1">
                <Link
                  to="/library/playlists"
                  className="inline-flex h-8 items-center text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors"
                >
                  Playlists
                </Link>
                <button
                  type="button"
                  onClick={() => setNewPlOpen(true)}
                  aria-label="New playlist"
                  className="flex size-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-white/8 hover:text-[var(--text-primary)]"
                >
                  <Plus size={15} strokeWidth={1.5} />
                </button>
              </div>

              {localPlaylists.map((pl) => (
                <NavLink key={pl.id} to={`/playlist/${encodeURIComponent(pl.id)}`} className={navItemClass}>
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Artwork src={pl.tracks[0]?.artworkUrl} alt={pl.name} sizeClass="size-6" className="rounded-md" />
                    <span className="truncate">{pl.name}</span>
                  </span>
                </NavLink>
              ))}

              {(ytPlaylists.data?.items ?? []).slice(0, 10).map((pl) => (
                <NavLink key={pl.id} to={`/playlist/${encodeURIComponent(pl.id)}`} className={navItemClass}>
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Artwork src={pl.artworkUrl} alt={pl.title} sizeClass="size-6" className="rounded-md" />
                    <span className="truncate">{pl.title}</span>
                  </span>
                </NavLink>
              ))}

              {!localPlaylists.length && !(ytPlaylists.data?.items?.length) && (
                <button
                  type="button"
                  onClick={() => setNewPlOpen(true)}
                  className="flex items-center gap-2.5 rounded-xl border border-dashed border-[var(--hairline)] px-2.5 py-2 text-left text-[12px] text-[var(--text-muted)] hover:border-[var(--hairline-strong)] hover:text-[var(--text-secondary)] transition-colors"
                >
                  <Plus size={14} strokeWidth={1.5} />
                  <span>New playlist</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Quiet 2-Item Utility Footer */}
        <div className="border-t border-[var(--hairline)] p-2">
          <div className={`flex items-center ${isCompact ? 'flex-col gap-1' : 'justify-between gap-1'}`}>
            <NavLink
              to="/settings"
              data-tip="Settings"
              aria-label="Settings"
              className={({ isActive }) =>
                `flex items-center gap-2 h-9 rounded-xl text-[12.5px] font-medium transition-colors ${
                  isCompact ? 'w-full justify-center vibe-rail-tip' : 'flex-1 min-w-0 px-2.5'
                } ${
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-white/6 hover:text-[var(--text-primary)]'
                }`
              }
            >
              <Settings size={16} strokeWidth={1.5} className="shrink-0" />
              {!isCompact && <span className="truncate">Settings</span>}
            </NavLink>

            <button
              type="button"
              onClick={onOpenShortcuts}
              data-tip="Keyboard shortcuts (?)"
              aria-label="Keyboard shortcuts"
              className={`flex size-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-white/6 hover:text-[var(--text-primary)] transition-colors ${
                isCompact ? 'vibe-rail-tip' : ''
              }`}
            >
              <Keyboard size={16} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </aside>

      <Modal open={newPlOpen} onClose={() => setNewPlOpen(false)} title="Create playlist">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const pl = createPlaylist(newPlName);
            setNewPlName('');
            setNewPlOpen(false);
            viewNavigate(navigate, `/playlist/${encodeURIComponent(pl.id)}`);
          }}
          className="flex flex-col gap-4"
        >
          <input
            type="text"
            autoFocus
            value={newPlName}
            onChange={(e) => setNewPlName(e.currentTarget.value)}
            placeholder="Playlist name"
            className="h-10 w-full rounded-xl bg-[var(--bg-page)] border border-[var(--hairline-strong)] px-3.5 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewPlOpen(false)}
              className="h-9 rounded-lg px-4 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 rounded-lg bg-[var(--accent-solid)] px-4 text-[13px] font-medium text-white hover:bg-[var(--accent-hover)]"
            >
              Create
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}

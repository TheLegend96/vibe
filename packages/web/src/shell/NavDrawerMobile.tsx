import { Bookmark, Clock, Flame, Heart, Home, Keyboard, ListMusic, Search, Settings, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { NavLink, useNavigate } from 'react-router';
import { Artwork } from '@/components/Artwork';
import { LogoMark } from '@/components/LogoMark';
import { isDesktopApp } from '@/lib/api';
import { viewNavigate } from '@/lib/viewTransition';
import { useLibraryStore } from '@/state/store';

interface NavDrawerMobileProps {
  open: boolean;
  onClose: () => void;
  onOpenShortcuts: () => void;
}

/**
 * Narrow-viewport slide-over navigation drawer using native modal `<dialog>`,
 * CSS scroll-snap stops, and IntersectionObserver truth state.
 */
export function NavDrawerMobile({ open, onClose, onOpenShortcuts }: NavDrawerMobileProps) {
  const navigate = useNavigate();
  const desktop = isDesktopApp();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLElement | null>(null);
  const seenOpenRef = useRef(false);

  const playlists = useLibraryStore((s) => s.playlists);
  const totalBestParts = useLibraryStore((s) =>
    Object.values(s.bestPartsBySong).reduce((acc, list) => acc + list.length, 0),
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!dialog || !scroller || !sheet) return;

    const handleScrollFallback = () => {
      if (!window.CSS?.supports?.('animation-timeline: scroll()')) {
        const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / Math.max(1, sheet.offsetWidth)));
        dialog.style.setProperty('--drawer-backdrop', String(ratio));
      }
    };
    scroller.addEventListener('scroll', handleScrollFallback, { passive: true });

    const threshold = 1 / Math.max(320, window.innerWidth);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry || !dialog.open) return;
        if (entry.intersectionRatio >= 0.25) {
          seenOpenRef.current = true;
          return;
        }
        if (seenOpenRef.current && entry.intersectionRatio < threshold) {
          seenOpenRef.current = false;
          dialog.close();
          onClose();
        }
      },
      { root: dialog, threshold: [threshold, 0.25, 1] },
    );
    observer.observe(sheet);

    return () => {
      scroller.removeEventListener('scroll', handleScrollFallback);
      observer.disconnect();
    };
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !scroller) return;

    if (open && !dialog.open) {
      seenOpenRef.current = false;
      dialog.showModal();
      if (!window.CSS?.supports?.('scroll-initial-target', 'nearest')) {
        scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' as ScrollBehavior });
        requestAnimationFrame(() => requestAnimationFrame(() => scroller.scrollTo({ left: 0, behavior: 'auto' })));
      } else {
        requestAnimationFrame(() => scroller.scrollTo({ left: 0, behavior: 'auto' }));
      }
    } else if (!open && dialog.open) {
      seenOpenRef.current = true;
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });
    }
  }, [open]);

  const requestClose = () => {
    const scroller = scrollerRef.current;
    if (scroller && dialogRef.current?.open) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });
    } else {
      onClose();
    }
  };

  const navGo = (to: string) => {
    requestClose();
    viewNavigate(navigate, to);
  };

  const rowClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center justify-between gap-2.5 h-9 px-3 rounded-xl text-[13px] font-medium transition-colors ${
      isActive
        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
        : 'text-[var(--text-secondary)] hover:bg-white/6 hover:text-[var(--text-primary)]'
    }`;

  return (
    <dialog
      ref={dialogRef}
      aria-label="Navigation drawer"
      className="vibe-nav-drawer"
      onClick={(e) => {
        if (sheetRef.current && !sheetRef.current.contains(e.target as Node)) {
          requestClose();
        }
      }}
      onCancel={(e) => {
        if (e.cancelable) {
          e.preventDefault();
          requestClose();
        }
      }}
    >
      <div ref={scrollerRef} className="vibe-nav-drawer-scroller">
        <nav
          ref={sheetRef}
          className="vibe-nav-drawer-sheet flex flex-col justify-between bg-[var(--bg-rail)] border-r border-[var(--hairline-strong)] p-4 text-[var(--text-primary)]"
        >
          <div className="flex flex-col gap-5">
            <div className={`flex items-center justify-between ${desktop ? 'pt-8' : 'pt-2'}`}>
              <button type="button" onClick={() => navGo('/home')} className="flex h-9 items-center gap-2.5 px-1 rounded-lg">
                <LogoMark size={24} />
                <span className="vibe-heading text-[18px] tracking-tight">Vibe</span>
              </button>
              <button
                type="button"
                autoFocus
                onClick={requestClose}
                aria-label="Close navigation"
                className="flex size-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-white/8 hover:text-[var(--text-primary)]"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <NavLink to="/home" onClick={() => requestClose()} className={rowClass}>
                <span className="flex items-center gap-2.5">
                  <Home size={16} strokeWidth={1.5} />
                  <span>Home</span>
                </span>
              </NavLink>
              <NavLink to="/new" onClick={() => requestClose()} className={rowClass}>
                <span className="flex items-center gap-2.5">
                  <Flame size={16} strokeWidth={1.5} />
                  <span>New</span>
                </span>
              </NavLink>
              <NavLink to="/search" onClick={() => requestClose()} className={rowClass}>
                <span className="flex items-center gap-2.5">
                  <Search size={16} strokeWidth={1.5} />
                  <span>Search</span>
                </span>
              </NavLink>
            </div>

            <div className="flex flex-col gap-1">
              <div className="px-3 pb-1 text-[12px] font-medium text-[var(--text-muted)]">Collection</div>
              <NavLink to="/library/best-parts" onClick={() => requestClose()} className={rowClass}>
                <span className="flex items-center gap-2.5">
                  <Bookmark size={16} strokeWidth={1.5} className="text-[var(--accent)]" />
                  <span>Best Parts</span>
                </span>
                {totalBestParts > 0 && (
                  <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] tabular-nums text-[var(--accent)]">
                    {totalBestParts}
                  </span>
                )}
              </NavLink>
              <NavLink to="/library/liked" onClick={() => requestClose()} className={rowClass}>
                <span className="flex items-center gap-2.5">
                  <Heart size={16} strokeWidth={1.5} />
                  <span>Liked Songs</span>
                </span>
              </NavLink>
              <NavLink to="/library/recent" onClick={() => requestClose()} className={rowClass}>
                <span className="flex items-center gap-2.5">
                  <Clock size={16} strokeWidth={1.5} />
                  <span>Recently Played</span>
                </span>
              </NavLink>
              <NavLink to="/library/playlists" onClick={() => requestClose()} className={rowClass}>
                <span className="flex items-center gap-2.5">
                  <ListMusic size={16} strokeWidth={1.5} />
                  <span>Playlists</span>
                </span>
              </NavLink>
            </div>

            {playlists.length > 0 && (
              <div className="flex flex-col gap-1">
                <div className="px-3 pb-1 text-[12px] font-medium text-[var(--text-muted)]">Your Playlists</div>
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => navGo(`/playlist/${encodeURIComponent(pl.id)}`)}
                    className="flex items-center gap-2.5 h-9 px-3 rounded-xl text-left text-[13px] text-[var(--text-secondary)] hover:bg-white/6 hover:text-[var(--text-primary)]"
                  >
                    <Artwork src={pl.tracks[0]?.artworkUrl} alt={pl.name} sizeClass="size-6" className="rounded-md" />
                    <span className="truncate">{pl.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-[var(--hairline)] pt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navGo('/settings')}
              className="flex flex-1 items-center gap-2.5 h-9 px-3 rounded-xl text-[13px] text-[var(--text-secondary)] hover:bg-white/6 hover:text-[var(--text-primary)]"
            >
              <Settings size={16} strokeWidth={1.5} />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={() => {
                requestClose();
                onOpenShortcuts();
              }}
              aria-label="Keyboard shortcuts"
              className="flex size-9 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-white/6 hover:text-[var(--text-primary)]"
            >
              <Keyboard size={16} strokeWidth={1.5} />
            </button>
          </div>
        </nav>
      </div>
    </dialog>
  );
}

import { Bookmark, ListMusic, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Artwork } from '@/components/Artwork';
import { BestPartsStudio } from '@/components/BestPartsStudio';
import { EqualizerStudio } from '@/components/EqualizerStudio';
import { QueueList } from '@/components/QueueList';
import { SyncedLyrics } from '@/components/SyncedLyrics';
import { itemArtistText } from '@/lib/api';
import { usePlayerStore } from '@/state/store';

export function SideDrawer() {
  const sidePanel = usePlayerStore((s) => s.sidePanel);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const toggleSidePanel = usePlayerStore((s) => s.toggleSidePanel);
  const closeSidePanel = usePlayerStore((s) => s.closeSidePanel);

  const [isOverlay, setIsOverlay] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 1239px)').matches : false,
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1239px)');
    const sync = () => setIsOverlay(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const isOpen = sidePanel !== 'none';

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSidePanel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, closeSidePanel]);

  if (isOverlay && !isOpen) {
    return null;
  }

  const drawerContent = (
    <aside
      aria-label="Studio panel"
      aria-hidden={!isOpen}
      inert={!isOpen}
      className={
        isOverlay
          ? 'fixed top-2.5 right-2.5 bottom-2.5 z-40 flex w-[min(340px,calc(100vw-20px))] flex-col rounded-2xl bg-[rgba(18,18,22,0.84)] backdrop-blur-2xl border border-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_24px_60px_rgba(0,0,0,0.68)] overflow-hidden animate-fade-enter'
          : `vibe-studio-drawer flex shrink-0 flex-col rounded-2xl bg-[rgba(16,16,20,0.8)] backdrop-blur-2xl border border-white/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_14px_40px_rgba(0,0,0,0.45)] overflow-hidden ${
              isOpen
                ? 'w-[320px] my-2.5 mr-2.5 ml-0 opacity-100 translate-x-0'
                : 'w-0 my-2.5 mr-0 ml-0 opacity-0 translate-x-4 border-transparent pointer-events-none'
            }`
      }
    >
      {/* Active Track Header */}
      <div className="flex items-center justify-between gap-2.5 px-4 pt-3.5 pb-3 border-b border-[var(--hairline)]">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {currentTrack ? (
            <>
              <Artwork src={currentTrack.artworkUrl} alt={currentTrack.title} sizeClass="size-9" className="rounded-lg" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium text-[var(--text-primary)]">{currentTrack.title}</div>
                <div className="truncate text-[11px] text-[var(--text-secondary)]">{itemArtistText(currentTrack)}</div>
              </div>
            </>
          ) : (
            <span className="text-[13px] font-medium text-[var(--text-secondary)]">Up Next</span>
          )}
        </div>

        <button
          type="button"
          onClick={closeSidePanel}
          aria-label="Close studio drawer"
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-white/10 hover:text-[var(--text-primary)] transition-colors"
        >
          <X size={16} strokeWidth={1.5} />
        </button>
      </div>

      {/* Single Calm Tab Switcher */}
      <div className="px-3 py-2 border-b border-[var(--hairline)]">
        <div
          role="tablist"
          aria-label="Panel view"
          className="grid grid-cols-3 gap-1 rounded-xl bg-white/[0.04] p-1 border border-[var(--hairline)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sidePanel === 'queue'}
            onClick={() => sidePanel !== 'queue' && toggleSidePanel('queue')}
            className={`flex items-center justify-center gap-1.5 h-8 rounded-lg text-[12px] font-medium transition-colors ${
              sidePanel === 'queue'
                ? 'vibe-glass-lens text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5'
            }`}
          >
            <ListMusic size={13} strokeWidth={1.5} />
            <span>Up Next</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={sidePanel === 'best-parts'}
            onClick={() => sidePanel !== 'best-parts' && toggleSidePanel('best-parts')}
            className={`flex items-center justify-center gap-1.5 h-8 rounded-lg text-[12px] font-medium transition-colors ${
              sidePanel === 'best-parts'
                ? 'vibe-glass-lens text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5'
            }`}
          >
            <Bookmark size={13} strokeWidth={1.5} />
            <span>Moments</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={sidePanel === 'eq'}
            onClick={() => sidePanel !== 'eq' && toggleSidePanel('eq')}
            className={`flex items-center justify-center gap-1.5 h-8 rounded-lg text-[12px] font-medium transition-colors ${
              sidePanel === 'eq'
                ? 'vibe-glass-lens text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5'
            }`}
          >
            <SlidersHorizontal size={13} strokeWidth={1.5} />
            <span>Sound</span>
          </button>
        </div>
      </div>

      {/* Active Drawer Body */}
      <div className="flex-1 min-h-0 flex flex-col">
        {sidePanel === 'lyrics' && <SyncedLyrics />}
        {sidePanel === 'queue' && <QueueList />}
        {sidePanel === 'best-parts' && <BestPartsStudio compact />}
        {sidePanel === 'eq' && <EqualizerStudio />}
      </div>
    </aside>
  );

  if (isOverlay) {
    return (
      <>
        <div
          aria-hidden="true"
          onClick={closeSidePanel}
          className="fixed inset-0 z-35 bg-black/45 transition-opacity"
        />
        {drawerContent}
      </>
    );
  }

  return drawerContent;
}

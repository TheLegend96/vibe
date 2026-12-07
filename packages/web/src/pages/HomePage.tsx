import { useQuery } from '@tanstack/react-query';
import { Bookmark, Play, RefreshCw } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { Artwork } from '@/components/Artwork';
import { ShelfSection } from '@/components/ShelfSection';
import { VibeHeaderWash } from '@/components/VibeHeaderWash';
import { api, itemArtistText } from '@/lib/api';
import { buildSavedBestPartEntries, formatRangeMs } from '@/state/bestPartsMath';
import { useLibraryStore, usePlayerStore } from '@/state/store';

export function HomePage() {
  const recentlyPlayed = useLibraryStore((s) => s.recentlyPlayed);
  const bestPartsBySong = useLibraryStore((s) => s.bestPartsBySong);
  const bestPartTracks = useLibraryStore((s) => s.bestPartTracks);
  const playBestPartEntries = usePlayerStore((s) => s.playBestPartEntries);

  const query = useQuery({
    queryKey: ['music', 'home'],
    queryFn: ({ signal }) => api.home(signal),
    staleTime: 5 * 60_000,
  });

  const savedEntries = useMemo(
    () =>
      buildSavedBestPartEntries(bestPartsBySong, bestPartTracks, (id) =>
        recentlyPlayed.find((t) => t.id === id),
      ),
    [bestPartsBySong, bestPartTracks, recentlyPlayed],
  );

  return (
    <div className="relative">
      <VibeHeaderWash />

      <div className="relative z-10 vibe-page-inner pt-20 flex flex-col gap-9 animate-fade-enter">
        <h1 className="vibe-heading text-[32px] tracking-tight text-[var(--text-primary)]">Home</h1>

        {/* Vibe Signature Shelf: Your Saved Best Parts */}
        {savedEntries.length > 0 && (
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bookmark size={16} strokeWidth={1.75} className="text-[var(--accent)]" />
                <h2 className="vibe-heading text-[19px] tracking-tight text-[var(--text-primary)]">Best parts</h2>
              </div>
              <Link
                to="/library/best-parts"
                className="inline-flex h-8 items-center px-2 rounded-lg text-[12px] font-medium text-[var(--accent)] hover:underline"
              >
                Show all ({savedEntries.length})
              </Link>
            </div>

            <div className="shelf-scroll flex gap-3 overflow-x-auto py-1 px-0.5 -mx-1">
              {savedEntries.slice(0, 10).map((entry, idx) => (
                <button
                  key={entry.part.id}
                  type="button"
                  onClick={() => void playBestPartEntries(savedEntries, idx)}
                  className="group flex flex-col gap-2 w-44 shrink-0 text-left rounded-xl p-1.5 hover:bg-[var(--bg-card)] transition-colors"
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-xl">
                    <Artwork src={entry.track.artworkUrl} alt={entry.track.title} sizeClass="w-full h-full" className="rounded-xl" />
                    <span className="absolute left-2 top-2 rounded-full bg-black/75 backdrop-blur-md border border-white/12 px-2 py-0.5 text-[10px] font-medium tabular-nums text-[var(--accent)]">
                      {formatRangeMs(entry.part.startMs, entry.part.endMs)}
                    </span>
                    <span className="absolute right-2.5 bottom-2.5 flex size-9 items-center justify-center rounded-full bg-[var(--accent-solid)] text-white opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-[opacity,transform] duration-150 shadow-lg">
                      <Play size={16} fill="currentColor" className="ml-0.5" />
                    </span>
                  </div>
                  <div className="min-w-0 px-0.5">
                    <div className="truncate text-[13.5px] font-medium text-[var(--text-primary)]">
                      {entry.part.label || entry.track.title}
                    </div>
                    <div className="truncate text-[12px] text-[var(--text-secondary)]">
                      {entry.part.label ? `${entry.track.title} · ` : ''}
                      {itemArtistText(entry.track)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {recentlyPlayed.length > 0 && (
          <ShelfSection
            shelf={{
              id: 'local-recent',
              title: 'Recently Played',
              layout: 'carousel',
              items: recentlyPlayed.slice(0, 12),
            }}
          />
        )}

        {query.isPending && (
          <div className="flex flex-col gap-8">
            {Array.from({ length: 2 }).map((_, s) => (
              <div key={s} className="flex flex-col gap-3">
                <div className="h-6 w-44 rounded-lg bg-[var(--bg-card)]" />
                <div className="flex gap-5 overflow-hidden">
                  {Array.from({ length: 6 }).map((__, i) => (
                    <div key={i} className="flex flex-col gap-2 w-44 shrink-0">
                      <div className="size-44 rounded-xl bg-[var(--bg-card)]" />
                      <div className="h-4 w-32 rounded bg-[var(--bg-card)]" />
                      <div className="h-3 w-24 rounded bg-[var(--bg-card)]" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {query.isError && (
          <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)] p-5">
            <div>
              <p className="text-[14px] font-medium text-[var(--text-primary)]">Could not load Home feed</p>
              <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                {query.error instanceof Error ? query.error.message : 'Network error'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--bg-raised)] border border-[var(--hairline-strong)] px-3.5 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/10"
            >
              <RefreshCw size={14} strokeWidth={1.5} />
              <span>Retry</span>
            </button>
          </div>
        )}

        {query.data?.shelves.map((shelf) => (
          <ShelfSection key={shelf.id} shelf={shelf} />
        ))}
      </div>
    </div>
  );
}

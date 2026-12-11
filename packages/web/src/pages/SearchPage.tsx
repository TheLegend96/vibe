import { useQuery } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { Artwork } from '@/components/Artwork';
import { routeForItem } from '@/components/MediaCard';
import { ShelfSection } from '@/components/ShelfSection';
import { TrackRow } from '@/components/TrackRow';
import { api } from '@/lib/api';
import { useLibraryStore, usePlayerStore } from '@/state/store';

const STARTER_SEARCHES = ['Linkin Park', 'Daft Punk', 'Arijit Singh', 'Radiohead', 'Lofi Beats', 'The Weeknd'];

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const playTrack = usePlayerStore((s) => s.playTrack);
  const recent = useLibraryStore((s) => s.recentlyPlayed);

  const query = useQuery({
    queryKey: ['music', 'search', q],
    enabled: q.length > 0,
    queryFn: ({ signal }) => api.search(q, signal),
    staleTime: 5 * 60_000,
  });

  if (!q) {
    return (
      <div className="vibe-page-inner pt-20 flex flex-col gap-8 animate-fade-enter">
        <section className="flex flex-col gap-3">
          <h1 className="vibe-heading text-[28px] tracking-tight text-[var(--text-primary)]">Search</h1>
          <div className="flex flex-wrap gap-2">
            {STARTER_SEARCHES.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setParams({ q: term })}
                className="h-9 rounded-full bg-[var(--bg-card)] border border-[var(--hairline)] px-4 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] transition-colors"
              >
                {term}
              </button>
            ))}
          </div>
        </section>

        {recent.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="vibe-heading text-[19px] tracking-tight text-[var(--text-primary)]">Recent tracks</h2>
            <div className="vibe-track-grid">
              {recent.slice(0, 8).map((track) => (
                <TrackRow key={track.id} track={track} contextQueue={recent} />
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="vibe-page-inner pt-20 flex flex-col gap-9 animate-fade-enter">
      {query.isPending && (
        <div className="flex flex-col gap-4">
          <div className="h-44 rounded-2xl bg-[var(--bg-card)]" />
          <div className="h-14 rounded-xl bg-[var(--bg-card)]" />
          <div className="h-14 rounded-xl bg-[var(--bg-card)]" />
        </div>
      )}

      {query.data?.topResult && (
        <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)] p-5 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Link to={routeForItem(query.data.topResult)} className="flex items-center gap-4 min-w-0 group">
              <Artwork
                src={query.data.topResult.artworkUrl}
                alt={query.data.topResult.title}
                round={query.data.topResult.kind === 'artist'}
                sizeClass="size-16"
                className={query.data.topResult.kind === 'artist' ? 'rounded-full' : 'rounded-xl'}
              />
              <div className="min-w-0">
                <h1 className="vibe-heading truncate text-[22px] tracking-tight text-[var(--text-primary)] group-hover:underline">
                  {query.data.topResult.title}
                </h1>
                <p className="truncate text-[13px] text-[var(--text-secondary)] mt-0.5">
                  {query.data.topResult.subtitle ?? query.data.topResult.kind}
                </p>
              </div>
            </Link>

            {query.data.topTracks[0] && (
              <button
                type="button"
                onClick={() => void playTrack(query.data!.topTracks[0], query.data!.topTracks)}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-[var(--accent-solid)] text-[13px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] transition-colors"
              >
                <Play size={14} strokeWidth={1.5} fill="currentColor" />
                <span>Play</span>
              </button>
            )}
          </div>

          {query.data.topTracks.length > 0 && (
            <div className="vibe-track-grid">
              {query.data.topTracks.map((track) => (
                <TrackRow key={track.id} track={track} contextQueue={query.data!.topTracks} />
              ))}
            </div>
          )}
        </section>
      )}

      {query.data?.shelves.map((shelf) => (
        <ShelfSection key={shelf.id} shelf={shelf} />
      ))}

      {query.data && !query.data.topResult && !query.data.shelves.length && (
        <p className="text-[14px] text-[var(--text-secondary)]">No matching tracks, artists, or albums found.</p>
      )}
    </div>
  );
}
